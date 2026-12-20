'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Bookmark, Captions, Check, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export interface VideoBookmark {
  seconds: number;
  label: string;
  createdAt: string;
}

interface CourseVideoPlayerProps {
  videoUrl: string;
  initialPositionSeconds?: number;
  bookmarks?: VideoBookmark[];
  showTools?: boolean;
  onSaveProgress?: (payload: {
    isCompleted?: boolean;
    resumePositionSeconds?: number;
    bookmarks?: VideoBookmark[];
  }) => Promise<void> | void;
}

export function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace('/', '') || null;
    }
    if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/embed/')) {
        return u.pathname.split('/embed/')[1]?.split('/')[0] || null;
      }
      return u.searchParams.get('v');
    }
  } catch {
    return null;
  }
  return null;
}

interface YTPlayerInstance {
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  loadModule?: (module: string) => void;
  unloadModule?: (module: string) => void;
  setOption?: (module: string, option: string, value: unknown) => void;
  destroy: () => void;
}

function formatVideoTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

export function CourseVideoPlayer({
  videoUrl,
  initialPositionSeconds = 0,
  bookmarks = [],
  showTools = true,
  onSaveProgress,
}: CourseVideoPlayerProps) {
  const youtubeId = extractYouTubeId(videoUrl);
  const playerContainerId = useId().replace(/:/g, '_');

  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);

  const [playbackRate, setPlaybackRate] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const [pendingDeleteIdx, setPendingDeleteIdx] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [savingBookmark, setSavingBookmark] = useState(false);

  // Load & control YouTube IFrame Player API when videoUrl is a YouTube link
  useEffect(() => {
    if (!youtubeId) return;
    let active = true;

    const initPlayer = () => {
      if (!active) return;
      const YT = (
        window as unknown as {
          YT?: {
            Player: new (
              id: string,
              opts: Record<string, unknown>
            ) => YTPlayerInstance;
            PlayerState?: { ENDED: number; PAUSED: number };
          };
        }
      ).YT;
      if (!YT?.Player) return;

      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = new YT.Player(playerContainerId, {
        videoId: youtubeId,
        playerVars: {
          start: Math.floor(initialPositionSeconds),
          rel: 0,
          modestbranding: 1,
          cc_load_policy: captionsOn ? 1 : 0,
        },
        events: {
          onReady: (e: { target: YTPlayerInstance }) => {
            e.target.setPlaybackRate(playbackRate);
          },
          onStateChange: (e: { data: number; target: YTPlayerInstance }) => {
            const state = YT.PlayerState;
            if (!state || !onSaveProgress) return;
            if (e.data === state.PAUSED) {
              onSaveProgress({
                resumePositionSeconds: Math.floor(e.target.getCurrentTime()),
              });
            } else if (e.data === state.ENDED) {
              onSaveProgress({ isCompleted: true, resumePositionSeconds: 0 });
            }
          },
        },
      });
    };

    if (
      typeof window !== 'undefined' &&
      (window as unknown as { YT?: { Player?: unknown } }).YT?.Player
    ) {
      initPlayer();
    } else {
      const existingScript = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
      const prevReady = (window as unknown as { onYouTubeIframeAPIReady?: () => void })
        .onYouTubeIframeAPIReady;
      (window as unknown as { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady =
        () => {
          prevReady?.();
          initPlayer();
        };
    }

    return () => {
      active = false;
      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = null;
    };
  }, [youtubeId, playerContainerId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Restore saved MP4 resume point
  useEffect(() => {
    if (!youtubeId && htmlVideoRef.current && initialPositionSeconds > 0) {
      htmlVideoRef.current.currentTime = initialPositionSeconds;
    }
  }, [youtubeId, initialPositionSeconds]);

  function handleSpeedChange(rate: number) {
    setPlaybackRate(rate);
    if (youtubeId && ytPlayerRef.current) {
      ytPlayerRef.current.setPlaybackRate(rate);
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.playbackRate = rate;
    }
  }

  function handleSeek(seconds: number) {
    if (youtubeId && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(seconds, true);
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = seconds;
    }
  }

  function handleToggleCaptions() {
    const next = !captionsOn;
    setCaptionsOn(next);
    if (youtubeId && ytPlayerRef.current) {
      const p = ytPlayerRef.current;
      if (next) {
        p.loadModule?.('captions');
        p.setOption?.('captions', 'track', { languageCode: 'en' });
      } else {
        p.setOption?.('captions', 'track', {});
        p.unloadModule?.('captions');
      }
    } else if (htmlVideoRef.current) {
      const tracks = htmlVideoRef.current.textTracks;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].mode = next ? 'showing' : 'hidden';
      }
    }
  }

  async function handleAddBookmark() {
    if (!onSaveProgress || savingBookmark) return;
    setSavingBookmark(true);
    try {
      const currentSeconds = youtubeId
        ? Math.floor(ytPlayerRef.current?.getCurrentTime?.() || 0)
        : Math.floor(htmlVideoRef.current?.currentTime || 0);

      const next: VideoBookmark[] = [
        ...bookmarks,
        {
          seconds: currentSeconds,
          label: bookmarkLabel.trim() || `Bookmark at ${formatVideoTime(currentSeconds)}`,
          createdAt: new Date().toISOString(),
        },
      ];
      setBookmarkLabel('');
      await onSaveProgress({ bookmarks: next });
      toast.success('Bookmark saved.');
    } finally {
      setSavingBookmark(false);
    }
  }

  async function handleSaveEditBookmark(index: number) {
    if (!onSaveProgress) return;
    const trimmed = editingText.trim();
    if (!trimmed) return;
    const next = bookmarks.map((bm, i) =>
      i === index ? { ...bm, label: trimmed } : bm
    );
    setEditingIdx(null);
    setEditingText('');
    await onSaveProgress({ bookmarks: next });
    toast.success('Bookmark updated.');
  }

  async function handleConfirmDeleteBookmark() {
    if (!onSaveProgress || pendingDeleteIdx === null) return;
    setDeleting(true);
    try {
      const next = bookmarks.filter((_, i) => i !== pendingDeleteIdx);
      if (editingIdx === pendingDeleteIdx) {
        setEditingIdx(null);
        setEditingText('');
      }
      await onSaveProgress({ bookmarks: next });
      setPendingDeleteIdx(null);
      toast.success('Bookmark deleted.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3">
      {youtubeId ? (
        <div className="w-full overflow-hidden rounded-2xl bg-slate-950 aspect-video">
          <div id={playerContainerId} className="w-full h-full" />
        </div>
      ) : (
        <video
          ref={htmlVideoRef}
          controls
          playsInline
          preload="metadata"
          className="w-full rounded-2xl bg-slate-950 aspect-video"
          src={videoUrl}
          onPause={(e) =>
            onSaveProgress?.({
              resumePositionSeconds: Math.floor(e.currentTarget.currentTime),
            })
          }
          onEnded={() =>
            onSaveProgress?.({ isCompleted: true, resumePositionSeconds: 0 })
          }
        />
      )}

      {showTools && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600 mr-1">Speed:</span>
              {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => handleSpeedChange(rate)}
                  className={`rounded-lg px-2 py-1 text-xs font-mono font-bold cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-stone-200 text-slate-700'
                  }`}
                >
                  {rate}x
                </button>
              ))}
              <button
                type="button"
                onClick={handleToggleCaptions}
                className={`ml-1.5 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  captionsOn
                    ? 'bg-orange-600 text-white'
                    : 'bg-white border border-stone-200 text-slate-700'
                }`}
              >
                <Captions className="h-3.5 w-3.5" />
                CC
              </button>
            </div>

            {onSaveProgress && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  value={bookmarkLabel}
                  onChange={(e) => setBookmarkLabel(e.target.value)}
                  placeholder="Bookmark note..."
                  className="flex-1 min-w-0 sm:w-44 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingBookmark}
                  onClick={handleAddBookmark}
                  className="inline-flex items-center gap-1.5 shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {savingBookmark ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bookmark className="h-3.5 w-3.5" />
                  )}
                  {savingBookmark ? 'Saving...' : 'Save'}
                </button>
              </div>
            )}
          </div>

          {bookmarks.length > 0 && (
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Saved Bookmarks ({bookmarks.length})
              </div>
              <div className="max-h-44 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {bookmarks.map((bm, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-lg bg-orange-50 border border-orange-200 px-3 py-1.5 text-xs font-medium text-orange-900 min-w-0"
                  >
                    {editingIdx === i ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveEditBookmark(i);
                            if (e.key === 'Escape') setEditingIdx(null);
                          }}
                          className="flex-1 min-w-0 rounded border border-orange-300 bg-white px-2 py-0.5 text-xs text-slate-900 focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditBookmark(i)}
                          aria-label="Save bookmark"
                          className="text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIdx(null)}
                          aria-label="Cancel edit"
                          className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSeek(bm.seconds)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-orange-700 cursor-pointer"
                        >
                          <span className="font-mono font-bold text-orange-700 shrink-0">
                            {formatVideoTime(bm.seconds)}
                          </span>
                          <span className="truncate">{bm.label}</span>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-orange-700/80 hidden sm:inline">
                            {bm.createdAt
                              ? new Date(bm.createdAt).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })
                              : ''}
                          </span>
                          {onSaveProgress && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingIdx(i);
                                  setEditingText(bm.label);
                                }}
                                aria-label="Edit bookmark"
                                className="text-orange-700/70 hover:text-orange-900 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteIdx(i)}
                                aria-label="Delete bookmark"
                                className="text-rose-600/70 hover:text-rose-800 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={pendingDeleteIdx !== null}
        title="Delete bookmark note?"
        description={
          pendingDeleteIdx !== null && bookmarks[pendingDeleteIdx]
            ? `Remove "${bookmarks[pendingDeleteIdx].label}" at ${formatVideoTime(
                bookmarks[pendingDeleteIdx].seconds
              )}? This action cannot be undone.`
            : 'This action cannot be undone.'
        }
        confirmLabel="Delete Bookmark"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDeleteBookmark}
        onCancel={() => setPendingDeleteIdx(null)}
      />
    </div>
  );
}
