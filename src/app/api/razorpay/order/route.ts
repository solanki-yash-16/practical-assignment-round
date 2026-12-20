import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { calculatePricing, type AddonKey } from '@/lib/pricing';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const RazorpayOrderSchema = z.object({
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
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: 'Razorpay keys are not configured on the server.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const parsed = RazorpayOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order request' }, { status: 400 });
    }

    const { courseId, cohortId, mode, seats, addons, couponCode } = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: course } = await admin
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .single();
    if (!course) {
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
    if (couponCode) {
      const { data: foundCoupon } = await admin
        .from('coupons')
        .select('*')
        .ilike('code', couponCode)
        .single();
      coupon = foundCoupon || null;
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

    const amountPaise = Math.max(100, breakdown.totalInr * 100);
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `ptl_${Date.now()}`,
        notes: {
          courseId,
          userId: user.id,
          mode,
          seats: String(seats),
        },
      }),
    });

    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok) {
      return NextResponse.json(
        { error: rzpOrder?.error?.description || 'Failed to create Razorpay order' },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        orderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId,
        courseTitle: course.title,
        userEmail: user.email || '',
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Razorpay order error:', err);
    return NextResponse.json(
      { error: 'Could not initiate Razorpay order' },
      { status: 500 }
    );
  }
}
