import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export interface CompletionGateResult {
  eligible: boolean;
  totalRequired: number;
  completedCount: number;
  progressPct: number;
  missingItems: Array<{ blockId: string; title: string; type: string; reason: string }>;
}

/**
 * Evaluates the PRD Completion Gate (Section 08):
 * Certificates unlock ONLY when all required lessons, quizzes, and assignments
 * in the course are completed/passed.
 */
export async function evaluateCompletionGate(
  enrolmentId: string
): Promise<CompletionGateResult> {
  const admin = createAdminSupabaseClient();

  const { data: enrolment, error: enrolErr } = await admin
    .from('enrolments')
    .select('id, course_id, user_id')
    .eq('id', enrolmentId)
    .single();

  if (enrolErr || !enrolment) {
    throw new Error('Enrolment not found.');
  }

  // Fetch all required blocks for this course
  const { data: modules } = await admin
    .from('modules')
    .select(
      `
      id,
      module_blocks (
        block_id,
        content_blocks:content_blocks!module_blocks_block_id_fkey ( id, title, type, is_required )
      )
    `
    )
    .eq('course_id', enrolment.course_id);

  const requiredBlocks = new Map<string, { id: string; title: string; type: string }>();
  for (const mod of modules || []) {
    const mbList = (mod.module_blocks || []) as Array<{
      block_id: string;
      content_blocks:
        | { id: string; title: string; type: string; is_required: boolean }
        | { id: string; title: string; type: string; is_required: boolean }[]
        | null;
    }>;
    for (const mb of mbList) {
      const cb = Array.isArray(mb.content_blocks)
        ? mb.content_blocks[0]
        : mb.content_blocks;
      if (cb && cb.is_required) {
        requiredBlocks.set(cb.id, { id: cb.id, title: cb.title, type: cb.type });
      }
    }
  }

  const [{ data: progressRows }, { data: quizRows }, { data: submissionRows }] =
    await Promise.all([
      admin
        .from('lesson_progress')
        .select('block_id, is_completed')
        .eq('enrolment_id', enrolmentId),
      admin
        .from('quiz_attempts')
        .select('block_id, passed')
        .eq('enrolment_id', enrolmentId)
        .eq('passed', true),
      admin
        .from('submissions')
        .select('block_id, status, version_number')
        .eq('enrolment_id', enrolmentId)
        .order('version_number', { ascending: false }),
    ]);

  const completedLessons = new Set(
    (progressRows || []).filter((r) => r.is_completed).map((r) => r.block_id)
  );
  const passedQuizzes = new Set((quizRows || []).map((r) => r.block_id));
  const latestSubmissionByBlock = new Map<string, string>();
  for (const row of submissionRows || []) {
    if (!latestSubmissionByBlock.has(row.block_id)) {
      latestSubmissionByBlock.set(row.block_id, row.status);
    }
  }
  const passedAssignments = new Set(
    Array.from(latestSubmissionByBlock.entries())
      .filter(([, status]) => status === 'passed')
      .map(([blockId]) => blockId)
  );

  const missingItems: CompletionGateResult['missingItems'] = [];
  let completedCount = 0;

  for (const block of requiredBlocks.values()) {
    if (block.type === 'quiz') {
      if (passedQuizzes.has(block.id)) completedCount++;
      else {
        missingItems.push({
          blockId: block.id,
          title: block.title,
          type: block.type,
          reason: 'Quiz not yet passed',
        });
      }
    } else if (block.type === 'assignment') {
      if (passedAssignments.has(block.id)) completedCount++;
      else {
        missingItems.push({
          blockId: block.id,
          title: block.title,
          type: block.type,
          reason: 'Assignment not yet passed by instructor',
        });
      }
    } else {
      if (completedLessons.has(block.id)) completedCount++;
      else {
        missingItems.push({
          blockId: block.id,
          title: block.title,
          type: block.type,
          reason: 'Lesson not marked complete',
        });
      }
    }
  }

  const totalRequired = requiredBlocks.size;
  const progressPct =
    totalRequired === 0 ? 100 : Math.round((completedCount / totalRequired) * 100);

  return {
    eligible: totalRequired > 0 && missingItems.length === 0,
    totalRequired,
    completedCount,
    progressPct,
    missingItems,
  };
}
