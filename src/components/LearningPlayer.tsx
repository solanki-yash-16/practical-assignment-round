'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  Code2,
  Copy,
  FileUp,
  Lock,
  PlayCircle,
  BookOpen,
  HelpCircle,
  FileText,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { CourseVideoPlayer } from '@/components/CourseVideoPlayer';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import type { ContentBlock, Submission } from '@/types/database';
import { formatDateDDMMYYYY } from '@/lib/date';

const HIGHLIGHT_TERMS_REGEX =
  /(\*\*[^*]+\*\*|`[^`]+`|PDF\/ZIP\/PNG|PDF\/PNG|PDF, ZIP, PNG|GitHub repository link|GitHub repository URL|source bundle \(ZIP\)|\(v1, v2, \.\.\.\)|max 15 MB)/g;

function renderInlineFormatted(text: string) {
  const parts = text.split(HIGHLIGHT_TERMS_REGEX);
  return parts.map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      /^(PDF\/ZIP\/PNG|PDF\/PNG|PDF, ZIP, PNG|GitHub repository link|GitHub repository URL|source bundle \(ZIP\)|\(v1, v2, \.\.\.\)|max 15 MB)$/.test(
        part
      )
    ) {
      return (
        <strong key={i} className="font-bold text-slate-900">
          {part}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function renderRichMarkdown(markdown: string) {
  return markdown.split('\n').map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }
    if (trimmed.startsWith('### ')) {
      return (
        <h3 key={idx} className="text-base font-bold text-slate-900 mt-3 mb-1">
          {renderInlineFormatted(trimmed.slice(4))}
        </h3>
      );
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h2 key={idx} className="text-lg font-extrabold text-slate-900 mt-4 mb-1.5">
          {renderInlineFormatted(trimmed.slice(3))}
        </h2>
      );
    }
    return (
      <p key={idx} className="text-sm leading-relaxed text-slate-700">
        {renderInlineFormatted(line)}
      </p>
    );
  });
}

export interface PlayerModuleBlock {
  sort_order: number;
  unlock_offset_days: number;
  prerequisite_block_id: string | null;
  block: ContentBlock;
}

export interface PlayerModule {
  id: string;
  title: string;
  description: string;
  sort_order: number;
  blocks: PlayerModuleBlock[];
}

interface ProgressRecord {
  block_id: string;
  is_completed: boolean;
  resume_position_seconds: number;
  bookmarks: Array<{ seconds: number; label: string; createdAt: string }>;
}

interface SubmissionWithFeedback extends Submission {
  feedback: Array<{
    id: string;
    action: string;
    comment: string;
    reviewed_at: string;
  }>;
}

interface LearningPlayerProps {
  enrolmentId: string;
  courseTitle: string;
  enrolledAt: string;
  cohortStartDate: string | null;
  initialProgressPct: number;
  initialBlockId: string | null;
  modules: PlayerModule[];
  progressMap: Record<string, ProgressRecord>;
  passedQuizIds: string[];
  submissions: SubmissionWithFeedback[];
  existingCertId: string | null;
}

export function LearningPlayer({
  enrolmentId,
  courseTitle,
  enrolledAt,
  cohortStartDate,
  initialProgressPct,
  initialBlockId,
  modules,
  progressMap: initialProgressMap,
  passedQuizIds: initialPassedQuizzes,
  submissions: initialSubmissions,
  existingCertId: initialCertId,
}: LearningPlayerProps) {
  const allBlocks = modules.flatMap((m) => m.blocks);
  const firstBlockId = initialBlockId || allBlocks[0]?.block.id || '';

  const [activeBlockId, setActiveBlockId] = useState(firstBlockId);
  const [progressMap, setProgressMap] = useState(initialProgressMap);
  const [passedQuizIds, setPassedQuizIds] = useState<Set<string>>(
    () => new Set(initialPassedQuizzes)
  );
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [progressPct, setProgressPct] = useState(initialProgressPct);
  const [certId, setCertId] = useState(initialCertId);

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{
    scorePct: number;
    passed: boolean;
    passingScore: number;
  } | null>(null);
  const [quizSubmitting, setQuizSubmitting] = useState(false);

  // Assignment upload state
  const [repoUrl, setRepoUrl] = useState('');
  const [learnerNotes, setLearnerNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [claimingCert, setClaimingCert] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [nowMs] = useState(() => Date.now());

  const activeEntry = allBlocks.find((b) => b.block.id === activeBlockId);
  const activeBlock = activeEntry?.block;
  const activeProgress = activeBlock ? progressMap[activeBlock.id] : undefined;

  // Determine if a block is locked by drip rules
  function getLockReason(entry: PlayerModuleBlock): string | null {
    const baseDate = new Date(cohortStartDate || enrolledAt).getTime();
    const unlockDate = baseDate + entry.unlock_offset_days * 24 * 60 * 60 * 1000;
    if (entry.unlock_offset_days > 0 && nowMs < unlockDate) {
      return `Unlocks ${formatDateDDMMYYYY(unlockDate)}`;
    }
    if (entry.prerequisite_block_id) {
      const prereqDone =
        progressMap[entry.prerequisite_block_id]?.is_completed ||
        passedQuizIds.has(entry.prerequisite_block_id) ||
        submissions.some(
          (s) =>
            s.block_id === entry.prerequisite_block_id && s.status === 'passed'
        );
      if (!prereqDone) {
        return 'Complete previous lesson first';
      }
    }
    return null;
  }

  async function saveProgress(
    blockId: string,
    payload: {
      isCompleted?: boolean;
      resumePositionSeconds?: number;
      bookmarks?: Array<{ seconds: number; label: string; createdAt: string }>;
    }
  ): Promise<boolean> {
    const res = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrolmentId, blockId, ...payload }),
    });
    if (res.ok) {
      const data = await res.json();
      setProgressPct(data.progressPct);
      setProgressMap((prev) => ({
        ...prev,
        [blockId]: {
          block_id: blockId,
          is_completed: payload.isCompleted ?? prev[blockId]?.is_completed ?? false,
          resume_position_seconds:
            payload.resumePositionSeconds ??
            prev[blockId]?.resume_position_seconds ??
            0,
          bookmarks: payload.bookmarks ?? prev[blockId]?.bookmarks ?? [],
        },
      }));
      return true;
    }
    return false;
  }

  function selectBlock(blockId: string) {
    setActiveBlockId(blockId);
    setQuizResult(null);
    setStatusMsg(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('lesson', blockId);
      window.history.replaceState(null, '', url.toString());
    }
  }

  async function handleToggleComplete() {
    if (!activeBlock || markingComplete) return;
    const nextCompleted = !activeProgress?.is_completed;
    setMarkingComplete(true);
    try {
      const ok = await saveProgress(activeBlock.id, {
        isCompleted: nextCompleted,
      });
      if (!ok) {
        toast.error('Failed to update lesson progress');
        return;
      }
      toast.success(
        nextCompleted ? 'Lesson marked as completed.' : 'Lesson marked as incomplete.'
      );
      if (nextCompleted) {
        const currentIndex = allBlocks.findIndex(
          (b) => b.block.id === activeBlock.id
        );
        const nextEntry = allBlocks.slice(currentIndex + 1).find((entry) => {
          const baseDate = new Date(cohortStartDate || enrolledAt).getTime();
          const unlockDate =
            baseDate + entry.unlock_offset_days * 24 * 60 * 60 * 1000;
          if (entry.unlock_offset_days > 0 && nowMs < unlockDate) {
            return false;
          }
          if (
            entry.prerequisite_block_id &&
            entry.prerequisite_block_id !== activeBlock.id
          ) {
            const prereqDone =
              progressMap[entry.prerequisite_block_id]?.is_completed ||
              passedQuizIds.has(entry.prerequisite_block_id) ||
              submissions.some(
                (s) =>
                  s.block_id === entry.prerequisite_block_id &&
                  s.status === 'passed'
              );
            if (!prereqDone) return false;
          }
          return true;
        });

        if (nextEntry) {
          selectBlock(nextEntry.block.id);
        }
      }
    } finally {
      setMarkingComplete(false);
    }
  }

  async function handleQuizSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBlock) return;
    setQuizSubmitting(true);
    try {
      const res = await fetch('/api/quizzes/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enrolmentId,
          blockId: activeBlock.id,
          answers: quizAnswers,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setQuizResult(data);
        setProgressPct(data.progressPct);
        if (data.passed) {
          setPassedQuizIds((prev) => new Set([...prev, activeBlock.id]));
        }
      }
    } finally {
      setQuizSubmitting(false);
    }
  }

  async function handleAssignmentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBlock) return;
    setSubmittingAssignment(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('enrolmentId', enrolmentId);
      fd.append('blockId', activeBlock.id);
      if (repoUrl) fd.append('repoUrl', repoUrl);
      if (learnerNotes) fd.append('learnerNotes', learnerNotes);
      if (file) fd.append('file', file);

      const res = await fetch('/api/submissions', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Upload failed.';
        setStatusMsg(msg);
        toast.error(msg);
        return;
      }
      setSubmissions((prev) => [{ ...data.submission, feedback: [] }, ...prev]);
      setRepoUrl('');
      setLearnerNotes('');
      setFile(null);
      const msg = `Submitted version v${data.submission.version_number}!`;
      setStatusMsg(msg);
      toast.success(msg);
    } finally {
      setSubmittingAssignment(false);
    }
  }

  async function handleClaimCertificate() {
    setClaimingCert(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrolmentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Complete all required items first.';
        setStatusMsg(msg);
        toast.error(msg);
        return;
      }
      setCertId(data.certificate.verification_id);
      toast.success(`Certificate issued: ${data.certificate.verification_id}`);
      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#EA580C', '#10B981', '#0F172A', '#F59E0B'],
      });
    } finally {
      setClaimingCert(false);
    }
  }

  const blockSubmissions = activeBlock
    ? submissions.filter((s) => s.block_id === activeBlock.id)
    : [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div className="flex flex-col items-start gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-orange-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            My Courses
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {courseTitle}
            </h1>
            <div className="text-xs text-slate-500">
              Overall Progress: <strong className="text-orange-600">{progressPct}%</strong>
            </div>
          </div>
        </div>

        {certId ? (
          <a
            href={`/api/certificates/${certId}/pdf`}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Award className="h-4 w-4" />
            Download Certificate ({certId})
          </a>
        ) : (
          <button
            type="button"
            onClick={handleClaimCertificate}
            disabled={claimingCert}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 transition-colors cursor-pointer disabled:opacity-60"
          >
            {claimingCert ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Award className="h-4 w-4" />
            )}
            Claim Certificate
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="mb-6 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs font-semibold text-orange-800">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Curriculum Sidebar */}
        <aside className="lg:col-span-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-5">
          {modules.map((mod) => (
            <div key={mod.id} className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {mod.title}
              </h2>
              <div className="space-y-1.5">
                {mod.blocks.map((entry) => {
                  const blk = entry.block;
                  const lockReason = getLockReason(entry);
                  const isActive = blk.id === activeBlockId;
                  const isDone =
                    progressMap[blk.id]?.is_completed ||
                    passedQuizIds.has(blk.id) ||
                    submissions.some(
                      (s) => s.block_id === blk.id && s.status === 'passed'
                    );

                  const Icon =
                    blk.type === 'video'
                      ? PlayCircle
                      : blk.type === 'code'
                      ? Code2
                      : blk.type === 'quiz'
                      ? HelpCircle
                      : blk.type === 'assignment'
                      ? FileText
                      : BookOpen;

                  return (
                    <button
                      key={blk.id}
                      type="button"
                      disabled={Boolean(lockReason)}
                      onClick={() => selectBlock(blk.id)}
                      className={`w-full flex items-start gap-3 rounded-xl p-3 text-left transition-all ${
                        isActive
                          ? 'bg-orange-50 border border-orange-300'
                          : lockReason
                          ? 'bg-stone-50 opacity-60 cursor-not-allowed'
                          : 'hover:bg-stone-50 border border-transparent'
                      }`}
                    >
                      <span className="mt-0.5 shrink-0">
                        {lockReason ? (
                          <Lock className="h-4 w-4 text-slate-400" />
                        ) : isDone ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Icon className="h-4 w-4 text-orange-600" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {blk.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {lockReason || `${blk.type.toUpperCase()} · ${blk.duration_minutes} min`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Main Player Stage */}
        <section className="lg:col-span-8 min-w-0 rounded-2xl border border-stone-200 bg-white p-4 sm:p-8 shadow-sm space-y-6">
          {!activeBlock ? (
            <p className="text-sm text-slate-500">Select a lesson to begin.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
                    {activeBlock.type} Lesson
                    {activeBlock.type !== 'video' ? ` · ${activeBlock.duration_minutes} min` : ''}
                  </span>
                  <h2 className="text-2xl font-extrabold text-slate-900 mt-1">
                    {activeBlock.title}
                  </h2>
                </div>

                {activeBlock.type !== 'quiz' && activeBlock.type !== 'assignment' && (
                  <button
                    type="button"
                    disabled={markingComplete}
                    onClick={handleToggleComplete}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      activeProgress?.is_completed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-orange-600 text-white hover:bg-orange-700'
                    }`}
                  >
                    {markingComplete ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    {markingComplete
                      ? 'Saving...'
                      : activeProgress?.is_completed
                      ? 'Completed'
                      : 'Mark Complete'}
                  </button>
                )}
              </div>

              {/* VIDEO PLAYER */}
              {activeBlock.type === 'video' && activeBlock.video_url && (
                <CourseVideoPlayer
                  key={activeBlock.id}
                  videoUrl={activeBlock.video_url}
                  initialPositionSeconds={activeProgress?.resume_position_seconds || 0}
                  bookmarks={activeProgress?.bookmarks || []}
                  onSaveProgress={async (payload) => {
                    await saveProgress(activeBlock.id, payload);
                  }}
                />
              )}

              {/* READING / BODY MARKDOWN */}
              {activeBlock.body_markdown && (
                <div className="space-y-1.5">
                  {renderRichMarkdown(activeBlock.body_markdown)}
                </div>
              )}

              {/* CODE SNIPPET */}
              {activeBlock.code_snippet && (
                <div className="rounded-2xl bg-slate-950 text-slate-100 p-4 overflow-x-auto">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                    <span className="font-mono">{activeBlock.code_language || 'ts'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activeBlock.code_snippet || '');
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedCode ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <pre className="text-xs font-mono leading-relaxed">
                    <code>{activeBlock.code_snippet}</code>
                  </pre>
                </div>
              )}

              {/* AUTO-GRADED QUIZ */}
              {activeBlock.type === 'quiz' && (
                <form onSubmit={handleQuizSubmit} className="space-y-6">
                  {activeBlock.quiz_questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-stone-200 bg-stone-50/50 p-5 space-y-3"
                    >
                      <div className="text-sm font-bold text-slate-900">
                        {idx + 1}. {q.question}
                      </div>
                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => (
                          <label
                            key={optIdx}
                            className={`flex items-center gap-3 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                              quizAnswers[q.id] === optIdx
                                ? 'border-orange-600 bg-orange-50'
                                : 'border-stone-200 bg-white'
                            }`}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={quizAnswers[q.id] === optIdx}
                              onChange={() =>
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                              }
                              className="accent-orange-600"
                            />
                            <span className="font-medium text-slate-800">{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  {quizResult && (
                    <div
                      className={`rounded-xl p-4 text-sm font-bold ${
                        quizResult.passed
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                    >
                      Score: {quizResult.scorePct}% (Passing: {quizResult.passingScore}%) —{' '}
                      {quizResult.passed ? 'Passed!' : 'Try again to unlock next step.'}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={quizSubmitting}
                    className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white hover:bg-orange-700 cursor-pointer disabled:opacity-60"
                  >
                    {quizSubmitting ? 'Grading...' : 'Submit Quiz for Auto-Grading'}
                  </button>
                </form>
              )}

              {/* VERSIONED ASSIGNMENT SUBMISSION */}
              {activeBlock.type === 'assignment' && (
                <div className="space-y-6">
                  {activeBlock.assignment_prompt && (
                    <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-sm text-slate-700">
                      <strong className="font-bold text-slate-900">Brief:</strong>{' '}
                      {renderInlineFormatted(activeBlock.assignment_prompt)}
                    </div>
                  )}

                  <form
                    onSubmit={handleAssignmentSubmit}
                    className="rounded-2xl border border-stone-200 p-5 space-y-4"
                  >
                    <div className="text-sm font-bold text-slate-900">
                      Submit New Version (v{blockSubmissions.length + 1})
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Upload File (<strong className="font-bold text-slate-900">PDF, ZIP, PNG</strong> — <strong className="font-bold text-slate-900">max 15 MB</strong>)
                      </label>
                      <input
                        type="file"
                        accept=".pdf,.zip,.png"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-orange-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Or Paste <strong className="font-bold text-slate-900">Git Repository URL</strong>
                      </label>
                      <input
                        type="url"
                        value={repoUrl}
                        onChange={(e) => setRepoUrl(e.target.value)}
                        placeholder="https://github.com/username/project"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Notes for Reviewer
                      </label>
                      <textarea
                        rows={2}
                        value={learnerNotes}
                        onChange={(e) => setLearnerNotes(e.target.value)}
                        placeholder="What changed in this version?"
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingAssignment}
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700 cursor-pointer disabled:opacity-60"
                    >
                      <FileUp className="h-4 w-4" />
                      {submittingAssignment
                        ? 'Uploading...'
                        : `Submit Version v${blockSubmissions.length + 1}`}
                    </button>
                  </form>

                  {/* Version History & Feedback Log */}
                  {blockSubmissions.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Submission Version History
                      </h3>
                      {blockSubmissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="rounded-xl border border-stone-200 p-4 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-bold text-slate-900 break-all">
                              v{sub.version_number} · {sub.file_name || sub.repo_url}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 font-bold capitalize ${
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
                            <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-slate-700">
                              <span className="font-semibold text-slate-900">Your Note:</span>{' '}
                              {sub.learner_notes}
                            </div>
                          )}
                          {sub.feedback.map((fb) => (
                            <div
                              key={fb.id}
                              className={`rounded-lg border p-2.5 ${
                                fb.action === 'passed'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : fb.action === 'failed'
                                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                              }`}
                            >
                              <strong>
                                Instructor Review ({fb.action.replace('_', ' ')}):
                              </strong>{' '}
                              {fb.comment}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
