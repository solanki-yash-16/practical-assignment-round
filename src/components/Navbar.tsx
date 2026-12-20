'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Menu,
  X,
  ShieldCheck,
  LogOut,
  LayoutDashboard,
  BookOpen,
  Sun,
  Moon,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import type { UserRole } from '@/types/database';

export function Navbar() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const lastFetchedUserIdRef = useRef<string | null>(null);

  // Sync theme from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('pt-theme');
    const prefersDark =
      saved === 'dark' ||
      (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', prefersDark);
    const frame = window.requestAnimationFrame(() => setDarkMode(prefersDark));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('pt-theme', next ? 'dark' : 'light');
  }

  // Subscribe once to Supabase auth state (avoids duplicate getUser + route-change fetches)
  useEffect(() => {
    let mounted = true;
    try {
      const supabase = createClient();

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!mounted) return;
        const user = session?.user;
        if (!user) {
          lastFetchedUserIdRef.current = null;
          setUserEmail(null);
          setRole(null);
          return;
        }

        setUserEmail(user.email ?? null);
        if (lastFetchedUserIdRef.current === user.id) return;
        lastFetchedUserIdRef.current = user.id;

        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();
        if (mounted) {
          setRole((profile?.role as UserRole) || 'learner');
        }
      });

      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    } catch {
      return () => {
        mounted = false;
      };
    }
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserEmail(null);
    setRole(null);
    setMenuOpen(false);
    toast.success('Signed out successfully.');
    router.push('/login');
    router.refresh();
  }

  const navLinks = [
    { href: '/#tracks', label: 'Tracks' },
    { href: '/#calculator', label: 'Pricing' },
    { href: '/#showcase', label: 'Projects' },
    { href: '/verify', label: 'Verify ID' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-[#FAF9F7]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-sm font-extrabold text-white shadow-sm group-hover:bg-orange-700 transition-colors">
            PT
          </span>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900 leading-none">
              PT Learn
            </span>
            <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
              Cohort Academy
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="hover:text-orange-600 transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light and dark mode"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-slate-700 hover:border-orange-300 hover:text-orange-600 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {userEmail ? (
            <>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:border-orange-300 hover:text-orange-600 transition-colors"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              {(role === 'admin' || role === 'instructor') && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
                >
                  <ShieldCheck className="h-4 w-4 text-orange-400" />
                  {role === 'admin' ? 'Admin' : 'Instructor'}
                </Link>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                title={userEmail ? `Sign out (${userEmail})` : 'Sign out'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-600 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/#calculator"
                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 transition-colors"
              >
                <BookOpen className="h-4 w-4" />
                Enrol Now
              </Link>
            </>
          )}
        </div>

        {/* Mobile controls */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light and dark mode"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-slate-700"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded-lg p-2 text-slate-700 hover:bg-stone-200/60"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-3">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-orange-600"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-stone-100 flex flex-col gap-2">
            {userEmail ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center rounded-lg border border-stone-200 py-2.5 text-sm font-semibold text-slate-800"
                >
                  Learner Dashboard
                </Link>
                {(role === 'admin' || role === 'instructor') && (
                  <Link
                    href="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="w-full text-center rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white"
                  >
                    Staff Console
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 py-2.5 text-sm font-semibold text-rose-600"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out ({userEmail})
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center rounded-lg border border-stone-200 py-2.5 text-sm font-semibold text-slate-800"
                >
                  Sign in
                </Link>
                <Link
                  href="/#calculator"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center rounded-lg bg-orange-600 py-2.5 text-sm font-semibold text-white"
                >
                  Enrol Now
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
