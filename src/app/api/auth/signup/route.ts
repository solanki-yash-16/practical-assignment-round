import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const SignupSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
  fullName: z.string().trim().min(1).max(120),
});

/**
 * Server-side signup using Supabase Admin API so learners can register
 * immediately without being blocked by unconfigured SMTP or strict client-side filters.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please provide a valid name, email, and password (6+ chars).' },
        { status: 400 }
      );
    }

    const { email, password, fullName } = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data, error } = await admin.auth.admin.createUser({
      email: email.toLowerCase(),
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: 'learner',
      },
    });

    if (error) {
      const isConflict = error.message.toLowerCase().includes('already');
      return NextResponse.json(
        { error: error.message },
        { status: isConflict ? 409 : 400 }
      );
    }

    return NextResponse.json(
      { message: 'Account created successfully.', userId: data.user.id },
      { status: 201 }
    );
  } catch (err) {
    console.error('Signup API error:', err);
    return NextResponse.json(
      { error: 'Failed to create account.' },
      { status: 500 }
    );
  }
}
