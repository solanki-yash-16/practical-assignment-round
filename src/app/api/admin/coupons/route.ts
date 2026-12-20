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

const uuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const UpdateCouponSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean().optional(),
  description: z.string().trim().max(200).optional(),
  discountType: z.enum(['percent', 'fixed']).optional(),
  discountValue: z.number().int().min(1).max(100000).optional(),
  isSingleUse: z.boolean().optional(),
  maxUses: z.number().int().min(1).max(10000).optional(),
  expiresAt: z.string().nullable().optional(),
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

    return NextResponse.json({ message: 'Coupon created successfully.', coupon }, { status: 201 });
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
    const parsed = UpdateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = {};
    if (d.isActive !== undefined) updates.is_active = d.isActive;
    if (d.description !== undefined) updates.description = d.description;
    if (d.discountType !== undefined) updates.discount_type = d.discountType;
    if (d.discountValue !== undefined) {
      if ((d.discountType === 'percent' || d.discountType === undefined) && d.discountValue > 100 && d.discountType === 'percent') {
        return NextResponse.json({ error: 'Percent discount cannot exceed 100' }, { status: 400 });
      }
      updates.discount_value = d.discountValue;
    }
    if (d.isSingleUse !== undefined) updates.is_single_use = d.isSingleUse;
    if (d.maxUses !== undefined) updates.max_uses = d.isSingleUse ? 1 : d.maxUses;
    if (d.expiresAt !== undefined) {
      updates.expires_at = d.expiresAt ? new Date(d.expiresAt).toISOString() : null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const { data: coupon, error } = await auth.admin
      .from('coupons')
      .update(updates)
      .eq('id', d.id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ message: 'Coupon updated successfully.', ok: true, coupon });
  } catch (err) {
    console.error('Update coupon error:', err);
    return NextResponse.json({ error: 'Failed to update coupon' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;

    const url = new URL(req.url);
    const id = url.searchParams.get('id') || '';
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: 'Invalid coupon id' }, { status: 400 });
    }

    const { error } = await auth.admin
      .from('coupons')
      .delete()
      .eq('id', parsedId.data);

    if (error) throw error;
    return NextResponse.json({ message: 'Coupon deleted successfully.', ok: true });
  } catch (err) {
    console.error('Delete coupon error:', err);
    return NextResponse.json({ error: 'Failed to delete coupon' }, { status: 500 });
  }
}
