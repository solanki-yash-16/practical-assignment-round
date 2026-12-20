import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { evaluateCompletionGate } from '@/lib/completion';
import type { QuizQuestion } from '@/types/database';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const QuizSubmitSchema = z.object({
  enrolmentId: uuidString,
  blockId: uuidString,
  answers: z.record(z.string(), z.number().int().min(0)),
});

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
    const parsed = QuizSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid quiz submission' }, { status: 400 });
    }

    const { enrolmentId, blockId, answers } = parsed.data;
    const admin = createAdminSupabaseClient();

    const [{ data: enrolment }, { data: block }] = await Promise.all([
      admin.from('enrolments').select('id, user_id').eq('id', enrolmentId).single(),
      admin.from('content_blocks').select('*').eq('id', blockId).single(),
    ]);

    if (!enrolment || enrolment.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!block || block.type !== 'quiz') {
      return NextResponse.json({ error: 'Quiz block not found' }, { status: 404 });
    }

    const questions = (block.quiz_questions || []) as QuizQuestion[];
    let correctCount = 0;
    const results = questions.map((q) => {
      const selected = answers[q.id];
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) correctCount++;
      return {
        questionId: q.id,
        selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation || '',
      };
    });

    const scorePct =
      questions.length === 0 ? 100 : Math.round((correctCount / questions.length) * 100);
    const passed = scorePct >= (block.passing_score || 70);

    await admin.from('quiz_attempts').insert({
      enrolment_id: enrolmentId,
      user_id: user.id,
      block_id: blockId,
      answers,
      score_pct: scorePct,
      passed,
    });

    const gate = await evaluateCompletionGate(enrolmentId);
    await admin
      .from('enrolments')
      .update({ progress_pct: gate.progressPct, last_block_id: blockId })
      .eq('id', enrolmentId);

    return NextResponse.json({
      message: passed
        ? 'Quiz passed successfully.'
        : 'Quiz submitted. Try again to reach the passing score.',
      scorePct,
      passed,
      passingScore: block.passing_score || 70,
      results,
      progressPct: gate.progressPct,
    });
  } catch (err) {
    console.error('Quiz submit error:', err);
    return NextResponse.json({ error: 'Failed to grade quiz' }, { status: 500 });
  }
}
