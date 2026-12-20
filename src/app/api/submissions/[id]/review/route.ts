import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { evaluateCompletionGate } from '@/lib/completion';
import { sendTransactionalEmail } from '@/lib/email';

const ReviewSchema = z.object({
  action: z.enum(['revision_requested', 'passed', 'failed']),
  comment: z.string().min(3).max(2000),
  gradeScore: z.number().int().min(0).max(100).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: submissionId } = await context.params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const admin = createAdminSupabaseClient();
    const { data: reviewer } = await admin
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .single();

    if (!reviewer || !['instructor', 'admin'].includes(reviewer.role)) {
      return NextResponse.json({ error: 'Instructor or Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid review payload' }, { status: 400 });
    }

    const { action, comment, gradeScore } = parsed.data;

    const { data: submission, error: subErr } = await admin
      .from('submissions')
      .update({
        status: action,
        grade_score: gradeScore ?? (action === 'passed' ? 90 : null),
      })
      .eq('id', submissionId)
      .select('*, profiles(email, full_name)')
      .single();

    if (subErr || !submission) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }

    // Record immutable feedback log
    const { data: feedback } = await admin
      .from('submission_feedback')
      .insert({
        submission_id: submissionId,
        reviewer_id: user.id,
        action,
        comment,
      })
      .select()
      .single();

    // Re-evaluate completion gate & advance/revert pipeline
    const gate = await evaluateCompletionGate(submission.enrolment_id);
    if (!gate.eligible) {
      // If a revision was requested or submission failed, revoke any previously issued certificate
      await admin
        .from('certificates')
        .delete()
        .eq('enrolment_id', submission.enrolment_id);
    }
    await admin
      .from('enrolments')
      .update({
        progress_pct: gate.progressPct,
        pipeline_stage: action === 'passed' ? 'assessed' : 'in_progress',
        ...(gate.eligible ? {} : { completed_at: null }),
      })
      .eq('id', submission.enrolment_id);

    const learnerProfile = submission.profiles as { email?: string; full_name?: string } | null;
    if (learnerProfile?.email) {
      await sendTransactionalEmail({
        to: learnerProfile.email,
        subject: `Assignment v${submission.version_number} Reviewed: ${action.replace('_', ' ').toUpperCase()}`,
        template: 'submission_feedback',
        html: `<p>Hi ${learnerProfile.full_name || 'Learner'},</p><p>Your submission (v${submission.version_number}) was reviewed by ${reviewer.full_name}.</p><p><strong>Status:</strong> ${action}</p><p><strong>Feedback:</strong> ${comment}</p>`,
        payload: { submissionId, action },
      });
    }

    return NextResponse.json({ message: 'Submission review saved successfully.', submission, feedback, gate });
  } catch (err) {
    console.error('Submission review error:', err);
    return NextResponse.json({ error: 'Failed to review submission' }, { status: 500 });
  }
}
