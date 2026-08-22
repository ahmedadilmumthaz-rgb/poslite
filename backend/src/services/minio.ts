// BoliFlow API — MinIO Object Storage Service
// Handles file uploads to MinIO (S3-compatible) for product images, receipts, etc.

import { Client } from 'minio';
import { getEnv } from '../config/env';

let _client: Client | null = null;
let _bucket: string;

function getClient(): Client {
  if (!_client) {
    const env = getEnv();
    if (!env.MINIO_ENDPOINT) {
      throw new Error('[MinIO] MINIO_ENDPOINT not configured');
    }
    _client = new Client({
      endPoint: env.MINIO_ENDPOINT,
      port: env.MINIO_PORT || 9000,
      useSSL: false,
      accessKey: env.MINIO_ACCESS_KEY || 'minioadmin',
      secretKey: env.MINIO_SECRET_KEY || 'minioadmin',
    });
    _bucket = env.MINIO_BUCKET || 'boliflow';
  }
  return _client;
}

export async function ensureBucket(): Promise<void> {
  try {
    const client = getClient();
    const exists = await client.bucketExists(_bucket);
    if (!exists) {
      await client.makeBucket(_bucket, 'us-east-1');
      // Set public read policy for product images
      const policy = {
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: ['*'] },
            Action: ['s3:GetObject'],
            Resource: [`arn:aws:s3:::${_bucket}/products/*`],
          },
        ],
      };
      await client.setBucketPolicy(_bucket, JSON.stringify(policy));
      console.log(`[MinIO] Bucket "${_bucket}" created with public-read for /products/*`);
    } else {
      console.log(`[MinIO] Bucket "${_bucket}" exists`);
    }
  } catch (err: any) {
    console.warn(`[MinIO] Could not ensure bucket (non-fatal): ${err.message}`);
  }
}

export async function uploadFile(
  buffer: Buffer,
  key: string,
  contentType: string
): Promise<string> {
  const client = getClient();
  await client.putObject(_bucket, key, buffer, buffer.length, {
    'Content-Type': contentType,
  });
  return `/api/uploads/files/${_bucket}/${key}`;
}

export async function getPresignedUrl(key: string): Promise<string> {
  const client = getClient();
  return client.presignedGetObject(_bucket, key, 3600);
}

export async function deleteFile(key: string): Promise<void> {
  const client = getClient();
  await client.removeObject(_bucket, key);
}

export async function getFileStream(key: string) {
  const client = getClient();
  return client.getObject(_bucket, key);
}

export async function fileExists(key: string): Promise<boolean> {
  try {
    const client = getClient();
    await client.statObject(_bucket, key);
    return true;
  } catch {
    return false;
  }
}

export function isConfigured(): boolean {
  try {
    return !!getEnv().MINIO_ENDPOINT;
  } catch {
    return false;
  }
}
