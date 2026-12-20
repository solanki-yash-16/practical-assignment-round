import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Award,
  Calendar,
  Download,
  FileText,
  Play,
  Receipt,
  Sparkles,
  Video,
  CheckCircle2,
  Clock,
  Tag,
} from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { ProgressRing } from '@/components/ProgressRing';
import { ReEnrolButton } from '@/components/ReEnrolButton';
import { formatInr } from '@/lib/pricing';

export const dynamic = 'force-dynamic';

export default async function LearnerDashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/dashboard');

  const admin = createAdminSupabaseClient();

  const [
    { data: profile },
    { data: enrolments },
    { data: submissions },
    { data: certificates },
    { data: invoices },
    { data: couponRows },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase
      .from('enrolments')
      .select(
        `
        id, course_id, cohort_id, mode, pipeline_stage, payment_cleared, progress_pct, last_block_id, enrolled_at, completed_at,
        courses ( id, title, slug, level, next_course_id, tracks ( name, accent_color ) ),
        cohorts ( id, cohort_code, name, start_date, end_date, schedule_summary, live_session_url, next_live_session_at )
      `
      )
      .eq('user_id', user.id)
      .order('enrolled_at', { ascending: false }),
    supabase
      .from('submissions')
      .select('id, enrolment_id, version_number, status, file_name, repo_url, submitted_at, content_blocks(title)')
      .eq('user_id', user.id)
      .order('submitted_at', { ascending: false }),
    supabase
      .from('certificates')
      .select('*')
      .eq('user_id', user.id)
      .order('issued_at', { ascending: false }),
    supabase
      .from('invoices')
      .select('*')
      .eq('user_id', user.id)
      .order('issued_at', { ascending: false }),
    admin
      .from('coupons')
      .select(
        'code, description, discount_type, discount_value, expires_at, max_uses, times_used, is_single_use'
      )
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
  ]);

  const now = new Date();
  const activeCoupons = (couponRows || []).filter(
    (c) =>
      (!c.expires_at || new Date(c.expires_at) > now) &&
      (c.max_uses === null || c.times_used < c.max_uses)
  );

  const cohortIds = (enrolments || [])
    .map((e) => e.cohort_id)
    .filter(Boolean) as string[];

  const { data: announcements } = cohortIds.length
    ? await supabase
        .from('announcements')
        .select('*')
        .in('cohort_id', cohortIds)
        .order('created_at', { ascending: false })
        .limit(5)
    : { data: [] };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8 sm:space-y-10">
      {/* Account & Profile Status Header */}
      <div className="rounded-3xl border border-stone-200 bg-white p-4 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
            <span className="h-2 w-2 rounded-full bg-orange-600" />
            {profile?.role?.toUpperCase() || 'LEARNER'} ACCOUNT · ACTIVE
          </div>
          <h1 className="mt-3 text-xl sm:text-3xl font-extrabold text-slate-900 break-words">
            Welcome back, {profile?.full_name || user.email}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 break-words">
            {user.email} · {(enrolments || []).length} enrolment(s) ·{' '}
            {(certificates || []).length} certificate(s) earned
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/#calculator"
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            Enrol in New Track
          </Link>
        </div>
      </div>

      {/* Active Courses & Progress */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">
          Active Courses &amp; Enrolment History
        </h2>

        {!enrolments || enrolments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="text-sm text-slate-600">
              You haven&apos;t enrolled in any track yet.
            </p>
            <Link
              href="/#calculator"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white"
            >
              Browse Tracks &amp; Pricing
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {enrolments.map((enrol) => {
              const course = enrol.courses as unknown as {
                id: string;
                title: string;
                level: string;
                next_course_id: string | null;
                tracks: { name: string; accent_color: string };
              };
              const cohort = enrol.cohorts as unknown as {
                cohort_code: string;
                name: string;
                schedule_summary: string;
                live_session_url: string | null;
                next_live_session_at: string | null;
              } | null;

              return (
                <div
                  key={enrol.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-5 min-w-0"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="rounded-full px-2.5 py-0.5 font-semibold text-white"
                          style={{
                            backgroundColor: course?.tracks?.accent_color || '#EA580C',
                          }}
                        >
                          {course?.tracks?.name}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-semibold text-slate-700 capitalize">
                          {enrol.pipeline_stage.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-lg font-bold text-slate-900">
                        {course?.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {cohort
                          ? `${cohort.name} (${cohort.cohort_code})`
                          : 'Self-Paced Track'}
                      </p>
                    </div>
                    <ProgressRing
                      percent={enrol.progress_pct}
                      accentColor={course?.tracks?.accent_color || '#EA580C'}
                    />
                  </div>

                  {cohort?.next_live_session_at && (
                    <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-slate-700">
                        <Calendar className="h-3.5 w-3.5 text-orange-600" />
                        Live: {cohort.schedule_summary}
                      </span>
                      {cohort.live_session_url && (
                        <a
                          href={cohort.live_session_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-orange-600 hover:underline"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Join Room
                        </a>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100">
                    <Link
                      href={`/learn/${enrol.id}`}
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-orange-700 transition-colors"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {enrol.last_block_id ? 'Resume Learning' : 'Start Course'}
                    </Link>

                    {course?.next_course_id && (
                      <ReEnrolButton
                        targetCourseId={course.next_course_id}
                        label="1-Click Re-Enrol Next Level"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Deadlines, Announcements & Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Assignment Status & Version State */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-orange-600" />
              Assignment Versions &amp; Status
            </h2>
          </div>
          {!submissions || submissions.length === 0 ? (
            <p className="text-sm text-slate-500">
              No assignments submitted yet. Open your course player to submit v1.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1 space-y-3">
              {submissions.map((sub) => {
                const blk = sub.content_blocks as unknown as { title?: string } | null;
                return (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-stone-200 p-3.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {blk?.title || 'Assignment'}{' '}
                        <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                          v{sub.version_number}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {sub.file_name || sub.repo_url} ·{' '}
                        {new Date(sub.submitted_at).toLocaleDateString('en-GB')}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                        sub.status === 'passed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : sub.status === 'revision_requested'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {sub.status.replace('_', ' ')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Cohort Announcements */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Clock className="h-5 w-5 text-orange-600" />
            Cohort Announcements &amp; Deadlines
          </h2>
          {!announcements || announcements.length === 0 ? (
            <p className="text-sm text-slate-500">
              No announcements posted for your cohorts yet.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1 space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="rounded-xl bg-stone-50 border border-stone-200 p-3.5">
                  <div className="text-sm font-bold text-slate-900">{a.title}</div>
                  <p className="text-xs text-slate-600 mt-1">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Certificates & Downloadable Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="h-5 w-5 text-orange-600" />
            Earned Certificates
          </h2>
          {!certificates || certificates.length === 0 ? (
            <p className="text-sm text-slate-500">
              Complete all required lessons, quizzes, and assignments to unlock your verifiable PDF certificate.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1 space-y-3">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {cert.course_title}
                    </div>
                    <div className="text-xs font-mono text-slate-600 mt-0.5">
                      ID: {cert.verification_id}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/verify/${cert.verification_id}?from=dashboard`}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-400"
                    >
                      Verify
                    </Link>
                    <a
                      href={`/api/certificates/${cert.verification_id}/pdf`}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="h-5 w-5 text-orange-600" />
            Invoices &amp; Receipts
          </h2>
          {!invoices || invoices.length === 0 ? (
            <p className="text-sm text-slate-500">No invoices available yet.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1 space-y-3">
              {invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-xl border border-stone-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="font-mono font-bold text-slate-900">
                      {inv.invoice_number}
                    </div>
                    <div className="text-xs text-slate-500">
                      {new Date(inv.issued_at).toLocaleDateString('en-GB')} ·{' '}
                      {formatInr(inv.total_inr)} (Tax-inclusive)
                    </div>
                  </div>
                  <a
                    href={`/api/invoices/${inv.id}/pdf`}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-orange-400 hover:text-orange-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Receipt PDF
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Active Coupons & Offers */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Tag className="h-5 w-5 text-orange-600" />
            Active Coupons &amp; Offers
          </h2>
          <Link
            href="/#calculator"
            className="text-xs font-semibold text-orange-600 hover:underline"
          >
            Open Price Calculator →
          </Link>
        </div>

        {activeCoupons.length === 0 ? (
          <p className="text-sm text-slate-500">
            No active promotional coupons at the moment.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeCoupons.map((c) => (
              <div
                key={c.code}
                className="rounded-xl border border-stone-200 bg-stone-50/60 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-extrabold text-slate-900">
                      {c.code}
                    </span>
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                      {c.discount_type === 'percent'
                        ? `${c.discount_value}% OFF`
                        : `${formatInr(c.discount_value)} OFF`}
                    </span>
                  </div>
                  {c.description && (
                    <p className="text-xs text-slate-600">{c.description}</p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    {c.is_single_use ? 'Single-use' : 'Campaign'}
                    {c.expires_at
                      ? ` · Valid until ${new Date(c.expires_at).toLocaleDateString('en-GB')}`
                      : ' · No expiry'}
                    {c.max_uses !== null
                      ? ` · ${Math.max(0, c.max_uses - c.times_used)} left`
                      : ''}
                  </p>
                </div>
                <Link
                  href={`/?coupon=${encodeURIComponent(c.code)}#calculator`}
                  className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors"
                >
                  Use Coupon →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
