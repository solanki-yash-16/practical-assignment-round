import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const EditFeedbackSchema = z.object({
  comment: z.string().trim().min(2).max(2000),
});

async function requireStaff() {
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

  if (!actor || !['instructor', 'admin'].includes(actor.role)) {
    return {
      error: NextResponse.json(
        { error: 'Instructor or Admin access required' },
        { status: 403 }
      ),
    };
  }

  return { admin };
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ feedbackId: string }> }
) {
  try {
    const auth = await requireStaff();
    if ('error' in auth) return auth.error;

    const { feedbackId } = await context.params;
    const body = await req.json();
    const parsed = EditFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Comment must be 2–2000 chars' }, { status: 400 });
    }

    const { data: feedback, error } = await auth.admin
      .from('submission_feedback')
      .update({ comment: parsed.data.comment })
      .eq('id', feedbackId)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!feedback) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Review updated successfully.', feedback });
  } catch (err) {
    console.error('Edit feedback error:', err);
    return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ feedbackId: string }> }
) {
  try {
    const auth = await requireStaff();
    if ('error' in auth) return auth.error;

    const { feedbackId } = await context.params;
    const { error } = await auth.admin
      .from('submission_feedback')
      .delete()
      .eq('id', feedbackId);

    if (error) throw error;
    return NextResponse.json({ message: 'Review deleted successfully.', deleted: true });
  } catch (err) {
    console.error('Delete feedback error:', err);
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}
