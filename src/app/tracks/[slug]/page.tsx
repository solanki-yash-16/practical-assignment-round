import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  PlayCircle,
  BookOpen,
  Users,
} from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { formatDateDDMMYYYY } from '@/lib/date';
import { PriceCalculator } from '@/components/PriceCalculator';
import { CourseVideoPlayer } from '@/components/CourseVideoPlayer';
import { formatInr } from '@/lib/pricing';
import type { Cohort, ContentBlock, Course, Track } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function TrackDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();

  const [{ data: allTracks }, { data: track }] = await Promise.all([
    supabase.from('tracks').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('tracks').select('*').eq('slug', slug).maybeSingle(),
  ]);

  if (!track) notFound();

  const admin = createAdminSupabaseClient();
  const [{ data: courses }, { data: allCourses }, { data: cohorts }, { data: allModules }, { data: couponsData }] =
    await Promise.all([
      supabase.from('courses').select('*').eq('track_id', track.id).eq('is_published', true),
      supabase.from('courses').select('*').eq('is_published', true),
      supabase.from('cohorts').select('*').eq('is_archived', false).order('start_date'),
      supabase
        .from('modules')
        .select('id, course_id, title, sort_order, module_blocks(sort_order, content_blocks:content_blocks!module_blocks_block_id_fkey(*))')
        .order('sort_order'),
      admin
        .from('coupons')
        .select('code, discount_type, discount_value, expires_at, max_uses, times_used')
        .eq('is_active', true)
        .eq('is_single_use', false)
        .limit(12),
    ]);

  const trackCourses = (courses || []) as Course[];
  const typedCohorts = (cohorts || []) as Cohort[];

  // Extract track-specific sample preview blocks (video + reading) from this track's own courses
  const trackCourseIds = new Set(trackCourses.map((c) => c.id));
  const seenSampleIds = new Set<string>();
  const samples: ContentBlock[] = [];
  for (const mod of allModules || []) {
    if (!trackCourseIds.has(mod.course_id)) continue;
    const mbs = (mod.module_blocks || []) as Array<{
      sort_order: number;
      content_blocks: ContentBlock | ContentBlock[] | null;
    }>;
    for (const mb of mbs.sort((a, b) => a.sort_order - b.sort_order)) {
      const cb = Array.isArray(mb.content_blocks)
        ? mb.content_blocks[0]
        : mb.content_blocks;
      if (cb && cb.is_sample_preview && !seenSampleIds.has(cb.id)) {
        seenSampleIds.add(cb.id);
        samples.push(cb);
      }
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-14">
      <div>
        <Link
          href="/#tracks"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-orange-600"
        >
          <ArrowLeft className="h-4 w-4" />
          All 6 Tracks
        </Link>

        <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-5 sm:p-10 shadow-sm">
          <span
            className="inline-flex rounded-full px-3 py-1 text-xs font-bold text-white"
            style={{ backgroundColor: track.accent_color }}
          >
            {track.name} Track
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold text-slate-900">
            {track.tagline}
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-3xl leading-relaxed">
            {track.description}
          </p>
        </div>
      </div>

      {/* Courses & Upcoming Cohorts */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold text-slate-900">
          Programs &amp; Upcoming Cohorts
        </h2>
        {trackCourses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-slate-500">
            No published programs found in this track yet.
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {trackCourses.map((course) => {
            const courseCohorts = typedCohorts.filter((c) => c.course_id === course.id);
            return (
              <div
                key={course.id}
                className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-full bg-orange-50 px-2.5 py-1 font-semibold text-orange-700">
                      {course.level}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                      <Clock className="h-3.5 w-3.5" />
                      {course.duration_weeks} weeks
                    </span>
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-900">{course.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{course.subtitle}</p>

                  <ul className="mt-4 space-y-2">
                    {(course.outcomes || []).map((o) => (
                      <li key={o} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Full Curriculum Syllabus */}
                  {(() => {
                    const courseMods = (allModules || []).filter((m) => m.course_id === course.id);
                    if (courseMods.length === 0) return null;
                    return (
                      <div className="mt-5 space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Curriculum Syllabus
                        </div>
                        {courseMods.map((mod) => {
                          const blocks = ((mod.module_blocks || []) as Array<{
                            sort_order: number;
                            content_blocks:
                              | { id: string; title: string; type: string; duration_minutes: number; is_sample_preview: boolean }
                              | { id: string; title: string; type: string; duration_minutes: number; is_sample_preview: boolean }[]
                              | null;
                          }>)
                            .sort((a, b) => a.sort_order - b.sort_order)
                            .map((mb) =>
                              Array.isArray(mb.content_blocks)
                                ? mb.content_blocks[0]
                                : mb.content_blocks
                            )
                            .filter(Boolean);
                          return (
                            <div
                              key={mod.id}
                              className="rounded-xl border border-stone-200 bg-stone-50/60 p-3"
                            >
                              <div className="text-xs font-bold text-slate-900">{mod.title}</div>
                              <ul className="mt-1.5 space-y-1">
                                {blocks.map((b) =>
                                  b ? (
                                    <li
                                      key={b.id}
                                      className="flex items-center justify-between text-[11px] text-slate-600"
                                    >
                                      <span className="truncate pr-2">
                                        • {b.title}
                                      </span>
                                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                        {b.type} · {b.duration_minutes}m
                                      </span>
                                    </li>
                                  ) : null
                                )}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {courseCohorts.length > 0 && (
                    <div className="mt-5 rounded-xl bg-stone-50 border border-stone-200 p-3.5 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Next Cohort Intake
                      </div>
                      {courseCohorts.slice(0, 2).map((ch) => (
                        <div
                          key={ch.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700"
                        >
                          <span className="font-semibold flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-orange-600" />
                            {ch.name} ({formatDateDDMMYYYY(ch.start_date)})
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Users className="h-3.5 w-3.5" />
                            {ch.seat_cap - ch.seats_taken} seats left
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-stone-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 block">Starting from</span>
                    <span className="text-lg font-extrabold text-slate-900">
                      {formatInr(
                        Math.round(
                          course.base_price_inr * (1 - course.self_paced_discount_pct / 100)
                        )
                      )}
                    </span>
                    <span className="text-xs text-slate-400 ml-1">self-paced</span>
                  </div>
                  <a
                    href="#track-calculator"
                    className="rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-orange-700 transition-colors"
                  >
                    Configure &amp; Enrol
                  </a>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Public Sample Lesson Preview */}
      {samples.length > 0 && (
        <section className="space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
              Free Sample Lessons
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">
              Preview before you enrol
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {samples.map((block) => (
              <div
                key={block.id}
                className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-slate-700 uppercase">
                    {block.type === 'video' ? (
                      <PlayCircle className="h-3.5 w-3.5 text-orange-600" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5 text-orange-600" />
                    )}
                    {block.type} preview
                  </span>
                  {block.type !== 'video' && (
                    <span className="text-xs text-slate-500">{block.duration_minutes} min</span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-900">{block.title}</h3>
                {block.type === 'video' && block.video_url && (
                  <CourseVideoPlayer videoUrl={block.video_url} showTools={false} />
                )}
                {block.body_markdown && (
                  <div className="text-sm text-slate-600 space-y-2 leading-relaxed">
                    {block.body_markdown.split('\n').map((line, i) => {
                      if (line.startsWith('### ')) {
                        return (
                          <h4 key={i} className="text-sm font-bold text-slate-900 pt-1">
                            {line.replace('### ', '')}
                          </h4>
                        );
                      }
                      if (!line.trim()) return null;
                      return (
                        <p key={i}>
                          {line.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`(.*?)`/g, '$1')}
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Embedded Track Price Calculator */}
      <section id="track-calculator" className="pt-4">
        <PriceCalculator
          tracks={(allTracks || []) as Track[]}
          courses={(allCourses || []) as Course[]}
          cohorts={typedCohorts}
          initialTrackSlug={track.slug}
          publicCoupons={((couponsData || []) as Array<{
            code: string;
            discount_type: 'percent' | 'fixed';
            discount_value: number;
            expires_at: string | null;
            max_uses: number | null;
            times_used: number;
          }>)
            .filter(
              (c) =>
                (!c.expires_at || new Date(c.expires_at) > new Date()) &&
                (c.max_uses === null || c.times_used < c.max_uses)
            )
            .slice(0, 6)
            .map(({ code, discount_type, discount_value }) => ({
              code,
              discount_type,
              discount_value,
            }))}
        />
      </section>
    </div>
  );
}
