import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

/**
 * Generates a short-lived signed URL for private assignment files (`submissions` bucket).
 * Accessible only to the owning learner, instructors, or admins.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const admin = createAdminSupabaseClient();
    const [{ data: actor }, { data: sub }] = await Promise.all([
      admin.from('profiles').select('role').eq('id', user.id).single(),
      admin.from('submissions').select('user_id, file_url').eq('id', id).single(),
    ]);

    if (!sub || !sub.file_url) {
      return NextResponse.json({ error: 'Submission file not found' }, { status: 404 });
    }

    const isStaff = actor && ['instructor', 'admin'].includes(actor.role);
    if (sub.user_id !== user.id && !isStaff) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data, error } = await admin.storage
      .from('submissions')
      .createSignedUrl(sub.file_url, 120);

    if (error || !data?.signedUrl) {
      return NextResponse.json({ error: 'Could not generate download link' }, { status: 500 });
    }

    return NextResponse.redirect(data.signedUrl);
  } catch (err) {
    console.error('Submission file download error:', err);
    return NextResponse.json({ error: 'Failed to fetch file' }, { status: 500 });
  }
}
