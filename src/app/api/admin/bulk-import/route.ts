import { NextResponse } from 'next/server';
import Papa from 'papaparse';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { sendTransactionalEmail } from '@/lib/email';

interface CsvLearnerRow {
  email?: string;
  full_name?: string;
  name?: string;
}

/**
 * Server-side CSV Bulk Cohort Import (PRD Section 07):
 * Parses CSV (`email,full_name`), provisions accounts if missing,
 * enrols learners into the target cohort, and sends welcome emails.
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

    const formData = await req.formData();
    const cohortId = String(formData.get('cohortId') || '');
    const csvTextRaw = formData.get('csvText');
    const file = formData.get('file') as File | null;

    if (!cohortId) {
      return NextResponse.json({ error: 'cohortId is required' }, { status: 400 });
    }

    let csvText = typeof csvTextRaw === 'string' ? csvTextRaw : '';
    if (file) {
      csvText = await file.text();
    }

    if (!csvText.trim()) {
      return NextResponse.json({ error: 'CSV content is empty' }, { status: 400 });
    }

    const { data: cohort } = await admin
      .from('cohorts')
      .select('*, courses(id, title)')
      .eq('id', cohortId)
      .single();

    if (!cohort) {
      return NextResponse.json({ error: 'Cohort not found' }, { status: 404 });
    }

    const parsed = Papa.parse<CsvLearnerRow>(csvText, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, '_'),
    });

    const fields = parsed.meta.fields || [];
    if (
      !fields.includes('email') ||
      !fields.includes('full_name') ||
      parsed.data.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            'Invalid CSV format. Header must contain exact columns "email,full_name" followed by at least one learner row.',
        },
        { status: 400 }
      );
    }

    const results: Array<{
      email: string;
      status: string;
      reason?: string;
      tempPassword?: string;
    }> = [];
    let enrolledCount = 0;

    for (const row of parsed.data) {
      const email = (row.email || '').trim().toLowerCase();
      const fullName = (row.full_name || '').trim();

      if (!email || !email.includes('@')) {
        results.push({ email: email || '(blank)', status: 'skipped', reason: 'Invalid email' });
        continue;
      }
      if (!fullName) {
        results.push({ email, status: 'skipped', reason: 'Missing full_name' });
        continue;
      }

      try {
        // Check if profile already exists
        const { data: existingProfile } = await admin
          .from('profiles')
          .select('id')
          .eq('email', email)
          .maybeSingle();

        let targetUserId = existingProfile?.id;
        let createdTempPassword: string | undefined;

        if (!targetUserId) {
          createdTempPassword = `PtL_${crypto.randomUUID().slice(0, 10)}!`;
          const { data: createdUser, error: authErr } =
            await admin.auth.admin.createUser({
              email,
              password: createdTempPassword,
              email_confirm: true,
              user_metadata: { full_name: fullName, role: 'learner' },
            });

          if (authErr || !createdUser.user) {
            results.push({ email, status: 'failed', reason: authErr?.message });
            continue;
          }
          targetUserId = createdUser.user.id;
        }

        const { data: existingEnrol } = await admin
          .from('enrolments')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('course_id', cohort.course_id)
          .eq('cohort_id', cohort.id)
          .maybeSingle();

        if (!existingEnrol) {
          await admin.from('enrolments').insert({
            user_id: targetUserId,
            course_id: cohort.course_id,
            cohort_id: cohort.id,
            mode: 'cohort',
            pipeline_stage: 'enrolled',
            payment_cleared: true,
          });
          enrolledCount++;
        }

        const courseObj = cohort.courses as { title?: string } | null;
        await sendTransactionalEmail({
          to: email,
          subject: `You're enrolled in ${cohort.name} (${cohort.cohort_code})`,
          template: 'bulk_csv_welcome',
          html: `<p>Hi ${fullName},</p><p>You have been enrolled in <strong>${courseObj?.title || cohort.name}</strong> (${cohort.cohort_code}).</p>${
            createdTempPassword
              ? `<p><strong>Login Email:</strong> ${email}<br/><strong>Temporary Password:</strong> <code>${createdTempPassword}</code></p>`
              : `<p>Sign in with your existing email and password to start learning.</p>`
          }`,
          payload: { cohortId: cohort.id, email },
        });

        results.push({
          email,
          status: existingEnrol ? 'already_enrolled' : 'enrolled',
          ...(createdTempPassword ? { tempPassword: createdTempPassword } : {}),
        });
      } catch (rowErr) {
        results.push({
          email,
          status: 'failed',
          reason: rowErr instanceof Error ? rowErr.message : 'Unknown error',
        });
      }
    }

    if (enrolledCount > 0) {
      await admin
        .from('cohorts')
        .update({
          seats_taken: Math.min(cohort.seat_cap, cohort.seats_taken + enrolledCount),
        })
        .eq('id', cohort.id);
    }

    return NextResponse.json({
      message: `CSV processed: ${enrolledCount} new learner(s) enrolled.`,
      processed: parsed.data.length,
      enrolledCount,
      results,
    });
  } catch (err) {
    console.error('Bulk import error:', err);
    return NextResponse.json({ error: 'Bulk CSV import failed' }, { status: 500 });
  }
}
