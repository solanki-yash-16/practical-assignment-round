import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { evaluateCompletionGate } from '@/lib/completion';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const ProgressSchema = z.object({
  enrolmentId: uuidString,
  blockId: uuidString,
  isCompleted: z.boolean().optional(),
  resumePositionSeconds: z.number().int().min(0).optional(),
  bookmarks: z
    .array(
      z.object({
        seconds: z.number().int().min(0),
        label: z.string().max(120),
        createdAt: z.string(),
      })
    )
    .optional(),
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
    const parsed = ProgressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid progress payload' }, { status: 400 });
    }

    const { enrolmentId, blockId, isCompleted, resumePositionSeconds, bookmarks } =
      parsed.data;

    const admin = createAdminSupabaseClient();

    // Verify ownership
    const { data: enrolment } = await admin
      .from('enrolments')
      .select('id, user_id, pipeline_stage')
      .eq('id', enrolmentId)
      .single();

    if (!enrolment || enrolment.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data: existing } = await admin
      .from('lesson_progress')
      .select('*')
      .eq('enrolment_id', enrolmentId)
      .eq('block_id', blockId)
      .maybeSingle();

    const updatePayload = {
      enrolment_id: enrolmentId,
      user_id: user.id,
      block_id: blockId,
      is_completed: isCompleted ?? existing?.is_completed ?? false,
      resume_position_seconds:
        resumePositionSeconds ?? existing?.resume_position_seconds ?? 0,
      bookmarks: bookmarks ?? existing?.bookmarks ?? [],
      updated_at: new Date().toISOString(),
    };

    const { error: upsertErr } = await admin
      .from('lesson_progress')
      .upsert(updatePayload, { onConflict: 'enrolment_id,block_id' });

    if (upsertErr) throw upsertErr;

    // Evaluate overall progress & advance pipeline to in_progress if needed
    const gate = await evaluateCompletionGate(enrolmentId);
    const nextStage =
      enrolment.pipeline_stage === 'enrolled' || enrolment.pipeline_stage === 'onboarded'
        ? 'in_progress'
        : enrolment.pipeline_stage;

    await Promise.all([
      admin
        .from('enrolments')
        .update({
          last_block_id: blockId,
          progress_pct: gate.progressPct,
          pipeline_stage: nextStage,
        })
        .eq('id', enrolmentId),
      admin
        .from('profiles')
        .update({ last_active_at: new Date().toISOString() })
        .eq('id', user.id),
      admin.from('learning_events').insert({
        user_id: user.id,
        enrolment_id: enrolmentId,
        verb: isCompleted ? 'completed' : 'progressed',
        object_type: 'content_block',
        object_id: blockId,
        metadata: { resumePositionSeconds: updatePayload.resume_position_seconds },
      }),
    ]);

    const message =
      bookmarks !== undefined
        ? 'Bookmarks updated successfully.'
        : isCompleted === true
        ? 'Lesson marked as completed.'
        : isCompleted === false
        ? 'Lesson marked as incomplete.'
        : 'Progress saved successfully.';

    return NextResponse.json({ message, progressPct: gate.progressPct, gate });
  } catch (err) {
    console.error('Progress API error:', err);
    return NextResponse.json({ error: 'Failed to save progress' }, { status: 500 });
  }
}
