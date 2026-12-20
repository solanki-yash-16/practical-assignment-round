'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Megaphone,
  Pencil,
  Search,
  Send,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { formatInr } from '@/lib/pricing';
import { toast as sonnerToast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { PipelineStage } from '@/types/database';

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
}

export function AdminConsoleClient({
  role,
  enrolments: initialEnrolments,
  submissions: initialSubmissions,
  cohorts: initialCohorts,
  analytics,
  totalRevenueInr,
}: AdminConsoleClientProps) {
  const [tab, setTab] = useState<'pipeline' | 'grading' | 'bulk' | 'analytics'>('pipeline');
  const toastPopup = sonnerToast;
  const [enrolments, setEnrolments] = useState(initialEnrolments);
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [cohorts, setCohorts] = useState(initialCohorts);

  // Filters
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [cohortFilter, setCohortFilter] = useState<string>('all');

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
  const [csvText, setCsvText] = useState('email,full_name\nriya.demo@ptlearn.dev,Riya Demo');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);

  const [annCohortId, setAnnCohortId] = useState(cohorts[0]?.id || '');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [nowMs] = useState(() => Date.now());

  const filteredEnrolments = useMemo(() => {
    return enrolments.filter((e) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        e.learner_name.toLowerCase().includes(q) ||
        e.learner_email.toLowerCase().includes(q) ||
        e.track_name.toLowerCase().includes(q);
      const matchesStage = stageFilter === 'all' || e.pipeline_stage === stageFilter;
      const matchesCohort =
        cohortFilter === 'all' || e.cohort_id === cohortFilter;
      return matchesQ && matchesStage && matchesCohort;
    });
  }, [enrolments, search, stageFilter, cohortFilter]);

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
        setToast(data.error || 'Bulk import failed.');
        return;
      }
      setToast(`CSV processed: ${data.enrolledCount} new learner(s) enrolled.`);
      toastPopup.success(`CSV processed: ${data.enrolledCount} new learner(s) enrolled.`);
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleBatchCertificates() {
    if (!bulkCohortId) return;
    const res = await fetch('/api/admin/bulk-certificates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cohortId: bulkCohortId }),
    });
    if (!res.ok) {
      const err = await res.json();
      setToast(err.error || 'No eligible learners yet.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cohort_Certificates_Output.zip`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleToggleArchive(cohortId: string, currentArchived: boolean) {
    const res = await fetch('/api/admin/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'archive_cohort',
        cohortId,
        isArchived: !currentArchived,
      }),
    });
    if (res.ok) {
      setCohorts((prev) =>
        prev.map((c) =>
          c.id === cohortId ? { ...c, is_archived: !currentArchived } : c
        )
      );
    }
  }

  async function handlePostAnnouncement(e: React.FormEvent) {
    e.preventDefault();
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
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <span className="text-xs font-semibold text-slate-500">Total Enrolments</span>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {enrolments.length}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <span className="text-xs font-semibold text-slate-500">Total Revenue</span>
          <div className="mt-1 text-2xl font-extrabold text-orange-600">
            {formatInr(totalRevenueInr)}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <span className="text-xs font-semibold text-slate-500">Pending Reviews</span>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {submissions.filter((s) => s.status === 'submitted').length}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <span className="text-xs font-semibold text-slate-500">Certified Learners</span>
          <div className="mt-1 text-2xl font-extrabold text-emerald-600">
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
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search learner name, email, or track..."
                className="w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm"
            >
              <option value="all">All Stages</option>
              {PIPELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st.replace('_', ' ')}
                </option>
              ))}
            </select>
            <select
              value={cohortFilter}
              onChange={(e) => setCohortFilter(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm"
            >
              <option value="all">All Cohorts</option>
              {cohorts.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.cohort_code}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-stone-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Learner</th>
                  <th className="px-4 py-3">Track / Cohort</th>
                  <th className="px-4 py-3">Readiness</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Pipeline Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredEnrolments.map((row) => (
                  <tr key={row.id} className="hover:bg-stone-50/50">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{row.learner_name}</div>
                      <div className="text-xs text-slate-500">{row.learner_email}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-800">{row.track_name}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {row.cohort_code || 'SELF-PACED'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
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
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-slate-700">
                      {row.progress_pct}%
                    </td>
                    <td className="px-4 py-3.5">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: GRADING QUEUE */}
      {tab === 'grading' && (
        <div className="space-y-4">
          {submissions.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-slate-500">
              No assignment submissions yet.
            </div>
          ) : (
            submissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-orange-600">
                      v{sub.version_number}
                    </span>{' '}
                    <strong className="text-slate-900">{sub.learner_name}</strong> ·{' '}
                    <span className="text-sm text-slate-600">{sub.block_title}</span>
                  </div>
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold capitalize">
                    {sub.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  {sub.repo_url && (
                    <a
                      href={sub.repo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-orange-600 underline mr-4"
                    >
                      {sub.repo_url}
                    </a>
                  )}
                  {sub.file_name && (
                    <a
                      href={`/api/submissions/${sub.id}/file`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-orange-600 underline"
                    >
                      Download: {sub.file_name}
                    </a>
                  )}
                </div>
                {sub.feedback && sub.feedback.length > 0 && (
                  <div className="space-y-1.5">
                    {sub.feedback.map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2"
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
                                {new Date(fb.reviewed_at).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })}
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
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    type="text"
                    value={reviewComment[sub.id] || ''}
                    onChange={(e) =>
                      setReviewComment((p) => ({ ...p, [sub.id]: e.target.value }))
                    }
                    placeholder="Add feedback for this version..."
                    className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleReviewSubmission(sub.id, 'revision_requested')}
                    className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 cursor-pointer"
                  >
                    Request Revision
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewSubmission(sub.id, 'passed')}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Approve &amp; Pass
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: BULK CSV IMPORT, BATCH CERTIFICATES & ANNOUNCEMENTS */}
      {tab === 'bulk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form
            onSubmit={handleBulkImport}
            className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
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
                className="w-full rounded-xl border border-stone-300 p-3 font-mono text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={bulkLoading}
                className="rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-700 cursor-pointer"
              >
                {bulkLoading ? 'Importing...' : 'Run Server CSV Import'}
              </button>
              <button
                type="button"
                onClick={handleBatchCertificates}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Award className="h-4 w-4 text-orange-400" />
                Batch Certificates ZIP
              </button>
            </div>
          </form>

          <form
            onSubmit={handlePostAnnouncement}
            className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Publish Announcement
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: ANALYTICS & COHORT ARCHIVE */}
      {tab === 'analytics' && (
        <div className="space-y-8">
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-stone-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Track</th>
                  <th className="px-4 py-3">Enrolments</th>
                  <th className="px-4 py-3">Revenue</th>
                  <th className="px-4 py-3">Avg Progress</th>
                  <th className="px-4 py-3">Certified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {analytics.map((a) => (
                  <tr key={a.trackName}>
                    <td className="px-4 py-3 font-bold text-slate-900">{a.trackName}</td>
                    <td className="px-4 py-3">{a.enrolments}</td>
                    <td className="px-4 py-3 font-bold text-orange-600">
                      {formatInr(a.revenueInr)}
                    </td>
                    <td className="px-4 py-3 font-mono">{a.avgProgressPct}%</td>
                    <td className="px-4 py-3 font-mono">{a.certifiedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Archive className="h-5 w-5 text-orange-600" />
              Cohort Archive Management
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cohorts.map((ch) => (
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
                    onClick={() => handleToggleArchive(ch.id, ch.is_archived)}
                    className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold hover:border-orange-400 cursor-pointer"
                  >
                    {ch.is_archived ? 'Restore' : 'Archive'}
                  </button>
                </div>
              ))}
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
    </div>
  );
}
