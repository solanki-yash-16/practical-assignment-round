import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { calculatePricing, type AddonKey } from '@/lib/pricing';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const PricingSchema = z.object({
  courseId: uuidString,
  cohortId: uuidString.nullable().optional(),
  mode: z.enum(['cohort', 'self_paced', 'corporate']),
  seats: z.number().int().min(1).max(500).default(1),
  addons: z
    .array(z.enum(['mentor_hours', 'certificate', 'placement_support']))
    .default([]),
  couponCode: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = PricingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid pricing parameters', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { courseId, cohortId, mode, seats, addons, couponCode } = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: course, error: courseErr } = await admin
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .single();

    if (courseErr || !course) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    let cohortStartDate: string | null = null;
    if (cohortId) {
      const { data: cohort } = await admin
        .from('cohorts')
        .select('start_date')
        .eq('id', cohortId)
        .single();
      cohortStartDate = cohort?.start_date || null;
    }

    let coupon = null;
    let couponNotFound = false;
    if (couponCode && couponCode.length > 0) {
      const { data: foundCoupon } = await admin
        .from('coupons')
        .select('*')
        .ilike('code', couponCode)
        .single();
      if (foundCoupon) coupon = foundCoupon;
      else couponNotFound = true;
    }

    const breakdown = calculatePricing({
      basePriceInr: course.base_price_inr,
      selfPacedDiscountPct: course.self_paced_discount_pct,
      corporateMultiplier: Number(course.corporate_multiplier),
      mode,
      seats,
      addons: addons as AddonKey[],
      cohortStartDate,
      coupon,
    });

    if (couponNotFound && couponCode) {
      breakdown.couponError = `Coupon "${couponCode.toUpperCase()}" was not found.`;
    }

    if (breakdown.couponError) {
      return NextResponse.json(
        { error: breakdown.couponError, breakdown },
        { status: 400 }
      );
    }

    return NextResponse.json({
      message: 'Pricing calculated successfully.',
      breakdown,
    });
  } catch (err) {
    console.error('Pricing API error:', err);
    return NextResponse.json({ error: 'Failed to calculate pricing' }, { status: 500 });
  }
}
