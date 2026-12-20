import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const ALLOWED_EXTENSIONS = ['pdf', 'zip', 'png'];
const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

/**
 * Versioned Assignment Submission API (PRD Section 06 & 08):
 * Accepts multipart form data (PDF, ZIP, PNG) or a Git repository URL,
 * automatically incrementing version_number (v1, v2, ...).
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

    const formData = await req.formData();
    const enrolmentId = String(formData.get('enrolmentId') || '');
    const blockId = String(formData.get('blockId') || '');
    const repoUrl = String(formData.get('repoUrl') || '').trim() || null;
    const learnerNotes = String(formData.get('learnerNotes') || '').trim() || null;
    const file = formData.get('file') as File | null;

    if (!enrolmentId || !blockId) {
      return NextResponse.json(
        { error: 'enrolmentId and blockId are required' },
        { status: 400 }
      );
    }
    if (!file && !repoUrl) {
      return NextResponse.json(
        { error: 'Upload a PDF/ZIP/PNG file or provide a repository URL.' },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: enrolment } = await admin
      .from('enrolments')
      .select('id, user_id')
      .eq('id', enrolmentId)
      .single();

    if (!enrolment || enrolment.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Determine next version number (v1, v2, ...)
    const { data: latest } = await admin
      .from('submissions')
      .select('version_number')
      .eq('enrolment_id', enrolmentId)
      .eq('block_id', blockId)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latest?.version_number || 0) + 1;

    let fileUrl: string | null = null;
    let fileName: string | null = null;

    if (file && file.size > 0) {
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: 'File exceeds 15 MB limit.' },
          { status: 400 }
        );
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        return NextResponse.json(
          { error: 'Only PDF, ZIP, or PNG files are allowed.' },
          { status: 400 }
        );
      }

      const safeFileName =
        file.name
          .normalize('NFKD')
          .replace(/[^\w.\-]+/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_+|_+$/g, '') || `submission.${ext}`;
      const storagePath = `${user.id}/${enrolmentId}/${blockId}/v${nextVersion}-${safeFileName}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const { error: uploadErr } = await admin.storage
        .from('submissions')
        .upload(storagePath, buffer, {
          contentType: file.type || 'application/octet-stream',
          upsert: true,
        });

      if (uploadErr) throw uploadErr;
      fileUrl = storagePath;
      fileName = file.name;
    }

    const { data: submission, error: insertErr } = await admin
      .from('submissions')
      .insert({
        enrolment_id: enrolmentId,
        user_id: user.id,
        block_id: blockId,
        version_number: nextVersion,
        file_url: fileUrl,
        file_name: fileName,
        repo_url: repoUrl,
        learner_notes: learnerNotes,
        status: 'submitted',
      })
      .select()
      .single();

    if (insertErr) throw insertErr;

    await admin
      .from('enrolments')
      .update({ last_block_id: blockId })
      .eq('id', enrolmentId);

    return NextResponse.json({ message: 'Assignment submitted successfully.', submission }, { status: 201 });
  } catch (err) {
    console.error('Submission upload error:', err);
    return NextResponse.json(
      { error: 'Failed to submit assignment' },
      { status: 500 }
    );
  }
}
