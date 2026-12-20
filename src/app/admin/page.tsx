import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  AdminConsoleClient,
  type AdminCohortRow,
  type AdminEnrolmentRow,
  type AdminSubmissionRow,
  type TrackAnalyticsRow,
} from '@/components/AdminConsoleClient';
import type { Coupon, PipelineStage } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin');

  const admin = createAdminSupabaseClient();
  const { data: actor } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (!actor || !['instructor', 'admin'].includes(actor.role)) {
    redirect('/dashboard');
  }

  const [
    { data: rawEnrolments },
    { data: rawSubmissions },
    { data: rawCohorts },
    { data: rawTracks },
    { data: rawOrders },
    { data: rawCoupons },
  ] = await Promise.all([
    admin
      .from('enrolments')
      .select(
        `
        id, pipeline_stage, payment_cleared, progress_pct, enrolled_at, cohort_id,
        profiles ( full_name, email, onboarding_completed, last_active_at ),
        courses ( title, tracks ( name ) ),
        cohorts ( cohort_code )
      `
      )
      .order('enrolled_at', { ascending: false }),
    admin
      .from('submissions')
      .select(
        `
        id, version_number, file_name, repo_url, learner_notes, status, submitted_at,
        profiles ( full_name ),
        content_blocks ( title ),
        enrolments ( courses ( title ) ),
        submission_feedback ( id, action, comment, reviewed_at )
      `
      )
      .order('submitted_at', { ascending: false }),
    admin
      .from('cohorts')
      .select('id, cohort_code, name, start_date, seat_cap, seats_taken, is_archived, courses(title)')
      .order('start_date', { ascending: false }),
    admin.from('tracks').select('id, name').order('sort_order'),
    admin.from('orders').select('total_inr, status, courses(tracks(name))').eq('status', 'paid'),
    actor.role === 'admin'
      ? admin.from('coupons').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const enrolments: AdminEnrolmentRow[] = (rawEnrolments || []).map((e) => {
    const p = e.profiles as unknown as {
      full_name?: string;
      email?: string;
      onboarding_completed?: boolean;
      last_active_at?: string;
    } | null;
    const c = e.courses as unknown as {
      title?: string;
      tracks?: { name?: string };
    } | null;
    const ch = e.cohorts as unknown as { cohort_code?: string } | null;

    return {
      id: e.id,
      pipeline_stage: e.pipeline_stage as PipelineStage,
      payment_cleared: e.payment_cleared,
      progress_pct: e.progress_pct,
      enrolled_at: e.enrolled_at,
      learner_name: p?.full_name || 'Learner',
      learner_email: p?.email || '',
      onboarding_completed: p?.onboarding_completed || false,
      last_active_at: p?.last_active_at || e.enrolled_at,
      track_name: c?.tracks?.name || 'Track',
      course_title: c?.title || 'Course',
      cohort_id: e.cohort_id,
      cohort_code: ch?.cohort_code || null,
    };
  });

  const submissions: AdminSubmissionRow[] = (rawSubmissions || []).map((s) => {
    const p = s.profiles as unknown as { full_name?: string } | null;
    const b = s.content_blocks as unknown as { title?: string } | null;
    const e = s.enrolments as unknown as { courses?: { title?: string } | null } | null;
    const courseTitle = e?.courses?.title;
    const blockTitle = b?.title || 'Assignment';
    const fb = (s.submission_feedback || []) as Array<{
      id: string;
      action: string;
      comment: string;
      reviewed_at: string;
    }>;
    return {
      id: s.id,
      version_number: s.version_number,
      file_name: s.file_name,
      repo_url: s.repo_url,
      learner_notes: s.learner_notes,
      status: s.status,
      submitted_at: s.submitted_at,
      learner_name: p?.full_name || 'Learner',
      block_title: courseTitle || blockTitle,
      feedback: fb,
    };
  });

  const cohorts: AdminCohortRow[] = (rawCohorts || []).map((ch) => {
    const c = ch.courses as unknown as { title?: string } | null;
    return {
      id: ch.id,
      cohort_code: ch.cohort_code,
      name: ch.name,
      start_date: ch.start_date,
      seat_cap: ch.seat_cap,
      seats_taken: ch.seats_taken,
      is_archived: ch.is_archived,
      course_title: c?.title || '',
    };
  });

  let totalRevenueInr = 0;
  const revenueByTrack = new Map<string, number>();
  for (const ord of rawOrders || []) {
    totalRevenueInr += ord.total_inr || 0;
    const tName =
      (ord.courses as unknown as { tracks?: { name?: string } } | null)?.tracks?.name ||
      'Other';
    revenueByTrack.set(tName, (revenueByTrack.get(tName) || 0) + (ord.total_inr || 0));
  }

  const analytics: TrackAnalyticsRow[] = (rawTracks || []).map((t) => {
    const tEnrols = enrolments.filter((e) => e.track_name === t.name);
    const avgProgress =
      tEnrols.length === 0
        ? 0
        : Math.round(
            tEnrols.reduce((sum, e) => sum + e.progress_pct, 0) / tEnrols.length
          );
    return {
      trackName: t.name,
      enrolments: tEnrols.length,
      revenueInr: revenueByTrack.get(t.name) || 0,
      avgProgressPct: avgProgress,
      certifiedCount: tEnrols.filter((e) => e.pipeline_stage === 'certified').length,
    };
  });

  return (
    <AdminConsoleClient
      role={actor.role}
      enrolments={enrolments}
      submissions={submissions}
      cohorts={cohorts}
      analytics={analytics}
      totalRevenueInr={totalRevenueInr}
      coupons={(rawCoupons || []) as Coupon[]}
    />
  );
}
