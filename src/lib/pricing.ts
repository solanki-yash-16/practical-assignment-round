import type { Coupon, DeliveryMode } from '@/types/database';

export type AddonKey = 'mentor_hours' | 'certificate' | 'placement_support';

export interface AddonCatalogItem {
  key: AddonKey;
  label: string;
  description: string;
  priceInr: number;
}

export const ADDON_CATALOG: AddonCatalogItem[] = [
  {
    key: 'mentor_hours',
    label: '1:1 Mentor Hours (4 Sessions)',
    description: 'Dedicated architecture & code reviews with a senior practitioner.',
    priceInr: 3500,
  },
  {
    key: 'certificate',
    label: 'Verified Credential Pack',
    description: 'Tamper-evident PDF certificate with public verification link.',
    priceInr: 1200,
  },
  {
    key: 'placement_support',
    label: 'Career & Placement Support',
    description: 'Mock interviews, resume audit, and partner hiring referrals.',
    priceInr: 4500,
  },
];

export const TAX_RATE = 0.18; // 18% GST

export interface PricingInput {
  basePriceInr: number;
  selfPacedDiscountPct: number;
  corporateMultiplier: number;
  mode: DeliveryMode;
  seats: number;
  addons: AddonKey[];
  cohortStartDate?: string | null;
  coupon?: Coupon | null;
}

export interface PricingBreakdown {
  unitCoursePriceInr: number;
  addonsPerSeatInr: number;
  subtotalInr: number;
  volumeDiscountPct: number;
  volumeDiscountInr: number;
  earlyBirdEligible: boolean;
  earlyBirdDiscountInr: number;
  couponDiscountInr: number;
  couponError: string | null;
  taxableAmountInr: number;
  taxInr: number;
  totalInr: number;
  perSeatTotalInr: number;
}

/**
 * Pure, deterministic transactional pricing engine.
 * Used both on the client for instant calculator previews and on the server
 * in `/api/checkout` to guarantee tamper-proof order totals.
 */
export function calculatePricing(input: PricingInput): PricingBreakdown {
  const seats = Math.max(1, Math.floor(input.seats || 1));

  // 1. Mode-adjusted unit course price
  let unitCoursePriceInr = input.basePriceInr;
  if (input.mode === 'self_paced') {
    unitCoursePriceInr = Math.round(
      input.basePriceInr * (1 - (input.selfPacedDiscountPct || 30) / 100)
    );
  } else if (input.mode === 'corporate') {
    unitCoursePriceInr = Math.round(
      input.basePriceInr * (input.corporateMultiplier || 1.15)
    );
  }

  // 2. Add-ons per seat
  const addonsPerSeatInr = input.addons.reduce((sum, key) => {
    const item = ADDON_CATALOG.find((a) => a.key === key);
    return sum + (item ? item.priceInr : 0);
  }, 0);

  const subtotalInr = (unitCoursePriceInr + addonsPerSeatInr) * seats;

  // 3. Automatic volume discount from seat floor (>= 5 seats)
  let volumeDiscountPct = 0;
  if (seats >= 20) volumeDiscountPct = 20;
  else if (seats >= 10) volumeDiscountPct = 15;
  else if (seats >= 5) volumeDiscountPct = 10;

  const volumeDiscountInr = Math.round(subtotalInr * (volumeDiscountPct / 100));

  // 4. Automatic Early-Bird discount (10% off if cohort starts >= 14 days from now)
  let earlyBirdEligible = false;
  if (input.mode !== 'self_paced' && input.cohortStartDate) {
    const startMs = new Date(input.cohortStartDate).getTime();
    const daysUntilStart = (startMs - Date.now()) / (1000 * 60 * 60 * 24);
    if (daysUntilStart >= 14) {
      earlyBirdEligible = true;
    }
  }
  const afterVolume = subtotalInr - volumeDiscountInr;
  const earlyBirdDiscountInr = earlyBirdEligible
    ? Math.round(afterVolume * 0.1)
    : 0;

  // 5. Coupon validation & discount
  let couponDiscountInr = 0;
  let couponError: string | null = null;
  const afterEarlyBird = Math.max(0, afterVolume - earlyBirdDiscountInr);

  if (input.coupon) {
    const c = input.coupon;
    const isExpired = c.expires_at ? new Date(c.expires_at).getTime() < Date.now() : false;
    const isExhausted = c.times_used >= c.max_uses;

    if (!c.is_active) {
      couponError = 'This coupon is no longer active.';
    } else if (isExpired) {
      couponError = 'This coupon has expired.';
    } else if (isExhausted) {
      couponError = 'This coupon has reached its usage limit.';
    } else {
      if (c.discount_type === 'percent') {
        couponDiscountInr = Math.round(afterEarlyBird * (c.discount_value / 100));
      } else {
        couponDiscountInr = Math.min(afterEarlyBird, c.discount_value);
      }
    }
  }

  // 6. Tax-inclusive calculation (18% GST)
  const taxableAmountInr = Math.max(0, afterEarlyBird - couponDiscountInr);
  const taxInr = Math.round(taxableAmountInr * TAX_RATE);
  const totalInr = taxableAmountInr + taxInr;
  const perSeatTotalInr = Math.round(totalInr / seats);

  return {
    unitCoursePriceInr,
    addonsPerSeatInr,
    subtotalInr,
    volumeDiscountPct,
    volumeDiscountInr,
    earlyBirdEligible,
    earlyBirdDiscountInr,
    couponDiscountInr,
    couponError,
    taxableAmountInr,
    taxInr,
    totalInr,
    perSeatTotalInr,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
