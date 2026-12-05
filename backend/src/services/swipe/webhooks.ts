// BoliFlow API — Swipe webhook signature verification
// Standard Webhooks style: HMAC-SHA256 over id.timestamp.rawBody, base64.
// Swipe's reference mock treats the tail of whsec_ as literal bytes; we also
// accept the base64-decoded variant used by the wider Standard Webhooks ecosystem.

import { createHmac, timingSafeEqual } from 'node:crypto';

export const MAX_SKEW_SECONDS = 300;

export interface SwipeWebhookHeaders {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
}

function candidateKeys(secret: string): Buffer[] {
  const tail = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const keys = [Buffer.from(tail, 'utf8')];
  try {
    const decoded = Buffer.from(tail, 'base64');
    if (decoded.length > 0) keys.push(decoded);
  } catch {
    // not base64
  }
  return keys;
}

export function signSwipeWebhook(secret: string, id: string, timestamp: string, body: string): string {
  const tail = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const mac = createHmac('sha256', Buffer.from(tail, 'utf8'));
  mac.update(`${id}.${timestamp}.`);
  mac.update(body);
  return `v1,${mac.digest('base64')}`;
}

export function verifySwipeWebhook(
  rawBody: string,
  headers: SwipeWebhookHeaders,
  secret: string,
  nowMs: number = Date.now()
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(nowMs / 1000 - ts) > MAX_SKEW_SECONDS) return false;

  const provided = signature
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.startsWith('v1,') ? s.slice(3) : s));

  const signed = `${id}.${timestamp}.${rawBody}`;

  for (const key of candidateKeys(secret)) {
    const expected = createHmac('sha256', key).update(signed).digest('base64');
    const expectedBuf = Buffer.from(expected);
    for (const candidate of provided) {
      const got = Buffer.from(candidate);
      if (got.length === expectedBuf.length && timingSafeEqual(got, expectedBuf)) {
        return true;
      }
    }
  }

  return false;
}
