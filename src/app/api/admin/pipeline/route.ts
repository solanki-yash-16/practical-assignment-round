import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { sendTransactionalEmail } from '@/lib/email';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const PipelineActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('advance_stage'),
    enrolmentId: uuidString,
    stage: z.enum([
      'enquiry',
      'enrolled',
      'onboarded',
      'in_progress',
      'assessed',
      'certified',
    ]),
    instructorNotes: z.string().max(2000).optional(),
  }),
  z.object({
    action: z.literal('archive_cohort'),
    cohortId: uuidString,
    isArchived: z.boolean(),
  }),
  z.object({
    action: z.literal('post_announcement'),
    cohortId: uuidString,
    title: z.string().min(2).max(160),
    body: z.string().min(2).max(2000),
  }),
]);

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const admin = createAdminSupabaseClient();
    const { data: actor } = await admin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!actor || !['instructor', 'admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'Staff access required' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = PipelineActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid pipeline action' }, { status: 400 });
    }

    const data = parsed.data;

    if (data.action === 'advance_stage') {
      const updateObj: Record<string, unknown> = { pipeline_stage: data.stage };
      if (data.instructorNotes !== undefined) {
        updateObj.instructor_notes = data.instructorNotes;
      }
      const { data: updatedEnrol, error } = await admin
        .from('enrolments')
        .update(updateObj)
        .eq('id', data.enrolmentId)
        .select('user_id')
        .single();
      if (error) throw error;
      if (
        updatedEnrol?.user_id &&
        ['onboarded', 'in_progress', 'assessed', 'certified'].includes(data.stage)
      ) {
        await admin
          .from('profiles')
          .update({ onboarding_completed: true })
          .eq('id', updatedEnrol.user_id);
      }
      return NextResponse.json({ message: 'Pipeline stage updated successfully.', ok: true });
    }

    if (data.action === 'archive_cohort') {
      const { error } = await admin
        .from('cohorts')
        .update({ is_archived: data.isArchived })
        .eq('id', data.cohortId);
      if (error) throw error;
      return NextResponse.json({
        message: data.isArchived
          ? 'Cohort archived successfully.'
          : 'Cohort restored successfully.',
        ok: true,
      });
    }

    if (data.action === 'post_announcement') {
      const { data: announcement, error } = await admin
        .from('announcements')
        .insert({
          cohort_id: data.cohortId,
          author_id: user.id,
          title: data.title,
          body: data.body,
        })
        .select()
        .single();
      if (error) throw error;

      // Notify all enrolled learners in this cohort (deadline / announcement reminder)
      const { data: cohortLearners } = await admin
        .from('enrolments')
        .select('profiles(email, full_name)')
        .eq('cohort_id', data.cohortId);

      for (const row of cohortLearners || []) {
        const p = row.profiles as unknown as { email?: string; full_name?: string } | null;
        if (p?.email) {
          await sendTransactionalEmail({
            to: p.email,
            subject: `Cohort Update: ${data.title}`,
            template: 'deadline_reminder',
            html: `<p>Hi ${p.full_name || 'Learner'},</p><p><strong>${data.title}</strong></p><p>${data.body}</p>`,
            payload: { cohortId: data.cohortId, announcementId: announcement.id },
          });
        }
      }

      return NextResponse.json({ message: 'Cohort announcement published successfully.', announcement }, { status: 201 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Pipeline action error:', err);
    return NextResponse.json({ error: 'Pipeline update failed' }, { status: 500 });
  }
}
