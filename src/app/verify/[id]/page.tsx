import Link from 'next/link';
import { Award, CheckCircle2, Download, ShieldAlert, ArrowLeft } from 'lucide-react';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function VerifyCertificateDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;
  const backHref = from === 'dashboard' ? '/dashboard' : '/verify';
  const backLabel = from === 'dashboard' ? 'Back to Dashboard' : 'Verify another ID';
  const decodedId = decodeURIComponent(id).trim().toUpperCase();

  const admin = createAdminSupabaseClient();
  const { data: cert } = await admin
    .from('certificates')
    .select('*, cohorts(cohort_code)')
    .eq('verification_id', decodedId)
    .maybeSingle();

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-orange-600 mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        {backLabel}
      </Link>

      {cert ? (
        <div className="rounded-3xl border-2 border-emerald-500/30 bg-white p-5 sm:p-10 shadow-md">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-7 w-7 shrink-0" />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider">
                Verified Authentic Credential
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900">
                {cert.recipient_name}
              </h1>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-stone-50 border border-stone-200 p-5 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Track</span>
              <span className="font-bold text-slate-900">{cert.track_name}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Program</span>
              <span className="font-bold text-slate-900">{cert.course_title}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Verification ID</span>
              <span className="font-mono font-bold text-orange-600">
                {cert.verification_id}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Issued On</span>
              <span className="font-bold text-slate-900">
                {new Date(cert.issued_at).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Award className="h-4 w-4 text-orange-600" />
              Passed all required lessons, quizzes, and reviewed assignments.
            </span>
            <a
              href={`/api/certificates/${cert.verification_id}/pdf`}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </a>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-rose-200 bg-white p-8 sm:p-10 text-center shadow-sm">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
            Certificate Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            No authentic PT Learn certificate matched{' '}
            <code className="font-mono font-bold text-slate-800">{decodedId}</code>.
          </p>
        </div>
      )}
    </div>
  );
}
