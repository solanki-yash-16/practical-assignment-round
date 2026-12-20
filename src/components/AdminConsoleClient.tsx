'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  Check,
  CheckCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Megaphone,
  Pencil,
  Send,
  Tag,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { formatInr } from '@/lib/pricing';
import { formatDateDDMMYYYY } from '@/lib/date';
import { toast as sonnerToast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DataTable } from '@/components/DataTable';
import { PaginationBar, SearchFilterBar } from '@/components/SearchFilterBar';
import type { Coupon, PipelineStage } from '@/types/database';

const PIPELINE_STAGES: PipelineStage[] = [
  'enquiry',
  'enrolled',
  'onboarded',
  'in_progress',
  'assessed',
  'certified',
];

export interface AdminEnrolmentRow {
  id: string;
  pipeline_stage: PipelineStage;
  payment_cleared: boolean;
  progress_pct: number;
  enrolled_at: string;
  learner_name: string;
  learner_email: string;
  onboarding_completed: boolean;
  last_active_at: string;
  track_name: string;
  course_title: string;
  cohort_id: string | null;
  cohort_code: string | null;
}

export interface AdminSubmissionRow {
  id: string;
  version_number: number;
  file_name: string | null;
  repo_url: string | null;
  learner_notes: string | null;
  status: string;
  submitted_at: string;
  learner_name: string;
  block_title: string;
  feedback: Array<{
    id: string;
    action: string;
    comment: string;
    reviewed_at: string;
  }>;
}

export interface AdminCohortRow {
  id: string;
  cohort_code: string;
  name: string;
  start_date: string;
  seat_cap: number;
  seats_taken: number;
  is_archived: boolean;
  course_title: string;
}

export interface TrackAnalyticsRow {
  trackName: string;
  enrolments: number;
  revenueInr: number;
  avgProgressPct: number;
  certifiedCount: number;
}

interface AdminConsoleClientProps {
  role: string;
  enrolments: AdminEnrolmentRow[];
  submissions: AdminSubmissionRow[];
  cohorts: AdminCohortRow[];
  analytics: TrackAnalyticsRow[];
  totalRevenueInr: number;
  coupons: Coupon[];
}

export function AdminConsoleClient({
  role,
  enrolments: initialEnrolments,
  submissions: initialSubmissions,
  cohorts: initialCohorts,
  analytics,
  totalRevenueInr,
  coupons: initialCoupons,
}: AdminConsoleClientProps) {
  const [tab, setTab] = useState<'pipeline' | 'grading' | 'bulk' | 'analytics' | 'coupons'>('pipeline');
  const toastPopup = sonnerToast;
  const [enrolments, setEnrolments] = useState(initialEnrolments);
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [cohorts, setCohorts] = useState(initialCohorts);
  const [coupons, setCoupons] = useState(initialCoupons);

  // Grading Queue filters & pagination
  const [gradeSearch, setGradeSearch] = useState('');
  const [gradeStatusFilter, setGradeStatusFilter] = useState<string>('all');
  const [gradePage, setGradePage] = useState(1);
  const [gradePageSize, setGradePageSize] = useState(5);

  // Grading modal/inline state
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | null>(null);
  const [editingFeedbackText, setEditingFeedbackText] = useState('');
  const [pendingDeleteFeedback, setPendingDeleteFeedback] = useState<{
    submissionId: string;
    feedbackId: string;
    comment: string;
  } | null>(null);
  const [deletingFeedback, setDeletingFeedback] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Bulk CSV & Announcements
  const [bulkCohortId, setBulkCohortId] = useState(cohorts[0]?.id || '');
  const [csvText, setCsvText] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResults, setBulkResults] = useState<
    Array<{ email: string; status: string; reason?: string; tempPassword?: string }>
  >([]);

  const [annCohortId, setAnnCohortId] = useState(cohorts[0]?.id || '');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annLoading, setAnnLoading] = useState(false);
  const [batchLoading, setBatchLoading] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [reviewLoading, setReviewLoading] = useState<{
    submissionId: string;
    action: 'revision_requested' | 'passed' | 'failed';
  } | null>(null);

  // Admin-only Coupon creation state
  const [cCode, setCCode] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<'percent' | 'fixed'>('percent');
  const [cValue, setCValue] = useState(15);
  const [cSingleUse, setCSingleUse] = useState(false);
  const [cMaxUses, setCMaxUses] = useState(100);
  const [cExpiry, setCExpiry] = useState('');
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [pendingDeleteCoupon, setPendingDeleteCoupon] = useState<{
    id: string;
    code: string;
  } | null>(null);
  const [deletingCoupon, setDeletingCoupon] = useState(false);
  const [archivingCohortId, setArchivingCohortId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      const q = gradeSearch.trim().toLowerCase();
      const matchesQ =
        !q ||
        s.learner_name.toLowerCase().includes(q) ||
        s.block_title.toLowerCase().includes(q);
      const matchesStatus =
        gradeStatusFilter === 'all' || s.status === gradeStatusFilter;
      return matchesQ && matchesStatus;
    });
  }, [submissions, gradeSearch, gradeStatusFilter]);

  const gradeTotalPages = Math.max(1, Math.ceil(filteredSubmissions.length / gradePageSize));
  const safeGradePage = Math.min(gradePage, gradeTotalPages);
  const pagedSubmissions = useMemo(
    () =>
      filteredSubmissions.slice(
        (safeGradePage - 1) * gradePageSize,
        safeGradePage * gradePageSize
      ),
    [filteredSubmissions, safeGradePage, gradePageSize]
  );

  function isAtRisk(row: AdminEnrolmentRow) {
    const daysInactive =
      (nowMs - new Date(row.last_active_at).getTime()) / (1000 * 60 * 60 * 24);
    return daysInactive > 7 && row.progress_pct < 30 && row.pipeline_stage !== 'certified';
  }

  async function handleAdvanceStage(enrolmentId: string, stage: PipelineStage) {
    const res = await fetch('/api/admin/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'advance_stage', enrolmentId, stage }),
    });
    if (res.ok) {
      setEnrolments((prev) =>
        prev.map((e) => (e.id === enrolmentId ? { ...e, pipeline_stage: stage } : e))
      );
      setToast(`Pipeline updated to "${stage.replace('_', ' ')}".`);
      toastPopup.success(`Pipeline updated to "${stage.replace('_', ' ')}".`);
    }
  }

  async function handleReviewSubmission(
    submissionId: string,
    action: 'revision_requested' | 'passed' | 'failed'
  ) {
    if (reviewLoading?.submissionId === submissionId) return;
    setReviewLoading({ submissionId, action });
    try {
      const comment =
        reviewComment[submissionId]?.trim() ||
        (action === 'passed' ? 'Great work! Capstone approved.' : 'Please revise and resubmit.');
      const res = await fetch(`/api/submissions/${submissionId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, comment }),
      });
      if (res.ok) {
        const data = await res.json();
        const createdFb = data.feedback || {
          id: `${nowMs}`,
          action,
          comment,
          reviewed_at: new Date(nowMs).toISOString(),
        };
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === submissionId
              ? {
                  ...s,
                  status: action,
                  feedback: [...(s.feedback || []), createdFb],
                }
              : s
          )
        );
        setReviewComment((p) => ({ ...p, [submissionId]: '' }));
        setToast(`Submission marked as ${action.replace('_', ' ')}.`);
        toastPopup.success(`Submission marked as ${action.replace('_', ' ')}.`);
      } else {
        const err = await res.json().catch(() => ({}));
        toastPopup.error(err.error || 'Failed to submit review');
      }
    } finally {
      setReviewLoading(null);
    }
  }

  async function handleSaveEditFeedback(submissionId: string, feedbackId: string) {
    const trimmed = editingFeedbackText.trim();
    if (trimmed.length < 2) return;
    const res = await fetch(`/api/submissions/feedback/${feedbackId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: trimmed }),
    });
    if (res.ok) {
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === submissionId
            ? {
                ...s,
                feedback: s.feedback.map((fb) =>
                  fb.id === feedbackId ? { ...fb, comment: trimmed } : fb
                ),
              }
            : s
        )
      );
      setEditingFeedbackId(null);
      setEditingFeedbackText('');
      toastPopup.success('Review updated.');
    } else {
      toastPopup.error('Failed to update review.');
    }
  }

  async function handleConfirmDeleteFeedback() {
    if (!pendingDeleteFeedback) return;
    setDeletingFeedback(true);
    try {
      const res = await fetch(
        `/api/submissions/feedback/${pendingDeleteFeedback.feedbackId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === pendingDeleteFeedback.submissionId
              ? {
                  ...s,
                  feedback: s.feedback.filter(
                    (fb) => fb.id !== pendingDeleteFeedback.feedbackId
                  ),
                }
              : s
          )
        );
        setPendingDeleteFeedback(null);
        toastPopup.success('Review deleted.');
      } else {
        toastPopup.error('Failed to delete review.');
      }
    } finally {
      setDeletingFeedback(false);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    setBulkLoading(true);
    setToast(null);
    try {
      const fd = new FormData();
      fd.append('cohortId', bulkCohortId);
      if (csvFile) fd.append('file', csvFile);
      else fd.append('csvText', csvText);

      const res = await fetch('/api/admin/bulk-import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Bulk import failed.';
        setToast(msg);
        toastPopup.error(msg);
        return;
      }
      setBulkResults(data.results || []);
      setToast(`CSV processed: ${data.enrolledCount} new learner(s) enrolled.`);
      toastPopup.success(`CSV processed: ${data.enrolledCount} new learner(s) enrolled.`);
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleBatchCertificates() {
    if (!bulkCohortId) return;
    setBatchLoading(true);
    try {
      const res = await fetch('/api/admin/bulk-certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cohortId: bulkCohortId }),
      });
      if (!res.ok) {
        const err = await res.json();
        setToast(err.error || 'No eligible learners yet.');
        toastPopup.error(err.error || 'No eligible learners yet.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Cohort_Certificates_Output.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toastPopup.success('Batch certificates ZIP downloaded.');
    } finally {
      setBatchLoading(false);
    }
  }

  async function handleToggleArchive(cohortId: string, currentArchived: boolean) {
    if (archivingCohortId === cohortId) return;
    setArchivingCohortId(cohortId);
    try {
      const res = await fetch('/api/admin/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'archive_cohort',
          cohortId,
          isArchived: !currentArchived,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCohorts((prev) =>
          prev.map((c) =>
            c.id === cohortId ? { ...c, is_archived: !currentArchived } : c
          )
        );
        toastPopup.success(
          data.message ||
            (!currentArchived
              ? 'Cohort archived successfully.'
              : 'Cohort restored successfully.')
        );
      } else {
        toastPopup.error(data.error || 'Failed to update cohort archive status.');
      }
    } finally {
      setArchivingCohortId(null);
    }
  }

  async function handlePostAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setAnnLoading(true);
    try {
      const res = await fetch('/api/admin/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'post_announcement',
          cohortId: annCohortId,
          title: annTitle,
          body: annBody,
        }),
      });
      if (res.ok) {
        setAnnTitle('');
        setAnnBody('');
        setToast('Cohort announcement published.');
        toastPopup.success('Cohort announcement published.');
      } else {
        toastPopup.error('Failed to publish announcement.');
      }
    } finally {
      setAnnLoading(false);
    }
  }

  function resetCouponForm() {
    setEditingCouponId(null);
    setCCode('');
    setCDesc('');
    setCType('percent');
    setCValue(15);
    setCSingleUse(false);
    setCMaxUses(100);
    setCExpiry('');
  }

  async function handleSubmitCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponLoading(true);
    try {
      if (editingCouponId) {
        const res = await fetch('/api/admin/coupons', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingCouponId,
            description: cDesc,
            discountType: cType,
            discountValue: Number(cValue),
            isSingleUse: cSingleUse,
            maxUses: cSingleUse ? 1 : Number(cMaxUses),
            expiresAt: cExpiry || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toastPopup.error(data.error || 'Could not update coupon.');
          return;
        }
        setCoupons((prev) =>
          prev.map((c) => (c.id === editingCouponId ? data.coupon : c))
        );
        toastPopup.success(`Coupon ${data.coupon.code} updated!`);
        resetCouponForm();
      } else {
        const res = await fetch('/api/admin/coupons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: cCode,
            description: cDesc,
            discountType: cType,
            discountValue: Number(cValue),
            isSingleUse: cSingleUse,
            maxUses: Number(cMaxUses),
            expiresAt: cExpiry || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toastPopup.error(data.error || 'Could not create coupon.');
          return;
        }
        setCoupons((prev) => [data.coupon, ...prev]);
        toastPopup.success(`Coupon ${data.coupon.code} created!`);
        resetCouponForm();
      }
    } finally {
      setCouponLoading(false);
    }
  }

  async function handleToggleCoupon(id: string, isActive: boolean) {
    const res = await fetch('/api/admin/coupons', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, isActive: !isActive }),
    });
    if (res.ok) {
      setCoupons((prev) =>
        prev.map((c) => (c.id === id ? { ...c, is_active: !isActive } : c))
      );
      toastPopup.success(!isActive ? 'Coupon activated.' : 'Coupon deactivated.');
    }
  }

  function startEditingCoupon(c: (typeof coupons)[number]) {
    setEditingCouponId(c.id);
    setCCode(c.code);
    setCDesc(c.description || '');
    setCType(c.discount_type);
    setCValue(c.discount_value);
    setCSingleUse(Boolean(c.is_single_use));
    setCMaxUses(c.max_uses);
    setCExpiry(
      c.expires_at ? new Date(c.expires_at).toISOString().slice(0, 10) : ''
    );
  }

  async function handleConfirmDeleteCoupon() {
    if (!pendingDeleteCoupon) return;
    setDeletingCoupon(true);
    try {
      const res = await fetch(
        `/api/admin/coupons?id=${encodeURIComponent(pendingDeleteCoupon.id)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setCoupons((prev) => prev.filter((c) => c.id !== pendingDeleteCoupon.id));
        toastPopup.success(`Coupon ${pendingDeleteCoupon.code} deleted.`);
        setPendingDeleteCoupon(null);
      } else {
        toastPopup.error('Failed to delete coupon.');
      }
    } finally {
      setDeletingCoupon(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex rounded-full bg-slate-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange-400">
            {role} Operations Console
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
            Cohorts, Grading &amp; Revenue
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/admin/export"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-orange-400"
          >
            <Download className="h-4 w-4" />
            Export Learner CSV
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-5 min-w-0">
          <span className="block text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
            Total Enrolments
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {enrolments.length}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-5 min-w-0">
          <span className="block text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
            Total Revenue
          </span>
          <div className="mt-1 text-lg sm:text-2xl font-extrabold text-orange-600 tabular-nums break-words">
            {formatInr(totalRevenueInr)}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-5 min-w-0">
          <span className="block text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
            Pending Reviews
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {submissions.filter((s) => s.status === 'submitted').length}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-5 min-w-0">
          <span className="block text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
            Certified Learners
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-600 tabular-nums">
            {enrolments.filter((e) => e.pipeline_stage === 'certified').length}
          </div>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          {toast}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            { id: 'pipeline', label: 'Learner Pipeline', icon: Users },
            { id: 'grading', label: 'Grading Queue', icon: CheckCircle2 },
            { id: 'bulk', label: 'CSV Import & Batch Certs', icon: FileSpreadsheet },
            { id: 'analytics', label: 'Analytics & Archive', icon: TrendingUp },
            ...(role === 'admin'
              ? [{ id: 'coupons', label: 'Coupons', icon: Tag } as const]
              : []),
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-stone-200 text-slate-700 hover:border-stone-300'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: LEARNER PIPELINE */}
      {tab === 'pipeline' && (
        <DataTable
          rows={enrolments}
          getRowKey={(row) => row.id}
          emptyMessage="No learners found matching your search or filter criteria."
          searchPlaceholder="Search learner name, email, or track..."
          getSearchText={(row) =>
            `${row.learner_name} ${row.learner_email} ${row.track_name} ${row.cohort_code || ''}`
          }
          filters={[
            {
              id: 'stage',
              allLabel: 'All Stages',
              options: PIPELINE_STAGES.map((st) => ({
                value: st,
                label: st.replace('_', ' '),
              })),
              match: (row, val) => row.pipeline_stage === val,
            },
            {
              id: 'cohort',
              allLabel: 'All Cohorts',
              options: cohorts.map((ch) => ({
                value: ch.id,
                label: ch.cohort_code,
              })),
              match: (row, val) => row.cohort_id === val,
            },
          ]}
          paginated
          defaultPageSize={5}
          columns={[
            {
              key: 'learner',
              header: 'Learner',
              sortValue: (row) => row.learner_name,
              render: (row) => (
                <>
                  <div className="font-bold text-slate-900">{row.learner_name}</div>
                  <div className="text-xs text-slate-500">{row.learner_email}</div>
                </>
              ),
            },
            {
              key: 'track',
              header: 'Track / Cohort',
              sortValue: (row) => row.track_name,
              render: (row) => (
                <>
                  <div className="font-semibold text-slate-800">{row.track_name}</div>
                  <div className="text-xs font-mono text-slate-500">
                    {row.cohort_code || 'SELF-PACED'}
                  </div>
                </>
              ),
            },
            {
              key: 'readiness',
              header: 'Readiness',
              render: (row) => (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      row.payment_cleared
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {row.payment_cleared ? 'Paid' : 'Unpaid'}
                  </span>
                  {isAtRisk(row) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                      <AlertTriangle className="h-3 w-3" />
                      At Risk
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'progress',
              header: 'Progress',
              sortValue: (row) => row.progress_pct,
              cellClassName: 'px-4 py-3.5 font-mono font-bold text-slate-700',
              render: (row) => `${row.progress_pct}%`,
            },
            {
              key: 'stage',
              header: 'Pipeline Stage',
              sortValue: (row) => row.pipeline_stage,
              render: (row) => (
                <select
                  value={row.pipeline_stage}
                  onChange={(e) =>
                    handleAdvanceStage(row.id, e.target.value as PipelineStage)
                  }
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold capitalize"
                >
                  {PIPELINE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              ),
            },
          ]}
        />
      )}

      {/* TAB 2: GRADING QUEUE */}
      {tab === 'grading' && (
        <div className="space-y-4">
          <SearchFilterBar
            searchValue={gradeSearch}
            onSearchChange={(val) => {
              setGradeSearch(val);
              setGradePage(1);
            }}
            placeholder="Search learner or assignment..."
            filters={[
              {
                id: 'status',
                value: gradeStatusFilter,
                onChange: (val) => {
                  setGradeStatusFilter(val);
                  setGradePage(1);
                },
                options: [
                  { value: 'all', label: 'All Status' },
                  { value: 'submitted', label: 'Submitted' },
                  { value: 'revision_requested', label: 'Revision Requested' },
                  { value: 'passed', label: 'Passed' },
                  { value: 'failed', label: 'Failed' },
                ],
              },
            ]}
          />

          {pagedSubmissions.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-slate-500">
              No matching assignment submissions.
            </div>
          ) : (
            <div className="max-h-[460px] overflow-y-auto rounded-2xl border border-stone-200/80 bg-stone-50/40 p-3 space-y-2.5">
              {pagedSubmissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="font-mono text-xs font-bold text-orange-600">
                      v{sub.version_number}
                    </span>
                    <strong className="text-slate-900">{sub.learner_name}</strong>
                    <span className="text-slate-500 truncate">· {sub.block_title}</span>
                    {sub.repo_url && (
                      <a
                        href={sub.repo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-orange-600 underline ml-1"
                      >
                        Repo
                      </a>
                    )}
                    {sub.file_name && (
                      <a
                        href={`/api/submissions/${sub.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-orange-600 underline ml-1"
                      >
                        {sub.file_name}
                      </a>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize shrink-0 border ${
                      sub.status === 'passed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : sub.status === 'revision_requested'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : sub.status === 'failed'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}
                  >
                    {sub.status.replace('_', ' ')}
                  </span>
                </div>
                {sub.learner_notes && (
                  <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Learner Note:</span>{' '}
                    {sub.learner_notes}
                  </div>
                )}
                {sub.feedback && sub.feedback.length > 0 && (
                  <div className="space-y-1.5">
                    {sub.feedback.map((fb) => (
                      <div
                        key={fb.id}
                        className={`rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                          fb.action === 'passed'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : fb.action === 'failed'
                            ? 'bg-rose-50 border-rose-200 text-rose-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        {editingFeedbackId === fb.id ? (
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <input
                              type="text"
                              value={editingFeedbackText}
                              onChange={(e) => setEditingFeedbackText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveEditFeedback(sub.id, fb.id);
                                if (e.key === 'Escape') setEditingFeedbackId(null);
                              }}
                              className="flex-1 min-w-0 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEditFeedback(sub.id, fb.id)}
                              aria-label="Save review"
                              className="text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFeedbackId(null)}
                              aria-label="Cancel edit"
                              className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <strong>
                                Review ({fb.action.replace('_', ' ')}):
                              </strong>{' '}
                              {fb.comment}
                              <span className="ml-2 text-[10px] opacity-75">
                                ·{' '}
                                {formatDateDDMMYYYY(fb.reviewed_at)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFeedbackId(fb.id);
                                  setEditingFeedbackText(fb.comment);
                                }}
                                aria-label="Edit review"
                                className="text-amber-800/70 hover:text-amber-950 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDeleteFeedback({
                                    submissionId: sub.id,
                                    feedbackId: fb.id,
                                    comment: fb.comment,
                                  })
                                }
                                aria-label="Delete review"
                                className="text-rose-600/80 hover:text-rose-800 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={reviewComment[sub.id] || ''}
                    onChange={(e) =>
                      setReviewComment((p) => ({ ...p, [sub.id]: e.target.value }))
                    }
                    placeholder="Add feedback for this version..."
                    className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={reviewLoading?.submissionId === sub.id}
                    onClick={() => handleReviewSubmission(sub.id, 'revision_requested')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {reviewLoading?.submissionId === sub.id &&
                      reviewLoading.action === 'revision_requested' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                    {reviewLoading?.submissionId === sub.id &&
                    reviewLoading.action === 'revision_requested'
                      ? 'Requesting...'
                      : 'Request Revision'}
                  </button>
                  <button
                    type="button"
                    disabled={reviewLoading?.submissionId === sub.id}
                    onClick={() => handleReviewSubmission(sub.id, 'passed')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {reviewLoading?.submissionId === sub.id &&
                      reviewLoading.action === 'passed' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                    {reviewLoading?.submissionId === sub.id &&
                    reviewLoading.action === 'passed'
                      ? 'Approving...'
                      : 'Approve & Pass'}
                  </button>
                </div>
              </div>
            ))}
            </div>
          )}
          <PaginationBar
            page={safeGradePage}
            totalItems={filteredSubmissions.length}
            pageSize={gradePageSize}
            onPageChange={setGradePage}
            onPageSizeChange={(size) => {
              setGradePageSize(size);
              setGradePage(1);
            }}
          />
        </div>
      )}

      {/* TAB 3: BULK CSV IMPORT, BATCH CERTIFICATES & ANNOUNCEMENTS */}
      {tab === 'bulk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-8">
          <form
            onSubmit={handleBulkImport}
            className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 shadow-sm space-y-4 min-w-0"
          >
            <h2 className="text-lg font-bold text-slate-900">
              CSV Bulk Cohort Import &amp; Batch Certificates
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Target Cohort
              </label>
              <select
                value={bulkCohortId}
                onChange={(e) => setBulkCohortId(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              >
                {cohorts.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.cohort_code} · {ch.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Upload CSV File (<code>email,full_name</code>)
              </label>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Or Paste CSV Rows
              </label>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'email,full_name\nlearner1@example.com,Aarav Patel\nlearner2@example.com,Diya Sharma'}
                className="w-full rounded-xl border border-stone-300 p-3 font-mono text-xs placeholder:text-slate-400"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={bulkLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
              >
                {bulkLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {bulkLoading ? 'Importing...' : 'Run Server CSV Import'}
              </button>
              <button
                type="button"
                disabled={batchLoading}
                onClick={handleBatchCertificates}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {batchLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-orange-400" />
                ) : (
                  <Award className="h-4 w-4 text-orange-400" />
                )}
                {batchLoading ? 'Generating ZIP...' : 'Batch Certificates ZIP'}
              </button>
            </div>
            {bulkResults.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900">Import Results</div>
                {bulkResults.map((r, i) => (
                  <div key={`${r.email}-${i}`} className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                    <span className="font-mono">
                      {r.email} · <strong className="capitalize">{r.status.replace('_', ' ')}</strong>
                      {r.reason ? ` (${r.reason})` : ''}
                    </span>
                    {r.tempPassword && (
                      <span className="rounded bg-white border border-stone-200 px-2 py-0.5 font-mono text-[11px] text-slate-900">
                        Password: <strong>{r.tempPassword}</strong>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </form>

          <form
            onSubmit={handlePostAnnouncement}
            className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 shadow-sm space-y-4 min-w-0"
          >
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-orange-600" />
              Post Cohort Announcement
            </h2>
            <select
              value={annCohortId}
              onChange={(e) => setAnnCohortId(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            >
              {cohorts.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.cohort_code} · {ch.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
            <textarea
              rows={4}
              required
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Live session link, deadline reminder, or feedback..."
              className="w-full rounded-xl border border-stone-300 p-3 text-sm"
            />
            <button
              type="submit"
              disabled={annLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {annLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {annLoading ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: ANALYTICS & COHORT ARCHIVE */}
      {tab === 'analytics' && (
        <div className="space-y-8">
          <DataTable
            rows={analytics}
            getRowKey={(a) => a.trackName}
            emptyMessage="No track analytics data found yet."
            columns={[
              {
                key: 'track',
                header: 'Track',
                sortValue: (a) => a.trackName,
                cellClassName: 'px-4 py-3 font-bold text-slate-900',
                render: (a) => a.trackName,
              },
              {
                key: 'enrolments',
                header: 'Enrolments',
                sortValue: (a) => a.enrolments,
                cellClassName: 'px-4 py-3',
                render: (a) => a.enrolments,
              },
              {
                key: 'revenue',
                header: 'Revenue',
                sortValue: (a) => a.revenueInr,
                cellClassName: 'px-4 py-3 font-bold text-orange-600',
                render: (a) => formatInr(a.revenueInr),
              },
              {
                key: 'progress',
                header: 'Avg Progress',
                sortValue: (a) => a.avgProgressPct,
                cellClassName: 'px-4 py-3 font-mono',
                render: (a) => `${a.avgProgressPct}%`,
              },
              {
                key: 'certified',
                header: 'Certified',
                sortValue: (a) => a.certifiedCount,
                cellClassName: 'px-4 py-3 font-mono',
                render: (a) => a.certifiedCount,
              },
            ]}
          />

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Archive className="h-5 w-5 text-orange-600" />
              Cohort Archive Management
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cohorts.length === 0 ? (
                <p className="text-sm text-slate-500 col-span-2">
                  No cohorts found.
                </p>
              ) : (
                cohorts.map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {ch.cohort_code}{' '}
                      {ch.is_archived && (
                        <span className="ml-1 rounded bg-stone-200 px-1.5 py-0.5 text-[10px]">
                          ARCHIVED
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {ch.name} · {ch.seats_taken}/{ch.seat_cap} seats
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={archivingCohortId === ch.id}
                    onClick={() => handleToggleArchive(ch.id, ch.is_archived)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold hover:border-orange-400 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {archivingCohortId === ch.id && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {archivingCohortId === ch.id
                      ? ch.is_archived
                        ? 'Restoring...'
                        : 'Archiving...'
                      : ch.is_archived
                      ? 'Restore'
                      : 'Archive'}
                  </button>
                </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ADMIN-ONLY COUPONS */}
      {tab === 'coupons' && role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSubmitCoupon}
            className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Tag className="h-5 w-5 text-orange-600" />
                {editingCouponId ? `Edit Coupon: ${cCode}` : 'Create Coupon Code'}
              </h2>
              {editingCouponId && (
                <button
                  type="button"
                  onClick={resetCouponForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Coupon Code
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingCouponId)}
                value={cCode}
                onChange={(e) => setCCode(e.target.value.toUpperCase())}
                placeholder="SUMMER20"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-mono uppercase disabled:bg-stone-100 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Description
              </label>
              <input
                type="text"
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                placeholder="Campaign 20% discount"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Discount Type
                </label>
                <select
                  value={cType}
                  onChange={(e) => setCType(e.target.value as 'percent' | 'fixed')}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="fixed">Fixed (INR)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Value
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={cValue}
                  onChange={(e) => setCValue(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Usage Cap
                </label>
                <input
                  type="number"
                  min={1}
                  disabled={cSingleUse}
                  value={cSingleUse ? 1 : cMaxUses}
                  onChange={(e) => setCMaxUses(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={cExpiry}
                  onChange={(e) => setCExpiry(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cSingleUse}
                onChange={(e) => setCSingleUse(e.target.checked)}
                className="accent-orange-600"
              />
              Single-use coupon (1 redemption max)
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={couponLoading}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
              >
                {couponLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {couponLoading
                  ? editingCouponId
                    ? 'Saving...'
                    : 'Creating...'
                  : editingCouponId
                  ? 'Save Changes'
                  : 'Create Coupon'}
              </button>
              {editingCouponId && (
                <button
                  type="button"
                  onClick={resetCouponForm}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            {bulkResults.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900">Import Results</div>
                {bulkResults.map((r, i) => (
                  <div key={`${r.email}-${i}`} className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                    <span className="font-mono">
                      {r.email} · <strong className="capitalize">{r.status.replace('_', ' ')}</strong>
                      {r.reason ? ` (${r.reason})` : ''}
                    </span>
                    {r.tempPassword && (
                      <span className="rounded bg-white border border-stone-200 px-2 py-0.5 font-mono text-[11px] text-slate-900">
                        Password: <strong>{r.tempPassword}</strong>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="text-lg font-bold text-slate-900">
              Active &amp; Past Coupons ({coupons.length})
            </h2>
            <div className="space-y-2.5">
              {coupons.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No coupons found. Create one using the form on the left.
                </p>
              ) : (
                coupons.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs transition-colors ${
                      editingCouponId === c.id
                        ? 'border-orange-400 bg-orange-50/40'
                        : 'border-stone-200'
                    }`}
                  >
                    <div>
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {c.code}
                      </span>
                      <span className="ml-2 rounded-full bg-orange-50 px-2 py-0.5 font-semibold text-orange-700">
                        {c.discount_type === 'percent'
                          ? `${c.discount_value}% off`
                          : `${formatInr(c.discount_value)} off`}
                      </span>
                      <div className="text-slate-500 mt-1">
                        {c.description || 'No description'} · Used {c.times_used}/{c.max_uses}
                        {c.expires_at
                          ? ` · Expires ${formatDateDDMMYYYY(c.expires_at)}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.max_uses !== null && c.times_used >= c.max_uses && (
                        <span
                          title="Fully used (redemption limit reached)"
                          aria-label="Fully used"
                          className="inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-800 shrink-0"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                        </span>
                      )}
                      {c.expires_at && new Date(c.expires_at).getTime() <= nowMs && (
                        <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-700 whitespace-nowrap">
                          Expired
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleCoupon(c.id, c.is_active)}
                        className={`rounded-lg px-3 py-1.5 font-bold border cursor-pointer ${
                          c.is_active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-stone-300 bg-stone-100 text-slate-600'
                        }`}
                      >
                        {c.is_active ? 'Active' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditingCoupon(c)}
                        aria-label={`Edit coupon ${c.code}`}
                        className="rounded-lg border border-stone-200 p-1.5 text-slate-500 hover:text-slate-900 hover:border-stone-300 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDeleteCoupon({ id: c.id, code: c.code })
                        }
                        aria-label={`Delete coupon ${c.code}`}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteFeedback !== null}
        title="Delete review feedback?"
        description={
          pendingDeleteFeedback
            ? `Remove review "${pendingDeleteFeedback.comment}"? This action cannot be undone.`
            : 'This action cannot be undone.'
        }
        confirmLabel="Delete Review"
        variant="danger"
        loading={deletingFeedback}
        onConfirm={handleConfirmDeleteFeedback}
        onCancel={() => setPendingDeleteFeedback(null)}
      />
      <ConfirmDialog
        open={pendingDeleteCoupon !== null}
        title="Delete coupon?"
        description={
          pendingDeleteCoupon
            ? `Delete coupon "${pendingDeleteCoupon.code}"? This action cannot be undone.`
            : 'This action cannot be undone.'
        }
        confirmLabel="Delete Coupon"
        variant="danger"
        loading={deletingCoupon}
        onConfirm={handleConfirmDeleteCoupon}
        onCancel={() => setPendingDeleteCoupon(null)}
      />
    </div>
  );
}
