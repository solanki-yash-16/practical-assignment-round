import { NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { generateCertificatePdf } from '@/lib/certificates';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const admin = createAdminSupabaseClient();

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    const { data: cert } = await admin
      .from('certificates')
      .select('*, cohorts(cohort_code)')
      .eq(isUuid ? 'id' : 'verification_id', id)
      .maybeSingle();

    if (!cert) {
      return NextResponse.json({ error: 'Certificate not found' }, { status: 404 });
    }

    const cohort = cert.cohorts as { cohort_code: string } | null;
    const pdfBytes = await generateCertificatePdf({
      verificationId: cert.verification_id,
      recipientName: cert.recipient_name,
      trackName: cert.track_name,
      courseTitle: cert.course_title,
      cohortCode: cohort?.cohort_code || null,
      issuedAt: cert.issued_at,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${cert.verification_id}.pdf"`,
      },
    });
  } catch (err) {
    console.error('Certificate PDF error:', err);
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 });
  }
}
