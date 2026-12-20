import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { calculatePricing, ADDON_CATALOG, type AddonKey } from '@/lib/pricing';
import { sendTransactionalEmail } from '@/lib/email';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const CheckoutSchema = z.object({
  courseId: uuidString,
  cohortId: uuidString.nullable().optional(),
  mode: z.enum(['cohort', 'self_paced', 'corporate']),
  seats: z.number().int().min(1).max(500).default(1),
  corporateOrgName: z.string().trim().optional(),
  addons: z
    .array(z.enum(['mentor_hours', 'certificate', 'placement_support']))
    .default([]),
  couponCode: z.string().trim().optional(),
  paymentGateway: z.enum(['razorpay', 'demo_gateway']).default('razorpay'),
  razorpayOrderId: z.string().optional(),
  razorpayPaymentId: z.string().optional(),
  razorpaySignature: z.string().optional(),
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

    const body = await req.json();
    const parsed = CheckoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid checkout payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      courseId,
      cohortId,
      mode,
      seats,
      corporateOrgName,
      addons,
      couponCode,
      paymentGateway,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    } = parsed.data;

    // Verify Razorpay HMAC signature when Razorpay is used
    if (paymentGateway === 'razorpay' && process.env.RAZORPAY_KEY_SECRET) {
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return NextResponse.json(
          { error: 'Missing Razorpay payment verification fields.' },
          { status: 400 }
        );
      }
      const expectedSig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      if (expectedSig !== razorpaySignature) {
        return NextResponse.json(
          { error: 'Invalid Razorpay payment signature.' },
          { status: 400 }
        );
      }
    }

    const admin = createAdminSupabaseClient();

    const [{ data: profile }, { data: course }] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).single(),
      admin.from('courses').select('*, tracks(name)').eq('id', courseId).single(),
    ]);

    if (!course) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    let cohort = null;
    if (cohortId) {
      const { data: foundCohort } = await admin
        .from('cohorts')
        .select('*')
        .eq('id', cohortId)
        .single();
      if (!foundCohort) {
        return NextResponse.json({ error: 'Cohort not found' }, { status: 404 });
      }
      if (foundCohort.seats_taken + seats > foundCohort.seat_cap) {
        return NextResponse.json(
          { error: 'Not enough seats remaining in this cohort.' },
          { status: 409 }
        );
      }
      cohort = foundCohort;
    }

    let coupon = null;
    if (couponCode) {
      const { data: foundCoupon } = await admin
        .from('coupons')
        .select('*')
        .ilike('code', couponCode)
        .single();
      if (!foundCoupon) {
        return NextResponse.json({ error: 'Invalid coupon code.' }, { status: 400 });
      }
      coupon = foundCoupon;
    }

    const breakdown = calculatePricing({
      basePriceInr: course.base_price_inr,
      selfPacedDiscountPct: course.self_paced_discount_pct,
      corporateMultiplier: Number(course.corporate_multiplier),
      mode,
      seats,
      addons: addons as AddonKey[],
      cohortStartDate: cohort?.start_date || null,
      coupon,
    });

    if (breakdown.couponError) {
      return NextResponse.json({ error: breakdown.couponError }, { status: 400 });
    }

    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}`;
    const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;
    const gatewayPaymentId =
      paymentGateway === 'razorpay' && razorpayPaymentId
        ? razorpayPaymentId
        : `${paymentGateway}_${crypto.randomUUID().slice(0, 12)}`;

    // 1. Record transactional order
    const { data: order, error: orderErr } = await admin
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: user.id,
        course_id: course.id,
        cohort_id: cohort?.id || null,
        mode,
        seats,
        corporate_org_name: corporateOrgName || null,
        addons,
        coupon_code: coupon ? coupon.code : null,
        subtotal_inr: breakdown.subtotalInr,
        volume_discount_inr: breakdown.volumeDiscountInr,
        early_bird_discount_inr: breakdown.earlyBirdDiscountInr,
        coupon_discount_inr: breakdown.couponDiscountInr,
        tax_inr: breakdown.taxInr,
        total_inr: breakdown.totalInr,
        payment_gateway: paymentGateway,
        gateway_payment_id: gatewayPaymentId,
        status: 'paid',
      })
      .select()
      .single();

    if (orderErr || !order) {
      throw orderErr || new Error('Order creation failed');
    }

    // 2. Increment coupon usage if applied
    if (coupon && breakdown.couponDiscountInr > 0) {
      await admin
        .from('coupons')
        .update({ times_used: coupon.times_used + 1 })
        .eq('id', coupon.id);
    }

    // 3. Create accounting-ready invoice
    const lineItems = [
      {
        label: `${course.title} (${mode.replace('_', ' ')}) x ${seats} seat(s)`,
        amountInr: breakdown.unitCoursePriceInr * seats,
      },
      ...addons.map((key) => {
        const addon = ADDON_CATALOG.find((a) => a.key === key);
        return {
          label: `${addon?.label || key} x ${seats}`,
          amountInr: (addon?.priceInr || 0) * seats,
        };
      }),
    ];
    if (breakdown.volumeDiscountInr > 0) {
      lineItems.push({
        label: `Volume Discount (${breakdown.volumeDiscountPct}%)`,
        amountInr: -breakdown.volumeDiscountInr,
      });
    }
    if (breakdown.earlyBirdDiscountInr > 0) {
      lineItems.push({
        label: 'Early-Bird Cohort Discount (10%)',
        amountInr: -breakdown.earlyBirdDiscountInr,
      });
    }
    if (breakdown.couponDiscountInr > 0 && coupon) {
      lineItems.push({
        label: `Coupon (${coupon.code})`,
        amountInr: -breakdown.couponDiscountInr,
      });
    }
    lineItems.push({
      label: 'GST (18%)',
      amountInr: breakdown.taxInr,
    });

    const { data: invoice } = await admin
      .from('invoices')
      .insert({
        invoice_number: invoiceNumber,
        order_id: order.id,
        user_id: user.id,
        billing_name: profile?.full_name || user.email || 'Learner',
        billing_email: user.email || '',
        line_items: lineItems,
        total_inr: breakdown.totalInr,
      })
      .select()
      .single();

    // 4. Create or retrieve enrolment
    let existingEnrolQuery = admin
      .from('enrolments')
      .select('id')
      .eq('user_id', user.id)
      .eq('course_id', course.id);
    existingEnrolQuery = cohort?.id
      ? existingEnrolQuery.eq('cohort_id', cohort.id)
      : existingEnrolQuery.is('cohort_id', null);
    const { data: existingEnrolment } = await existingEnrolQuery.maybeSingle();

    let enrolmentId = existingEnrolment?.id;
    if (!enrolmentId) {
      const { data: enrolment, error: enrolErr } = await admin
        .from('enrolments')
        .insert({
          user_id: user.id,
          course_id: course.id,
          cohort_id: cohort?.id || null,
          order_id: order.id,
          mode,
          pipeline_stage: 'enrolled',
          payment_cleared: true,
        })
        .select()
        .single();

      if (enrolErr) throw enrolErr;
      enrolmentId = enrolment.id;
    }

    if (cohort) {
      await admin
        .from('cohorts')
        .update({ seats_taken: cohort.seats_taken + seats })
        .eq('id', cohort.id);
    }

    // 5. Send welcome email notification
    await sendTransactionalEmail({
      to: user.email || '',
      subject: `Welcome to ${course.title} — Enrolment Confirmed (${orderNumber})`,
      template: 'welcome_enrolment',
      html: `<p>Hi ${profile?.full_name || 'Learner'},</p><p>Your enrolment in <strong>${course.title}</strong> is confirmed. Invoice <strong>${invoiceNumber}</strong> is ready in your dashboard.</p>`,
      payload: { orderId: order.id, enrolmentId, courseId: course.id },
    });

    return NextResponse.json(
      {
        message: 'Enrolment and payment completed successfully.',
        order,
        invoice,
        enrolmentId,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Checkout error:', err);
    return NextResponse.json(
      { error: 'Checkout failed. Please try again.' },
      { status: 500 }
    );
  }
}
