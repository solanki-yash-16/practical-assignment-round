import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { evaluateCompletionGate } from '@/lib/completion';
import { buildCohortOutputDir } from '@/lib/certificates';
import { sendTransactionalEmail } from '@/lib/email';

const uuidString = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

const IssueCertSchema = z.object({
  enrolmentId: uuidString,
});

/**
 * Issues a verifiable certificate ONLY if the PRD Completion Gate passes.
 */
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
    const parsed = IssueCertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid enrolmentId' }, { status: 400 });
    }

    const { enrolmentId } = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: actor } = await admin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const { data: enrolment } = await admin
      .from('enrolments')
      .select(
        `
        *,
        profiles ( full_name, email ),
        courses ( title, tracks ( name, slug ) ),
        cohorts ( cohort_code )
      `
      )
      .eq('id', enrolmentId)
      .single();

    if (!enrolment) {
      return NextResponse.json({ error: 'Enrolment not found' }, { status: 404 });
    }

    const isStaff = actor && ['instructor', 'admin'].includes(actor.role);
    if (enrolment.user_id !== user.id && !isStaff) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Always enforce Completion Gate before returning or issuing a certificate
    const gate = await evaluateCompletionGate(enrolmentId);
    if (!gate.eligible) {
      return NextResponse.json(
        {
          error: 'Completion gate not met. Complete all required items first.',
          gate,
        },
        { status: 409 }
      );
    }

    // Check existing certificate
    const { data: existing } = await admin
      .from('certificates')
      .select('*')
      .eq('enrolment_id', enrolmentId)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({
        message: 'Certificate retrieved successfully.',
        certificate: existing,
      });
    }

    const profile = enrolment.profiles as { full_name: string; email: string };
    const course = enrolment.courses as {
      title: string;
      tracks: { name: string; slug: string };
    };
    const cohort = enrolment.cohorts as { cohort_code: string } | null;

    const verificationId = `PTL-${new Date().getFullYear()}-${crypto
      .randomUUID()
      .slice(0, 6)
      .toUpperCase()}`;
    const cohortOutputDir = buildCohortOutputDir(
      cohort?.cohort_code,
      course.tracks.slug
    );

    const { data: certificate, error: certErr } = await admin
      .from('certificates')
      .insert({
        verification_id: verificationId,
        enrolment_id: enrolmentId,
        user_id: enrolment.user_id,
        course_id: enrolment.course_id,
        cohort_id: enrolment.cohort_id,
        recipient_name: profile.full_name || profile.email,
        track_name: course.tracks.name,
        course_title: course.title,
        cohort_output_dir: cohortOutputDir,
      })
      .select()
      .single();

    if (certErr) throw certErr;

    await admin
      .from('enrolments')
      .update({
        pipeline_stage: 'certified',
        progress_pct: 100,
        completed_at: new Date().toISOString(),
      })
      .eq('id', enrolmentId);

    await sendTransactionalEmail({
      to: profile.email,
      subject: `Your PT Learn Certificate is Ready (${verificationId})`,
      template: 'certificate_issued',
      html: `<p>Congratulations ${profile.full_name}!</p><p>Your certificate for <strong>${course.title}</strong> is issued. Verification ID: <strong>${verificationId}</strong></p>`,
      payload: { verificationId, enrolmentId },
    });

    return NextResponse.json(
      { message: 'Certificate issued successfully.', certificate },
      { status: 201 }
    );
  } catch (err) {
    console.error('Certificate issue error:', err);
    return NextResponse.json(
      { error: 'Failed to issue certificate' },
      { status: 500 }
    );
  }
}
