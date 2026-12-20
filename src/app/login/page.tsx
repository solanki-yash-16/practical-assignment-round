'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  GitBranch,
  Loader2,
  Lock,
  Mail,
  PlayCircle,
  Sparkles,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitNext = searchParams.get('next');

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  function switchMode(nextMode: 'login' | 'signup') {
    setMode(nextMode);
    setFullName('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setMessage(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const supabase = createClient();

      if (mode === 'signup') {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            fullName: fullName.trim(),
          }),
        });
        const signupData = await res.json();
        if (!res.ok) {
          const msg = signupData.error || 'Signup failed.';
          setMessage({ type: 'error', text: msg });
          toast.error(msg);
          return;
        }

        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signInErr) {
          setMessage({ type: 'error', text: signInErr.message });
          toast.error(signInErr.message);
          return;
        }
        toast.success('Account created! Welcome to PT Learn.');
        router.push(explicitNext || '/dashboard');
        router.refresh();
      } else {
        const { data: authData, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          setMessage({ type: 'error', text: error.message });
          toast.error(error.message);
          return;
        }
        toast.success('Signed in successfully!');
        if (explicitNext) {
          router.push(explicitNext);
        } else {
          const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', authData.user.id)
            .maybeSingle();
          const target =
            profile?.role === 'admin' || profile?.role === 'instructor'
              ? '/admin'
              : '/dashboard';
          router.push(target);
        }
        router.refresh();
      }
    } catch {
      setMessage({ type: 'error', text: 'Authentication failed. Check Supabase config.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xl">
        {/* Left Brand & Value Panel */}
        <div className="lg:col-span-5 relative overflow-hidden bg-slate-900 p-7 sm:p-10 text-white flex flex-col justify-between">
          <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-orange-600/20 blur-3xl" />
          <div className="relative space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs font-semibold text-orange-300">
              <Sparkles className="h-3.5 w-3.5" />
              PT Learn Cohort Academy
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Learn by shipping.{' '}
                <span className="text-orange-400">Prove every skill.</span>
              </h2>
              <p className="mt-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Six career tracks with live cohorts, self-paced flexibility, and real
                practitioner feedback.
              </p>
            </div>

            <div className="space-y-3.5 pt-2">
              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <PlayCircle className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold">Cross-Device Learning Player</div>
                  <div className="text-[11px] text-slate-400">
                    Speed control, captions, timestamped bookmarks &amp; auto-resume.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <GitBranch className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold">Versioned Capstone Reviews</div>
                  <div className="text-[11px] text-slate-400">
                    Submit v1, v2+ with structured instructor revision logs.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <Award className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold">Verifiable PDF Certificates</div>
                  <div className="text-[11px] text-slate-400">
                    Completion-gated credentials verifiable publicly at /verify.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="relative mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />6 Tracks
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              GST Invoices
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              1-Click Re-Enrol
            </span>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <div className="flex gap-2 rounded-xl bg-stone-100 p-1 mb-6">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition-all ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition-all ${
                mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Create Account
            </button>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {mode === 'login' ? 'Welcome back' : 'Create your learner account'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {mode === 'login'
              ? 'Sign in to access your courses, assignments, invoices, and certificates.'
              : 'Join a live cohort or self-paced track and save progress across devices.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    name="signup-fullname"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="John Doe"
                    className="w-full rounded-xl border border-stone-300 pl-10 pr-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  name={`${mode}-email`}
                  autoComplete={mode === 'login' ? 'email' : 'off'}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-stone-300 pl-10 pr-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name={`${mode}-password`}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-stone-300 pl-10 pr-10 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {message && (
              <div
                className={`rounded-xl px-4 py-3 text-xs font-medium ${
                  message.type === 'error'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {message.text}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-orange-700 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Sign In to Portal' : 'Create Learner Account'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-stone-100 flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-orange-600">
            <Link href="/#tracks" className="hover:underline">
              Browse 6 Tracks
            </Link>
            <Link href="/#calculator" className="hover:underline">
              Price Calculator
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
