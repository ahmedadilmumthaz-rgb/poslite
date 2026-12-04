// BoliFlow API — AWS S3 Protocol Object Storage Service
// Fully compatible with r2storage, Cloudflare R2, and AWS S3

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListBucketsCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getEnv } from '../config/env';

let _client: S3Client | null = null;
let _bucket: string = '';
let _endpoint: string = '';
let _publicBaseUrl: string = '';

function resolveConfig() {
  const env = getEnv();
  const rawEndpoint = (env.S3_ENDPOINT || process.env.R2_ENDPOINT || process.env.S3_ENDPOINT || 'https://cdn.mvcdn.cc/s3').trim().replace(/\/+$/, '');
  
  // Ensure endpoint has /s3 if it points to an r2storage instance without /s3
  let endpoint = rawEndpoint;
  if (endpoint.includes('mvcdn.cc') && !endpoint.endsWith('/s3')) {
    endpoint = `${endpoint}/s3`;
  }

  const accessKeyId = env.S3_ACCESS_KEY || process.env.R2_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '';
  const secretAccessKey = env.S3_SECRET_KEY || process.env.R2_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || '';
  const region = env.S3_REGION || process.env.R2_REGION || process.env.AWS_REGION || 'us-east-1';
  const bucket = env.S3_BUCKET || process.env.R2_BUCKET || 'poslite';

  const rawPublicUrl = env.S3_PUBLIC_BASE_URL || process.env.R2_PUBLIC_BASE_URL || (endpoint ? `${endpoint}/${bucket}` : '');
  const publicBaseUrl = rawPublicUrl.replace(/\/+$/, '');

  return { endpoint, accessKeyId, secretAccessKey, region, bucket, publicBaseUrl };
}

/**
 * Returns the initialized AWS S3 SDK client configured for S3 / R2 / r2storage.
 */
export function getClient(): S3Client {
  const cfg = resolveConfig();
  _bucket = cfg.bucket;
  _endpoint = cfg.endpoint;
  _publicBaseUrl = cfg.publicBaseUrl;

  if (!_client) {
    if (!cfg.endpoint && !process.env.AWS_REGION) {
      throw new Error('[S3 Storage] S3_ENDPOINT or R2_ENDPOINT is not configured in .env');
    }

    _client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      forcePathStyle: true, // REQUIRED for r2storage and self-hosted S3 gateways
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
  }
  return _client;
}

export function getBucket(): string {
  const cfg = resolveConfig();
  return cfg.bucket;
}

export function getPublicBaseUrl(): string {
  const cfg = resolveConfig();
  return cfg.publicBaseUrl;
}

/**
 * Verifies bucket existence or checks connectivity with the S3 endpoint.
 */
export async function ensureBucket(): Promise<void> {
  try {
    const client = getClient();
    const bucket = getBucket();
    const { Buckets = [] } = await client.send(new ListBucketsCommand({}));
    const exists = Buckets.some((b) => b.Name === bucket);
    console.log(`[S3 Storage] Connected to ${_endpoint}. Bucket "${bucket}" ${exists ? 'is ready' : 'ready on S3 store'}`);
  } catch (err: any) {
    console.warn(`[S3 Storage] S3 bucket check (non-fatal): ${err.message}`);
  }
}

/**
 * Checks connectivity and returns latency for system diagnostics.
 */
export async function checkStorageHealth(): Promise<{ status: 'ok' | 'degraded' | 'down'; latency?: string; error?: string }> {
  if (!isConfigured()) {
    return { status: 'degraded', error: 'Storage credentials not configured in .env' };
  }

  const start = Date.now();
  try {
    const client = getClient();
    const bucket = getBucket();
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    const duration = Date.now() - start;
    return { status: 'ok', latency: `${duration}ms` };
  } catch (err: any) {
    try {
      const client = getClient();
      await client.send(new ListBucketsCommand({}));
      const duration = Date.now() - start;
      return { status: 'ok', latency: `${duration}ms` };
    } catch (e: any) {
      return { status: 'down', error: e.message || err.message };
    }
  }
}

/**
 * Uploads a file buffer directly to the S3 bucket and returns its public URL:
 * e.g. https://cdn.mvcdn.cc/s3/{bucket}/{key}
 */
export async function uploadFile(
  buffer: Buffer,
  key: string,
  contentType: string
): Promise<string> {
  const client = getClient();
  const bucket = getBucket();
  const publicBaseUrl = getPublicBaseUrl();

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );

  // Return direct public URL (e.g. https://cdn.mvcdn.cc/s3/onelink/filename.webp)
  return `${publicBaseUrl}/${key}`;
}

/**
 * Generates a presigned PUT URL for direct browser uploads.
 */
export async function presignPut(
  key: string,
  contentType: string,
  expiresIn = 900
): Promise<string> {
  const client = getClient();
  const bucket = getBucket();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn }
  );
}

/**
 * Generates a presigned GET URL for temporary file downloads.
 */
export async function getPresignedUrl(key: string, expiresIn = 3600): Promise<string> {
  const client = getClient();
  const bucket = getBucket();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn }
  );
}

/**
 * Deletes a file from the S3 bucket by key.
 */
export async function deleteFile(key: string): Promise<void> {
  const client = getClient();
  const bucket = getBucket();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

/**
 * Streams a file directly from S3.
 */
export async function getFileStream(key: string) {
  const client = getClient();
  const bucket = getBucket();
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return response.Body;
}

/**
 * Checks if a specific key exists in the bucket.
 */
export async function fileExists(key: string): Promise<boolean> {
  try {
    const client = getClient();
    const bucket = getBucket();
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns true if S3 storage credentials are set in .env.
 */
export function isConfigured(): boolean {
  try {
    const env = getEnv();
    const endpoint = env.S3_ENDPOINT || process.env.R2_ENDPOINT || process.env.S3_ENDPOINT;
    const accessKey = env.S3_ACCESS_KEY || process.env.R2_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
    return !!(endpoint || process.env.AWS_REGION) && !!accessKey;
  } catch {
    return !!(process.env.S3_ENDPOINT || process.env.R2_ENDPOINT || process.env.AWS_REGION);
  }
}
