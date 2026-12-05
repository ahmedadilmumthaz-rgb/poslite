// BoliFlow API — Plan catalog and limits
// Two self-serve plans (Standard / Pro) plus Enterprise on request.
// Differentiate by scale and support, not by hiding core POS features.

import { PlanType } from '@prisma/client';

export interface PlanLimits {
  outlets: number | null;       // null = unlimited
  users: number | null;         // null = unlimited
  storageGb: number | null;     // null = unlimited
  emailsPerMonth: number | null; // null = unlimited
}

export interface PlanDefinition {
  label: string;
  mrr: number; // monthly recurring revenue in USD (admin reporting)
  support: string;
  limits: PlanLimits;
}

export const DEFAULT_TRIAL_DAYS = 30;

export const PLAN_CATALOG: Record<PlanType, PlanDefinition> = {
  STANDARD: {
    label: 'Standard',
    mrr: 29,
    support: 'Email support',
    limits: { outlets: 1, users: 5, storageGb: 2, emailsPerMonth: 500 },
  },
  PRO: {
    label: 'Pro',
    mrr: 99,
    support: 'Priority support',
    limits: { outlets: 3, users: 15, storageGb: 10, emailsPerMonth: 2000 },
  },
  ENTERPRISE: {
    label: 'Enterprise',
    mrr: 299,
    support: 'Dedicated support',
    limits: { outlets: null, users: null, storageGb: null, emailsPerMonth: null },
  },
};

export function getPlan(plan: PlanType | string | null | undefined): PlanDefinition {
  const key = String(plan || 'STANDARD').toUpperCase();
  return (PLAN_CATALOG as Record<string, PlanDefinition>)[key] || PLAN_CATALOG.STANDARD;
}

export function getPlanLimits(plan: PlanType | string | null | undefined): PlanLimits {
  return getPlan(plan).limits;
}

export function getTrialDays(): number {
  const value = Number(process.env.TRIAL_DAYS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TRIAL_DAYS;
}

export function trialEndsAt(days = getTrialDays()): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}
