'use client';

import { useState } from 'react';
import { Code2, ExternalLink } from 'lucide-react';
import type { LearnerProject, Track } from '@/types/database';

interface ProjectShowcaseProps {
  tracks: Track[];
  projects: LearnerProject[];
}

export function ProjectShowcase({ tracks, projects }: ProjectShowcaseProps) {
  const [activeTrackId, setActiveTrackId] = useState<string>('all');

  const filtered =
    activeTrackId === 'all'
      ? projects
      : projects.filter((p) => p.track_id === activeTrackId);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-8">
        <button
          type="button"
          onClick={() => setActiveTrackId('all')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTrackId === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-stone-200 text-slate-600 hover:border-stone-300'
          }`}
        >
          All Tracks
        </button>
        {tracks.map((track) => (
          <button
            key={track.id}
            type="button"
            onClick={() => setActiveTrackId(track.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTrackId === track.id
                ? 'bg-orange-600 text-white'
                : 'bg-white border border-stone-200 text-slate-600 hover:border-stone-300'
            }`}
          >
            {track.name}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-slate-500">
          No learner projects found for this track yet.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((project) => {
          const track = tracks.find((t) => t.id === project.track_id);
          return (
            <div
              key={project.id}
              className="group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm hover:shadow-md hover:border-orange-200 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs mb-3">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold"
                    style={{
                      backgroundColor: `${track?.accent_color || '#EA580C'}15`,
                      color: track?.accent_color || '#EA580C',
                    }}
                  >
                    {track?.name || 'Track'}
                  </span>
                  <span className="font-mono text-slate-400">
                    {project.cohort_label}
                  </span>
                </div>
                <h4 className="text-lg font-bold text-slate-900 group-hover:text-orange-600 transition-colors">
                  {project.title}
                </h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {project.summary}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {project.learner_name}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {project.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-0.5 rounded bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                      >
                        <Code2 className="h-2.5 w-2.5" />
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                {project.demo_url && (
                  <a
                    href={project.demo_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-slate-400 hover:text-orange-600"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
