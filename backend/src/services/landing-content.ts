// BoliFlow API — Landing page content
// Plan prices and testimonials are stored in PlatformContent (key: "landing")
// and edited from tenant management. The public landing endpoint reads them.

import { PrismaClient, PlanType } from '@prisma/client';
import { z } from 'zod';
import { PLAN_CATALOG } from '../config/plans';

export interface LandingPlan {
  price: number;
  tagline: string;
  features: string[];
}

export interface LandingTestimonial {
  name: string;
  business: string;
  quote: string;
  rating: number;
}

export interface LandingContent {
  currency: string;
  plans: Record<PlanType, LandingPlan>;
  testimonials: LandingTestimonial[];
}

const PLAN_KEYS: PlanType[] = ['STANDARD', 'PRO', 'ENTERPRISE'];

const DEFAULT_TESTIMONIALS: LandingTestimonial[] = [
  {
    name: 'James D.',
    business: 'Café Owner, Melbourne',
    quote: 'The automatic daily Z-report email is phenomenal. Every evening when our register closes, I get full sales and product breakdowns in my inbox.',
    rating: 5,
  },
  {
    name: 'Sarah K.',
    business: 'Bakery Manager, Sydney',
    quote: 'The kitchen display alone saved us 15 minutes per rush. Orders fly in immediately with modifiers, no paper tickets lost.',
    rating: 5,
  },
  {
    name: 'Mike R.',
    business: 'Takeout Chain, Brisbane',
    quote: 'Exporting to Excel and PDF takes one click. Our monthly bookkeeping and tax reports are completely painless now.',
    rating: 5,
  },
];

export const DEFAULT_LANDING_CONTENT: LandingContent = {
  currency: '$',
  plans: {
    STANDARD: {
      price: PLAN_CATALOG.STANDARD.mrr,
      tagline: 'For a single outlet getting started.',
      features: ['1 outlet', '5 team members', 'Core POS + inventory', 'Daily Z-reports', 'Email support'],
    },
    PRO: {
      price: PLAN_CATALOG.PRO.mrr,
      tagline: 'For growing stores and multi-outlet operators.',
      features: ['Up to 3 outlets', '15 team members', 'Purchasing, suppliers & transfers', 'Priority support', 'Advanced reports'],
    },
    ENTERPRISE: {
      price: PLAN_CATALOG.ENTERPRISE.mrr,
      tagline: 'For chains that need custom limits and support.',
      features: ['Unlimited outlets', 'Unlimited team members', 'Dedicated support', 'Custom onboarding', 'Integrations'],
    },
  },
  testimonials: DEFAULT_TESTIMONIALS,
};

export const landingPlanSchema = z.object({
  price: z.coerce.number().min(0).max(100000),
  tagline: z.string().max(200).default(''),
  features: z.array(z.string().max(120)).max(10).default([]),
});

export const landingTestimonialSchema = z.object({
  name: z.string().min(1).max(80),
  business: z.string().max(120).default(''),
  quote: z.string().min(1).max(500),
  rating: z.coerce.number().int().min(1).max(5).default(5),
});

export const landingContentSchema = z.object({
  currency: z.string().min(1).max(8).default('$'),
  plans: z.object({
    STANDARD: landingPlanSchema,
    PRO: landingPlanSchema,
    ENTERPRISE: landingPlanSchema,
  }),
  testimonials: z.array(landingTestimonialSchema).max(20).default([]),
});

export type LandingContentInput = z.infer<typeof landingContentSchema>;

function normalize(raw: any): LandingContent {
  const plans = {} as Record<PlanType, LandingPlan>;

  for (const key of PLAN_KEYS) {
    const stored = raw?.plans?.[key] || {};
    const fallback = DEFAULT_LANDING_CONTENT.plans[key];
    const price = Number(stored.price);
    const features = Array.isArray(stored.features)
      ? stored.features.filter((f: unknown) => typeof f === 'string' && f.trim()).slice(0, 10)
      : fallback.features;

    plans[key] = {
      price: Number.isFinite(price) && price >= 0 ? price : fallback.price,
      tagline: typeof stored.tagline === 'string' ? stored.tagline : fallback.tagline,
      features,
    };
  }

  const testimonials = Array.isArray(raw?.testimonials)
    ? raw.testimonials
        .filter((t: any) => t && typeof t.name === 'string' && typeof t.quote === 'string')
        .slice(0, 20)
        .map((t: any) => ({
          name: t.name,
          business: typeof t.business === 'string' ? t.business : '',
          quote: t.quote,
          rating: Number.isFinite(Number(t.rating)) ? Math.min(5, Math.max(1, Number(t.rating))) : 5,
        }))
    : DEFAULT_LANDING_CONTENT.testimonials;

  return {
    currency: typeof raw?.currency === 'string' && raw.currency ? raw.currency : '$',
    plans,
    testimonials,
  };
}

export async function getLandingContent(prisma: PrismaClient): Promise<LandingContent> {
  const row = await prisma.platformContent.findUnique({ where: { key: 'landing' } });
  return normalize(row?.value);
}

export async function saveLandingContent(
  prisma: PrismaClient,
  content: LandingContentInput,
  userId?: string | null
): Promise<LandingContent> {
  const normalized = normalize(content);
  await prisma.platformContent.upsert({
    where: { key: 'landing' },
    create: { key: 'landing', value: normalized as any, updatedBy: userId || null },
    update: { value: normalized as any, updatedBy: userId || null },
  });
  return normalized;
}
