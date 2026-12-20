import { NextResponse } from 'next/server';
import JSZip from 'jszip';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { evaluateCompletionGate } from '@/lib/completion';
import { buildCohortOutputDir, generateCertificatePdf } from '@/lib/certificates';

/**
 * Batch Certificate Engine (PRD Section 07):
 * Issues certificates for all eligible completing learners in a cohort and
 * returns a ZIP archive structured under `CohortID_Track_Date_Output/`.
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

    const admin = createAdminSupabaseClient();
    const { data: actor } = await admin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!actor || !['instructor', 'admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'Staff access required' }, { status: 403 });
    }

    const { cohortId } = (await req.json()) as { cohortId: string };
    if (!cohortId) {
      return NextResponse.json({ error: 'cohortId is required' }, { status: 400 });
    }

    const { data: cohort } = await admin
      .from('cohorts')
      .select('*, courses(id, title, tracks(name, slug))')
      .eq('id', cohortId)
      .single();

    if (!cohort) {
      return NextResponse.json({ error: 'Cohort not found' }, { status: 404 });
    }

    const course = cohort.courses as {
      id: string;
      title: string;
      tracks: { name: string; slug: string };
    };
    const outputDir = buildCohortOutputDir(cohort.cohort_code, course.tracks.slug);

    const { data: enrolments } = await admin
      .from('enrolments')
      .select('*, profiles(full_name, email)')
      .eq('cohort_id', cohortId);

    const zip = new JSZip();
    const folder = zip.folder(outputDir);
    let generatedCount = 0;

    for (const enrol of enrolments || []) {
      let { data: cert } = await admin
        .from('certificates')
        .select('*')
        .eq('enrolment_id', enrol.id)
        .maybeSingle();

      if (!cert) {
        const gate = await evaluateCompletionGate(enrol.id);
        if (!gate.eligible) continue;

        const profile = enrol.profiles as { full_name: string; email: string };
        const verificationId = `PTL-${new Date().getFullYear()}-${crypto
          .randomUUID()
          .slice(0, 6)
          .toUpperCase()}`;

        const { data: createdCert } = await admin
          .from('certificates')
          .insert({
            verification_id: verificationId,
            enrolment_id: enrol.id,
            user_id: enrol.user_id,
            course_id: enrol.course_id,
            cohort_id: enrol.cohort_id,
            recipient_name: profile.full_name || profile.email,
            track_name: course.tracks.name,
            course_title: course.title,
            cohort_output_dir: outputDir,
          })
          .select()
          .single();

        if (createdCert) {
          cert = createdCert;
          await admin
            .from('enrolments')
            .update({
              pipeline_stage: 'certified',
              progress_pct: 100,
              completed_at: new Date().toISOString(),
            })
            .eq('id', enrol.id);
        }
      }

      if (cert && folder) {
        const pdfBytes = await generateCertificatePdf({
          verificationId: cert.verification_id,
          recipientName: cert.recipient_name,
          trackName: cert.track_name,
          courseTitle: cert.course_title,
          cohortCode: cohort.cohort_code,
          issuedAt: cert.issued_at,
        });
        const safeName = cert.recipient_name.replace(/[^A-Za-z0-9_-]/g, '_');
        folder.file(`${safeName}_${cert.verification_id}.pdf`, pdfBytes);
        generatedCount++;
      }
    }

    if (generatedCount === 0) {
      return NextResponse.json(
        { error: 'No learners in this cohort have passed the completion gate yet.' },
        { status: 409 }
      );
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${outputDir}.zip"`,
      },
    });
  } catch (err) {
    console.error('Bulk certificates error:', err);
    return NextResponse.json(
      { error: 'Failed to batch-generate certificates' },
      { status: 500 }
    );
  }
}
