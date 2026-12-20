import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const ReEnrolSchema = z.object({
  targetCourseId: uuidString,
  targetCohortId: uuidString.nullable().optional(),
});

/**
 * One-click re-enrol API (PRD Section 09):
 * Enrols an authenticated learner into the next cohort or next course level.
 */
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
    const parsed = ReEnrolSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid re-enrol request' }, { status: 400 });
    }

    const { targetCourseId, targetCohortId } = parsed.data;
    const admin = createAdminSupabaseClient();

    // Find next open cohort if not explicitly provided
    let cohortId = targetCohortId || null;
    if (!cohortId) {
      const { data: openCohort } = await admin
        .from('cohorts')
        .select('id')
        .eq('course_id', targetCourseId)
        .eq('is_archived', false)
        .order('start_date', { ascending: true })
        .limit(1)
        .maybeSingle();
      cohortId = openCohort?.id || null;
    }

    let existingQuery = admin
      .from('enrolments')
      .select('id')
      .eq('user_id', user.id)
      .eq('course_id', targetCourseId);
    existingQuery = cohortId
      ? existingQuery.eq('cohort_id', cohortId)
      : existingQuery.is('cohort_id', null);
    const { data: existing } = await existingQuery.maybeSingle();

    if (existing) {
      return NextResponse.json({
        message: 'Already enrolled in target cohort.',
        enrolmentId: existing.id,
        alreadyEnrolled: true,
      });
    }

    const { data: created, error } = await admin
      .from('enrolments')
      .insert({
        user_id: user.id,
        course_id: targetCourseId,
        cohort_id: cohortId,
        mode: cohortId ? 'cohort' : 'self_paced',
        pipeline_stage: 'enrolled',
        payment_cleared: true,
      })
      .select('id')
      .single();

    if (error) throw error;

    return NextResponse.json(
      {
        message: 'Re-enrolment completed successfully.',
        enrolmentId: created.id,
        alreadyEnrolled: false,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Re-enrol error:', err);
    return NextResponse.json({ error: 'Failed to re-enrol' }, { status: 500 });
  }
}
