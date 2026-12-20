import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export type EmailTemplate =
  | 'welcome_enrolment'
  | 'bulk_csv_welcome'
  | 'submission_feedback'
  | 'certificate_issued'
  | 'deadline_reminder';

interface SendEmailParams {
  to: string;
  subject: string;
  template: EmailTemplate;
  html: string;
  payload?: Record<string, unknown>;
}

/**
 * Dispatches transactional email via Resend if configured, and always records
 * an auditable entry in `email_logs` so notifications are traceable in Admin.
 */
export async function sendTransactionalEmail({
  to,
  subject,
  template,
  html,
  payload = {},
}: SendEmailParams): Promise<{ delivered: boolean; provider: string }> {
  let status = 'logged_only';
  let provider = 'console_audit';

  const resendKey = process.env.RESEND_API_KEY;
  const fromAddress = process.env.EMAIL_FROM || 'PT Learn <notifications@ptlearn.dev>';

  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: fromAddress, to: [to], subject, html }),
      });

      if (res.ok) {
        status = 'sent';
        provider = 'resend';
      } else {
        status = 'failed';
        provider = 'resend';
      }
    } catch {
      status = 'failed';
      provider = 'resend';
    }
  } else {
    console.info(`[PT Learn Email][${template}] -> ${to} | ${subject}`);
  }

  try {
    const admin = createAdminSupabaseClient();
    await admin.from('email_logs').insert({
      recipient_email: to,
      subject,
      template,
      payload,
      status,
    });
  } catch (err) {
    console.warn('Failed to persist email_logs entry:', err);
  }

  return { delivered: status === 'sent', provider };
}
