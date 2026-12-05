// BoliFlow API — Swipe configuration
// Credentials are managed from tenant management and stored in SwipeSettings.
// Environment variables remain a fallback for local/dev setups.

import { PrismaClient } from '@prisma/client';

export type SwipeEnvironment = 'development' | 'production' | 'mock';
export type SwipePaymentType = 'QR' | 'LINK';

export interface SwipeConfig {
  enabled: boolean;
  environment: SwipeEnvironment;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  currency: 'MVR' | 'USD';
  paymentType: SwipePaymentType;
}

const BASE_URLS: Record<SwipeEnvironment, string> = {
  development: 'https://merchant-api.swipeapp.dev',
  production: 'https://merchants-api.swipe.mv',
  mock: 'http://127.0.0.1:8080',
};

export function resolveBaseUrl(environment: SwipeEnvironment, override?: string | null): string {
  const value = (override || '').trim();
  return (value || BASE_URLS[environment] || BASE_URLS.development).replace(/\/+$/, '');
}

function normalizeEnvironment(value: string | null | undefined): SwipeEnvironment {
  const env = String(value || 'development').toLowerCase();
  return env === 'production' || env === 'mock' ? env : 'development';
}

function normalizePaymentType(value: string | null | undefined): SwipePaymentType {
  const type = String(value || 'QR').toUpperCase();
  return type === 'LINK' ? 'LINK' : 'QR';
}

export async function getSwipeConfig(prisma: PrismaClient): Promise<SwipeConfig> {
  const row = await prisma.swipeSettings.findUnique({ where: { id: 'default' } });

  const environment = normalizeEnvironment(row?.environment || process.env.SWIPE_ENV);
  const clientId = row?.clientId || process.env.SWIPE_CLIENT_ID || '';
  const clientSecret = row?.clientSecret || process.env.SWIPE_CLIENT_SECRET || '';
  const webhookSecret = row?.webhookSecret || process.env.SWIPE_WEBHOOK_SECRET || '';
  const requestedEnabled = row ? row.enabled : true;
  const enabled = requestedEnabled && !!clientId && !!clientSecret && !!webhookSecret;

  return {
    enabled,
    environment,
    baseUrl: resolveBaseUrl(environment, row?.baseUrl || process.env.SWIPE_BASE_URL),
    clientId,
    clientSecret,
    webhookSecret,
    currency: String(row?.currency || process.env.SWIPE_CURRENCY || 'MVR').toUpperCase() === 'USD' ? 'USD' : 'MVR',
    paymentType: normalizePaymentType(row?.paymentType || process.env.SWIPE_PAYMENT_TYPE),
  };
}

export function assertSwipeConfigured(config: SwipeConfig): void {
  if (!config.enabled || !config.clientId || !config.clientSecret) {
    throw new Error('Swipe payments are not configured');
  }
}

export interface SwipeSettingsView {
  enabled: boolean;
  environment: SwipeEnvironment;
  baseUrl: string;
  clientId: string;
  clientSecretSet: boolean;
  webhookSecretSet: boolean;
  currency: 'MVR' | 'USD';
  paymentType: SwipePaymentType;
  webhookUrl: string;
}

export function toSettingsView(config: SwipeConfig, frontendUrl?: string): SwipeSettingsView {
  return {
    enabled: config.enabled,
    environment: config.environment,
    baseUrl: config.baseUrl,
    clientId: config.clientId,
    clientSecretSet: !!config.clientSecret,
    webhookSecretSet: !!config.webhookSecret,
    currency: config.currency,
    paymentType: config.paymentType,
    webhookUrl: `${(frontendUrl || '').replace(/\/+$/, '')}/api/billing/webhooks/swipe`,
  };
}
