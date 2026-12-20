import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const CreateCouponSchema = z.object({
  code: z.string().trim().min(2).max(32),
  description: z.string().trim().max(200).default(''),
  discountType: z.enum(['percent', 'fixed']),
  discountValue: z.number().int().min(1).max(100000),
  isSingleUse: z.boolean().default(false),
  maxUses: z.number().int().min(1).max(10000).default(100),
  expiresAt: z.string().nullable().optional(),
});

const ToggleCouponSchema = z.object({
  id: z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i),
  isActive: z.boolean(),
});

async function requireAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) };
  }
  const admin = createAdminSupabaseClient();
  const { data: actor } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  if (!actor || actor.role !== 'admin') {
    return {
      error: NextResponse.json({ error: 'Administrator access required' }, { status: 403 }),
    };
  }
  return { admin };
}

export async function POST(req: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;

    const body = await req.json();
    const parsed = CreateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid coupon details' }, { status: 400 });
    }

    const d = parsed.data;
    const { data: coupon, error } = await auth.admin
      .from('coupons')
      .insert({
        code: d.code.toUpperCase(),
        description: d.description,
        discount_type: d.discountType,
        discount_value: d.discountValue,
        is_single_use: d.isSingleUse,
        max_uses: d.isSingleUse ? 1 : d.maxUses,
        expires_at: d.expiresAt ? new Date(d.expiresAt).toISOString() : null,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      const isConflict = error.message.toLowerCase().includes('unique');
      return NextResponse.json(
        { error: isConflict ? 'Coupon code already exists' : error.message },
        { status: isConflict ? 409 : 400 }
      );
    }

    return NextResponse.json({ coupon }, { status: 201 });
  } catch (err) {
    console.error('Create coupon error:', err);
    return NextResponse.json({ error: 'Failed to create coupon' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;

    const body = await req.json();
    const parsed = ToggleCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const { error } = await auth.admin
      .from('coupons')
      .update({ is_active: parsed.data.isActive })
      .eq('id', parsed.data.id);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Toggle coupon error:', err);
    return NextResponse.json({ error: 'Failed to update coupon' }, { status: 500 });
  }
}
