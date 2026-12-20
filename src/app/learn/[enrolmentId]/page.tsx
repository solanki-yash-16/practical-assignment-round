import { redirect, notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { LearningPlayer, type PlayerModule } from '@/components/LearningPlayer';
import type { ContentBlock, Submission } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function LearnCoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ enrolmentId: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { enrolmentId } = await params;
  const { lesson } = await searchParams;
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/learn/${enrolmentId}`);

  const { data: enrolment } = await supabase
    .from('enrolments')
    .select('*, courses(id, title), cohorts(start_date)')
    .eq('id', enrolmentId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!enrolment) notFound();

  const [
    { data: rawModules },
    { data: progressRows },
    { data: quizRows },
    { data: submissionRows },
    { data: cert },
  ] = await Promise.all([
    supabase
      .from('modules')
      .select(
        `
        id, title, description, sort_order,
        module_blocks (
          sort_order, unlock_offset_days, prerequisite_block_id,
          content_blocks:content_blocks!module_blocks_block_id_fkey (*)
        )
      `
      )
      .eq('course_id', enrolment.course_id)
      .order('sort_order'),
    supabase
      .from('lesson_progress')
      .select('block_id, is_completed, resume_position_seconds, bookmarks')
      .eq('enrolment_id', enrolmentId),
    supabase
      .from('quiz_attempts')
      .select('block_id, passed')
      .eq('enrolment_id', enrolmentId)
      .eq('passed', true),
    supabase
      .from('submissions')
      .select('*, submission_feedback(id, action, comment, reviewed_at)')
      .eq('enrolment_id', enrolmentId)
      .order('version_number', { ascending: false }),
    supabase
      .from('certificates')
      .select('verification_id')
      .eq('enrolment_id', enrolmentId)
      .maybeSingle(),
  ]);

  const modules: PlayerModule[] = (rawModules || []).map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    sort_order: m.sort_order,
    blocks: ((m.module_blocks || []) as Array<{
      sort_order: number;
      unlock_offset_days: number;
      prerequisite_block_id: string | null;
      content_blocks: ContentBlock | ContentBlock[];
    }>)
      .map((mb) => ({
        sort_order: mb.sort_order,
        unlock_offset_days: mb.unlock_offset_days,
        prerequisite_block_id: mb.prerequisite_block_id,
        block: Array.isArray(mb.content_blocks)
          ? mb.content_blocks[0]
          : mb.content_blocks,
      }))
      .filter((mb) => Boolean(mb.block))
      .sort((a, b) => a.sort_order - b.sort_order),
  }));

  const progressMap: Record<
    string,
    {
      block_id: string;
      is_completed: boolean;
      resume_position_seconds: number;
      bookmarks: Array<{ seconds: number; label: string; createdAt: string }>;
    }
  > = {};
  for (const row of progressRows || []) {
    progressMap[row.block_id] = row;
  }

  const passedQuizIds = (quizRows || []).map((q) => q.block_id);
  const submissions = (submissionRows || []).map((s) => ({
    ...(s as Submission),
    feedback: (s.submission_feedback || []) as Array<{
      id: string;
      action: string;
      comment: string;
      reviewed_at: string;
    }>,
  }));

  const course = enrolment.courses as { title: string };
  const cohort = enrolment.cohorts as { start_date: string } | null;

  return (
    <LearningPlayer
      enrolmentId={enrolment.id}
      courseTitle={course.title}
      enrolledAt={enrolment.enrolled_at}
      cohortStartDate={cohort?.start_date || null}
      initialProgressPct={enrolment.progress_pct}
      initialBlockId={lesson || enrolment.last_block_id}
      modules={modules}
      progressMap={progressMap}
      passedQuizIds={passedQuizIds}
      submissions={submissions}
      existingCertId={cert?.verification_id || null}
    />
  );
}
