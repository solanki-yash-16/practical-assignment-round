import { createBrowserClient } from '@supabase/ssr';

/**
 * Creates a browser-side Supabase client using public anon credentials.
 * Safe for Client Components; all queries are governed by Postgres RLS.
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in environment.'
    );
  }

  return createBrowserClient(url, key);
}
