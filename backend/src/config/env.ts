// BoliFlow API — Environment Configuration

import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().default('https://app.boliflow.com'),
  // Mailgun (system emails)
  MAILGUN_API_KEY: z.string().optional(),
  MAILGUN_DOMAIN: z.string().optional(),
  MAILGUN_FROM_NAME: z.string().default('BoliFlow'),
  MAILGUN_FROM_EMAIL: z.string().default('noreply@boliflow.com'),
  // SaaS Super Admin Credentials (from .env)
  SUPER_ADMIN_EMAIL: z.string().email().optional(),
  SUPER_ADMIN_PASSWORD: z.string().min(6).optional(),
  SUPER_ADMIN_NAME: z.string().default('Platform Super Admin'),
  // Upgrade payments (bank-transfer details shown to tenants + monthly price)
  UPGRADE_BANK_NAME: z.string().default('BoliFlow Ltd'),
  UPGRADE_BANK_NUMBER: z.string().default('1234 5678 9012'),
  UPGRADE_PRO_PRICE_MONTHLY: z.coerce.number().default(99),
  UPGRADE_CURRENCY: z.string().default('USD'),
  // Object Storage (AWS S3, Cloudflare R2, r2storage)
  REDIS_URL: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),           // e.g. https://cdn.example.com/s3
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_BUCKET: z.string().default('poslite'),
  S3_PUBLIC_BASE_URL: z.string().optional(),    // e.g. https://cdn.example.com/s3/poslite
});

export type Env = z.infer<typeof envSchema>;

// Placeholder / example secrets that must never be used in production.
const INSECURE_SECRETS = new Set([
  'boliflow_super_secret_jwt_key_32bytes_min',
  'boliflow_super_secret_refresh_token_32bytes',
  'PRODUCTION_JWT_SECRET_32_PLUS_CHARS_TRULY_RANDOM_STRING',
  'PRODUCTION_REFRESH_SECRET_32_PLUS_CHARS_RANDOM',
  'CHANGE_ME_JWT_SECRET_32_BYTES_MIN',
  'CHANGE_ME_REFRESH_SECRET_32_BYTES_MIN',
  'dev-jwt-secret-minimum-32-characters-long!!',
  'dev-refresh-token-secret-minimum-32-chars',
]);

function assertProductionSecrets(env: Env) {
  if (env.NODE_ENV !== 'production') return;

  for (const [name, value] of [
    ['JWT_SECRET', env.JWT_SECRET],
    ['REFRESH_TOKEN_SECRET', env.REFRESH_TOKEN_SECRET],
  ] as const) {
    if (INSECURE_SECRETS.has(value) || value.includes('CHANGE_ME')) {
      throw new Error(
        `[Config] Refusing to start in production with an insecure/default ${name}. ` +
        `Generate one with: openssl rand -hex 32`
      );
    }
  }

  if (env.JWT_SECRET === env.REFRESH_TOKEN_SECRET) {
    throw new Error('[Config] JWT_SECRET and REFRESH_TOKEN_SECRET must be different in production.');
  }
}

let _env: Env;

function loadDotEnvFiles() {
  // In production the environment must come from the process
  // (systemd EnvironmentFile / container env). Never let a stray `.env`
  // left on the server silently inject development values.
  if (process.env.NODE_ENV === 'production') return;

  try {
    const fs = require('fs');
    const path = require('path');
    const candidatePaths = [
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), '../.env'),
      path.resolve(__dirname, '../../.env'),
      path.resolve(__dirname, '../../../.env'),
    ];

    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        const fileContent = fs.readFileSync(p, 'utf8');
        for (const line of fileContent.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.slice(0, eqIdx).trim();
            let val = trimmed.slice(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.slice(1, -1);
            }
            if (process.env[key] === undefined) {
              process.env[key] = val;
            }
          }
        }
      }
    }
  } catch {}
}

export function loadEnv(): Env {
  if (!_env) {
    loadDotEnvFiles();
    const rawEnv = {
      ...process.env,
      S3_ENDPOINT: process.env.S3_ENDPOINT || process.env.R2_ENDPOINT,
      S3_REGION: process.env.S3_REGION || process.env.R2_REGION || 'us-east-1',
      S3_ACCESS_KEY: process.env.S3_ACCESS_KEY || process.env.R2_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID,
      S3_SECRET_KEY: process.env.S3_SECRET_KEY || process.env.R2_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY,
      S3_BUCKET: process.env.S3_BUCKET || process.env.R2_BUCKET || 'poslite',
      S3_PUBLIC_BASE_URL: process.env.S3_PUBLIC_BASE_URL || process.env.R2_PUBLIC_BASE_URL,
    };
    _env = envSchema.parse(rawEnv);
    assertProductionSecrets(_env);
  }
  return _env;
}

export function getEnv(): Env {
  if (!_env) {
    return loadEnv();
  }
  return _env;
}
