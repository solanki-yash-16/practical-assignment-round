'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Bookmark, Captions } from 'lucide-react';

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
  destroy: () => void;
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
  }, [youtubeId, playerContainerId, captionsOn]); // eslint-disable-line react-hooks/exhaustive-deps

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

  async function handleAddBookmark() {
    if (!onSaveProgress) return;
    const currentSeconds = youtubeId
      ? Math.floor(ytPlayerRef.current?.getCurrentTime?.() || 0)
      : Math.floor(htmlVideoRef.current?.currentTime || 0);

    const next: VideoBookmark[] = [
      ...bookmarks,
      {
        seconds: currentSeconds,
        label: bookmarkLabel.trim() || `Bookmark at ${currentSeconds}s`,
        createdAt: new Date().toISOString(),
      },
    ];
    setBookmarkLabel('');
    await onSaveProgress({ bookmarks: next });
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
                onClick={() => setCaptionsOn(!captionsOn)}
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
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={bookmarkLabel}
                  onChange={(e) => setBookmarkLabel(e.target.value)}
                  placeholder="Bookmark note..."
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddBookmark}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white cursor-pointer"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
            )}
          </div>

          {bookmarks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {bookmarks.map((bm, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSeek(bm.seconds)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-xs font-medium text-orange-800 hover:bg-orange-100 cursor-pointer"
                >
                  <span className="font-mono font-bold">{bm.seconds}s</span>
                  {bm.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
