import { NextResponse } from 'next/server';
import Papa from 'papaparse';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

function formatCsvTimestamp(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })} IST`;
}

/**
 * Exports grade sheets & per-learner pipeline reports as CSV (PRD Section 11).
 */
export async function GET(req: Request) {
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

    const { searchParams } = new URL(req.url);
    const cohortId = searchParams.get('cohortId');

    let query = admin
      .from('enrolments')
      .select(
        `
        id,
        mode,
        pipeline_stage,
        payment_cleared,
        progress_pct,
        enrolled_at,
        completed_at,
        profiles ( full_name, email, onboarding_completed, last_active_at ),
        courses ( title, tracks ( name ) ),
        cohorts ( cohort_code )
      `
      )
      .order('enrolled_at', { ascending: false });

    if (cohortId) {
      query = query.eq('cohort_id', cohortId);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    const csvData = (rows || []).map((r) => {
      const p = r.profiles as {
        full_name?: string;
        email?: string;
        onboarding_completed?: boolean;
        last_active_at?: string;
      } | null;
      const c = r.courses as {
        title?: string;
        tracks?: { name?: string };
      } | null;
      const ch = r.cohorts as { cohort_code?: string } | null;

      return {
        LearnerName: p?.full_name || '',
        Email: p?.email || '',
        Track: c?.tracks?.name || '',
        Course: c?.title || '',
        Cohort: ch?.cohort_code || 'Self-Paced',
        Mode: r.mode,
        PipelineStage: r.pipeline_stage,
        PaymentCleared: r.payment_cleared ? 'Yes' : 'No',
        OnboardingDone:
          p?.onboarding_completed ||
          ['onboarded', 'in_progress', 'assessed', 'certified'].includes(
            r.pipeline_stage
          )
            ? 'Yes'
            : 'No',
        ProgressPct: r.progress_pct,
        LastActiveAt: formatCsvTimestamp(p?.last_active_at),
        EnrolledAt: formatCsvTimestamp(r.enrolled_at),
        CompletedAt: formatCsvTimestamp(r.completed_at),
      };
    });

    const csvString = Papa.unparse(csvData);
    return new NextResponse(csvString, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="pt-learn-learner-report-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    console.error('Export CSV error:', err);
    return NextResponse.json({ error: 'Failed to export CSV' }, { status: 500 });
  }
}
