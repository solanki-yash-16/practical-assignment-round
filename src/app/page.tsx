import Link from 'next/link';
import {
  Code2,
  BrainCircuit,
  Palette,
  Compass,
  CloudCog,
  Briefcase,
  ArrowRight,
  CheckCircle2,
  Award,
  PlayCircle,
} from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { PriceCalculator } from '@/components/PriceCalculator';
import { ProjectShowcase } from '@/components/ProjectShowcase';
import type { Cohort, Course, LearnerProject, Track } from '@/types/database';

export const dynamic = 'force-dynamic';

const TRACK_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Code2,
  BrainCircuit,
  Palette,
  Compass,
  CloudCog,
  Briefcase,
};

export default async function HomePage() {
  let tracks: Track[] = [];
  let courses: Course[] = [];
  let cohorts: Cohort[] = [];
  let projects: LearnerProject[] = [];
  let publicCoupons: Array<{
    code: string;
    discount_type: 'percent' | 'fixed';
    discount_value: number;
  }> = [];
  let envMissing = false;

  try {
    const supabase = await createServerSupabaseClient();
    const admin = createAdminSupabaseClient();
    const [tracksRes, coursesRes, cohortsRes, projectsRes, couponsRes] = await Promise.all([
      supabase.from('tracks').select('*').eq('is_active', true).order('sort_order'),
      supabase.from('courses').select('*').eq('is_published', true),
      supabase.from('cohorts').select('*').order('start_date'),
      supabase.from('learner_projects').select('*'),
      admin
        .from('coupons')
        .select('code, discount_type, discount_value, expires_at, max_uses, times_used')
        .eq('is_active', true)
        .eq('is_single_use', false)
        .limit(12),
    ]);
    if (tracksRes.error) {
      envMissing = true;
    }
    tracks = (tracksRes.data || []) as Track[];
    courses = (coursesRes.data || []) as Course[];
    cohorts = (cohortsRes.data || []) as Cohort[];
    projects = (projectsRes.data || []) as LearnerProject[];
    const now = new Date();
    publicCoupons = ((couponsRes.data || []) as Array<{
      code: string;
      discount_type: 'percent' | 'fixed';
      discount_value: number;
      expires_at: string | null;
      max_uses: number | null;
      times_used: number;
    }>)
      .filter(
        (c) =>
          (!c.expires_at || new Date(c.expires_at) > now) &&
          (c.max_uses === null || c.times_used < c.max_uses)
      )
      .slice(0, 6)
      .map(({ code, discount_type, discount_value }) => ({
        code,
        discount_type,
        discount_value,
      }));
  } catch {
    envMissing = true;
  }

  return (
    <div className="pb-16">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-stone-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-orange-700">
              <span>6 Career Tracks</span>
              <span className="h-1 w-1 rounded-full bg-orange-400" />
              <span>Live Cohorts &amp; Self-Paced</span>
              <span className="h-1 w-1 rounded-full bg-orange-400" />
              <span>Verifiable Credentials</span>
            </div>
            <h1 className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.08]">
              Six learning tracks.{' '}
              <span className="text-orange-600">One owned platform.</span>
            </h1>
            <p className="mt-5 text-lg text-slate-600 leading-relaxed max-w-2xl">
              Master full-stack engineering, AI systems, product design, or cloud infrastructure
              through live cohort sprints, auto-graded checkpoints, versioned capstone feedback,
              and tamper-evident certificates.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#tracks"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-orange-700 transition-colors"
              >
                Explore 6 Tracks
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#calculator"
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 hover:border-slate-400 transition-colors"
              >
                Calculate Instant Price
              </a>
              <Link
                href="/verify"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-orange-600 px-2 py-2"
              >
                <Award className="h-4 w-4" />
                Verify a Certificate
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 gap-4 pt-8 border-t border-stone-100 text-xs font-medium text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Per-enrolment pricing (no subscriptions)
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Resume across devices seamlessly
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Versioned v1/v2 assignment reviews
              </div>
            </div>
          </div>
        </div>
      </section>

      {envMissing && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
            <strong>Supabase not yet connected:</strong> Add{' '}
            <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,
            and <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>.env.local</code> and run{' '}
            <code>supabase/schema.sql</code> + <code>supabase/seed.sql</code>.
          </div>
        </div>
      )}

      {/* Track Hub: 6 Equal-Weight Tiles */}
      <section id="tracks" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
              The Track Hub
            </p>
            <h2 className="mt-1 text-3xl font-bold text-slate-900">
              Choose your specialization
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            Every track includes composable lessons, live or self-paced delivery, and sample lesson previews.
          </p>
        </div>

        {tracks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-slate-500">
            No learning tracks found. Run <code>supabase/seed.sql</code> to populate the 6 tracks.
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {tracks.map((track) => {
            const Icon = TRACK_ICONS[track.icon_name] || Code2;
            const trackCourseCount = courses.filter((c) => c.track_id === track.id).length;
            return (
              <Link
                key={track.id}
                href={`/tracks/${track.slug}`}
                className="group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm hover:shadow-md hover:border-orange-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm"
                      style={{ backgroundColor: track.accent_color }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      {trackCourseCount} {trackCourseCount === 1 ? 'Program' : 'Programs'}
                    </span>
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-slate-900 group-hover:text-orange-600 transition-colors">
                    {track.name}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {track.tagline}
                  </p>
                  <div className="mt-3 space-y-1">
                    {courses
                      .filter((c) => c.track_id === track.id)
                      .map((c) => (
                        <div
                          key={c.id}
                          className="text-xs font-medium text-slate-700 truncate flex items-center gap-1.5"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-orange-500 shrink-0" />
                          {c.title}
                        </div>
                      ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-stone-100 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5 text-orange-600">
                    <PlayCircle className="h-4 w-4" />
                    Preview sample lesson
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:translate-x-1 group-hover:text-orange-600 transition-all" />
                </div>
              </Link>
            );
          })}
        </div>
        )}
      </section>

      {/* Live Price Calculator */}
      <section id="calculator" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20">
        <div className="mb-10">
          <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
            Pricing Engine
          </p>
          <h2 className="mt-1 text-3xl font-bold text-slate-900">
            Live Enrolment &amp; Seat Calculator
          </h2>
        </div>
        <PriceCalculator
          tracks={tracks}
          courses={courses}
          cohorts={cohorts}
          publicCoupons={publicCoupons}
        />
      </section>

      {/* Learner Project Showcase */}
      <section id="showcase" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
            Proof of Work
          </p>
          <h2 className="mt-1 text-3xl font-bold text-slate-900">
            Learner Project Showcase
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Real production capstones shipped by PT Learn graduates across all six tracks.
          </p>
        </div>
        <ProjectShowcase tracks={tracks} projects={projects} />
      </section>
    </div>
  );
}
