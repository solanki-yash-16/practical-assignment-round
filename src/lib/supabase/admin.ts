import { createClient } from '@supabase/supabase-js';

/**
 * Service-role Supabase client for privileged server-only operations:
 * - CSV bulk user provisioning & cohort enrolment
 * - Server-side order/invoice creation & coupon usage increment
 * - Batch certificate issuance & storage uploads
 * NEVER import this file in Client Components.
 */
export function createAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
