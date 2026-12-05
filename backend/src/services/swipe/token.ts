// BoliFlow API — Swipe OAuth2 token cache
// Client-credentials tokens are cached with a safety margin and single-flight
// refresh so concurrent requests do not stampede the token endpoint.

import type { SwipeConfig } from './config';

interface CachedToken {
  token: string;
  expiresAt: number;
}

const cache = new Map<string, CachedToken>();
const inflight = new Map<string, Promise<CachedToken>>();

function cacheKey(config: SwipeConfig): string {
  return `${config.baseUrl}|${config.clientId}`;
}

async function fetchToken(config: SwipeConfig): Promise<CachedToken> {
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
  const body = new URLSearchParams({ grant_type: 'client_credentials' });

  const response = await fetch(`${config.baseUrl}/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Swipe token request failed (${response.status}): ${detail.slice(0, 200)}`);
  }

  const data = await response.json() as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Swipe token response did not include an access token');
  }

  const ttlSeconds = Math.max(60, Number(data.expires_in) || 3600);
  return {
    token: data.access_token,
    expiresAt: Date.now() + (ttlSeconds - 60) * 1000,
  };
}

export async function getSwipeToken(config: SwipeConfig, force = false): Promise<string> {
  const key = cacheKey(config);
  const cached = cache.get(key);
  if (!force && cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }

  const existing = inflight.get(key);
  if (existing) {
    return (await existing).token;
  }

  const promise = fetchToken(config)
    .then((result) => {
      cache.set(key, result);
      return result;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return (await promise).token;
}

export function clearSwipeTokenCache(): void {
  cache.clear();
  inflight.clear();
}
