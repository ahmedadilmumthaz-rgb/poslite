// BoliFlow API — Swipe API client
// Only creates one-off payment requests and reads their status.

import type { SwipeConfig } from './config';
import { getSwipeToken } from './token';

export type SwipePaymentStatus = 'PENDING' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';

export interface SwipePayment {
  id: string;
  amount: number;
  currency: string;
  status: SwipePaymentStatus;
  reference: string;
  short_code?: string;
  qr_data?: string;
  payment_url?: string;
  created_at?: string;
}

export class SwipeApiError extends Error {
  status: number;
  type?: string;
  detail?: string;

  constructor(status: number, payload: any) {
    super(payload?.detail || payload?.error || `Swipe API error (${status})`);
    this.name = 'SwipeApiError';
    this.status = status;
    this.type = payload?.type;
    this.detail = payload?.detail;
  }
}

async function swipeFetch<T>(
  config: SwipeConfig,
  path: string,
  init: RequestInit,
  retryOn401 = true
): Promise<T> {
  const token = await getSwipeToken(config);
  const response = await fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401 && retryOn401) {
    await getSwipeToken(config, true);
    return swipeFetch<T>(config, path, init, false);
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new SwipeApiError(response.status, payload);
  }

  return await response.json() as T;
}

export interface CreateSwipePaymentInput {
  amount: number;
  currency: 'MVR' | 'USD';
  type: 'QR' | 'LINK';
  description: string;
}

export async function createSwipePayment(
  config: SwipeConfig,
  input: CreateSwipePaymentInput
): Promise<SwipePayment> {
  return swipeFetch<SwipePayment>(config, '/api/v1/payments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: Number(input.amount.toFixed(2)),
      currency: input.currency,
      type: input.type,
      description: input.description,
    }),
  });
}

export async function getSwipePayment(config: SwipeConfig, paymentId: string): Promise<SwipePayment> {
  return swipeFetch<SwipePayment>(config, `/api/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
  });
}

export async function testSwipeConnection(config: SwipeConfig): Promise<{ clientId?: string; merchantId?: string; scopes?: string[] }> {
  return swipeFetch<any>(config, '/api/v1/whoami', { method: 'GET' });
}
