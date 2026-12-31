import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  AlertCircle,
  Check,
  Maximize,
  Minimize,
  Pause,
  Play,
  RectangleHorizontal,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { VideoRecord, WatchProgressEntry } from '../../lib/parser.d.mts';
import {
  computeSeekTarget,
  DEFAULT_SKIP_PRESETS,
  formatSkipDelta,
  formatTimecode,
  sanitizeSkipPresets,
} from '../../lib/playback.mjs';
import { matchSubtitleTracks, srtToVtt } from '../../lib/subtitles.mjs';
import type { CopyDictionary } from '../i18n/copy.ts';
import { isTauriRuntime, readSubtitleFile } from '../services/bridge.ts';

interface KinoPlayerProps {
  video: VideoRecord;
  savedProgress?: WatchProgressEntry;
  skipPresets: number[];
  onUpdateSkipPresets: (next: number[]) => void;
  hasPrev: boolean;
  hasNext: boolean;
  nextVideo: VideoRecord | null;
  autoNext: boolean;
  isTheater: boolean;
  onToggleTheater: () => void;
  isFullscreen: boolean;
  onFullscreenChange: (fs: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
  onRecordProgress: (videoId: string, currentTime: number, duration: number, force?: boolean) => void;
  onBackToLibrary: () => void;
  t: CopyDictionary;
}

type ActivePopover = 'speed' | 'subtitles' | 'skip' | null;

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function KinoPlayer({
  video,
  savedProgress,
  skipPresets,
  onUpdateSkipPresets,
  hasPrev,
  hasNext,
  nextVideo,
  autoNext,
  isTheater,
  onToggleTheater,
  isFullscreen,
  onFullscreenChange,
  onPrev,
  onNext,
  onRecordProgress,
  onBackToLibrary,
  t,
}: KinoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const initialSeekDoneRef = useRef<string | null>(null);
  const isScrubbingRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('kino_volume'));
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [hudBadge, setHudBadge] = useState<string | null>(null);
  const [hoverTime, setHoverTime] = useState<{ ratio: number; sec: number } | null>(null);
  const [playbackError, setPlaybackError] = useState(false);

  // External subtitles (.srt / .vtt)
  const subtitleTracks = useMemo(
    () => matchSubtitleTracks(video.filePath, video.subtitlePaths),
    [video.filePath, video.subtitlePaths]
  );
  const [selectedSubPath, setSelectedSubPath] = useState<string | null>(null);
  const [activeSubBlobUrl, setActiveSubBlobUrl] = useState<string | null>(null);

  // Auto-Next 5-second countdown
  const [autoNextSeconds, setAutoNextSeconds] = useState<number | null>(null);

  // Custom Skip Presets editor draft
  const [newSkipInput, setNewSkipInput] = useState('');

  const normalizedPresets = useMemo(() => sanitizeSkipPresets(skipPresets), [skipPresets]);
  const primaryOpSkip = useMemo(() => {
    const positives = normalizedPresets.filter((n) => n > 0);
    return positives.length > 0 ? positives[positives.length - 1] : 85;
  }, [normalizedPresets]);

  const flashHud = useCallback((label: string) => {
    setHudBadge(label);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudBadge(null), 1100);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!isScrubbingRef.current) {
        setControlsVisible(false);
      }
    }, 2600);
  }, []);

  // Reset transient state when switching video
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setPlaybackError(false);
    setAutoNextSeconds(null);
    setActivePopover(null);
    initialSeekDoneRef.current = null;

    // Auto-select default external subtitle if sibling .srt/.vtt exists
    const defaultTrack = subtitleTracks.find((tr) => tr.isDefault) || null;
    setSelectedSubPath(defaultTrack ? defaultTrack.path : null);
  }, [video.id, subtitleTracks]);

  // Load & convert selected .srt/.vtt subtitle to Blob WebVTT URL
  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!selectedSubPath) {
      setActiveSubBlobUrl(null);
      return;
    }

    readSubtitleFile(selectedSubPath)
      .then((raw) => {
        if (!active || !raw) return;
        const vtt = srtToVtt(raw);
        const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
        createdUrl = URL.createObjectURL(blob);
        setActiveSubBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setActiveSubBlobUrl(null);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [selectedSubPath]);

  // Ensure textTrack mode activates cleanly when track URL changes
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const syncTrack = () => {
      for (let i = 0; i < el.textTracks.length; i++) {
        el.textTracks[i].mode = activeSubBlobUrl ? 'showing' : 'disabled';
      }
    };
    syncTrack();
    const timer = window.setTimeout(syncTrack, 120);
    return () => window.clearTimeout(timer);
  }, [activeSubBlobUrl]);

  // Keep video element synced with volume, mute, and playbackRate
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted = muted;
    el.playbackRate = playbackRate;
    try {
      localStorage.setItem('kino_volume', String(volume));
    } catch {
      // ignore
    }
  }, [volume, muted, playbackRate, video.id]);

  // Auto-Next 5-second countdown ticker
  useEffect(() => {
    if (autoNextSeconds === null) return;
    if (autoNextSeconds <= 0) {
      setAutoNextSeconds(null);
      onNext();
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoNextSeconds((s) => (s === null ? null : s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoNextSeconds, onNext]);

  // Flush final watch progress when unmounting or switching video
  useEffect(() => {
    const videoId = video.id;
    return () => {
      const el = videoRef.current;
      if (el && Number.isFinite(el.duration) && el.duration > 0) {
        onRecordProgress(videoId, el.currentTime, el.duration, true);
      }
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    };
  }, [video.id, onRecordProgress]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    setAutoNextSeconds(null);
    if (el.paused || el.ended) {
      el.play().catch(() => {});
      flashHud(t.player.play.split(' ')[0]);
    } else {
      el.pause();
      flashHud(t.player.pause.split(' ')[0]);
    }
    revealControls();
  }, [flashHud, revealControls, t.player.pause, t.player.play]);

  const seekBy = useCallback(
    (delta: number, customLabel?: string) => {
      const el = videoRef.current;
      if (!el) return;
      const target = computeSeekTarget(el.currentTime, el.duration || duration, delta);
      el.currentTime = target;
      setCurrentTime(target);
      setAutoNextSeconds(null);
      flashHud(customLabel || formatSkipDelta(delta));
      revealControls();
    },
    [duration, flashHud, revealControls]
  );

  const seekToRatio = useCallback(
    (ratio: number) => {
      const el = videoRef.current;
      const total = el?.duration || duration;
      if (!el || !Number.isFinite(total) || total <= 0) return;
      const clamped = Math.max(0, Math.min(1, ratio));
      const nextTime = clamped * total;
      el.currentTime = nextTime;
      setCurrentTime(nextTime);
      setAutoNextSeconds(null);
    },
    [duration]
  );

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    if (isTauriRuntime()) {
      try {
        await getCurrentWindow().setFullscreen(next);
        onFullscreenChange(next);
        return;
      } catch {
        // Fallback to DOM fullscreen if window call rejected
      }
    }

    try {
      if (next) {
        await containerRef.current?.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
      onFullscreenChange(next);
    } catch {
      onFullscreenChange(false);
    }
  }, [isFullscreen, onFullscreenChange]);

  // Keep browser fullscreen exit synced (e.g. Esc in browser preview)
  useEffect(() => {
    if (isTauriRuntime()) return;
    const onFsChange = () => {
      onFullscreenChange(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [onFullscreenChange]);

  // Keyboard shortcuts for cinema-grade control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'Escape') {
        if (activePopover) {
          setActivePopover(null);
          return;
        }
        if (isFullscreen) {
          e.preventDefault();
          toggleFullscreen();
          return;
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (e.code === 'Space' || lower === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekBy(5);
      } else if (lower === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (lower === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (lower === 's') {
        e.preventDefault();
        seekBy(primaryOpSkip, t.player.skipOpLabel(primaryOpSkip));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMuted(false);
        setVolume((v) => {
          const next = Math.min(1, Number((v + 0.05).toFixed(2)));
          flashHud(`${Math.round(next * 100)}%`);
          return next;
        });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => {
          const next = Math.max(0, Number((v - 0.05).toFixed(2)));
          flashHud(`${Math.round(next * 100)}%`);
          return next;
        });
      } else if (lower === 'm') {
        e.preventDefault();
        setMuted((m) => {
          flashHud(!m ? t.player.mute.split(' ')[0] : t.player.unmute.split(' ')[0]);
          return !m;
        });
      } else if (lower === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (lower === 't' && !isFullscreen) {
        e.preventDefault();
        onToggleTheater();
      } else if (e.shiftKey && lower === 'n' && hasNext) {
        e.preventDefault();
        onNext();
      } else if (e.shiftKey && lower === 'p' && hasPrev) {
        e.preventDefault();
        onPrev();
      } else if (/^[0-9]$/.test(e.key) && duration > 0) {
        e.preventDefault();
        const pct = Number(e.key) / 10;
        seekToRatio(pct);
        flashHud(`${Number(e.key) * 10}%`);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePopover,
    duration,
    flashHud,
    hasNext,
    hasPrev,
    isFullscreen,
    onNext,
    onPrev,
    onToggleTheater,
    primaryOpSkip,
    seekBy,
    seekToRatio,
    t.player.mute,
    t.player.skipOpLabel,
    t.player.unmute,
    toggleFullscreen,
    togglePlay,
  ]);

  // Scrubber pointer drag handlers
  const getScrubberRatio = (clientX: number): number => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isScrubbingRef.current = true;
    setControlsVisible(true);
    seekToRatio(getScrubberRatio(e.clientX));
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ratio = getScrubberRatio(e.clientX);
    if (duration > 0) {
      setHoverTime({ ratio, sec: ratio * duration });
    }
    if (isScrubbingRef.current) {
      seekToRatio(ratio);
    }
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isScrubbingRef.current) {
      isScrubbingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (videoRef.current) {
        onRecordProgress(video.id, videoRef.current.currentTime, videoRef.current.duration, true);
      }
      revealControls();
    }
  };

  // Single click = Play/Pause, Double click = -10s / Fullscreen / +10s
  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activePopover) {
      setActivePopover(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);

    if (e.detail === 2) {
      if (clickTimerRef.current) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      if (relX < 0.3) {
        seekBy(-10);
      } else if (relX > 0.7) {
        seekBy(10);
      } else {
        toggleFullscreen();
      }
      return;
    }

    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      togglePlay();
      clickTimerRef.current = null;
    }, 185);
  };

  const handleAddSkipPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(newSkipInput.trim());
    if (!Number.isFinite(parsed) || parsed === 0) return;
    const updated = sanitizeSkipPresets([...normalizedPresets, parsed]);
    onUpdateSkipPresets(updated);
    setNewSkipInput('');
  };

  const handleRemoveSkipPreset = (val: number) => {
    const remaining = normalizedPresets.filter((item) => item !== val);
    onUpdateSkipPresets(remaining.length > 0 ? remaining : [...DEFAULT_SKIP_PRESETS]);
  };

  const playedPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const showOverlay = controlsVisible || !isPlaying || activePopover !== null || autoNextSeconds !== null;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => {
        if (isPlaying && !activePopover && !isScrubbingRef.current) {
          setControlsVisible(false);
        }
      }}
      className={`group relative select-none overflow-hidden bg-black ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen rounded-none'
          : isTheater
            ? 'aspect-video max-h-[82vh] w-full rounded-none border-b border-[var(--border-subtle)]'
            : 'aspect-video w-full rounded-2xl border border-[var(--border-subtle)]'
      } ${!showOverlay ? 'cursor-none' : ''}`}
    >
      {/* Pure Video Surface — NO browser controls attribute */}
      <video
        ref={videoRef}
        key={video.id}
        src={video.streamUrl}
        crossOrigin="anonymous"
        autoPlay
        playsInline
        className="h-full w-full bg-black object-contain"
        onPlay={() => {
          setIsPlaying(true);
          setAutoNextSeconds(null);
          revealControls();
        }}
        onPause={() => {
          setIsPlaying(false);
          setControlsVisible(true);
          const el = videoRef.current;
          if (el) onRecordProgress(video.id, el.currentTime, el.duration, true);
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const dur = Number.isFinite(el.duration) ? el.duration : 0;
          setDuration(dur);
          setPlaybackError(false);

          if (
            initialSeekDoneRef.current !== video.id &&
            savedProgress?.shouldResume &&
            dur > 15 &&
            savedProgress.position < dur - 8
          ) {
            initialSeekDoneRef.current = video.id;
            el.currentTime = savedProgress.position;
            setCurrentTime(savedProgress.position);
            flashHud(t.player.resumeNotice(formatTimecode(savedProgress.position)));
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (!isScrubbingRef.current) {
            setCurrentTime(el.currentTime);
          }
          if (el.buffered.length > 0) {
            setBufferedEnd(el.buffered.end(el.buffered.length - 1));
          }
          onRecordProgress(video.id, el.currentTime, el.duration, false);
        }}
        onEnded={(e) => {
          const el = e.currentTarget;
          setIsPlaying(false);
          setControlsVisible(true);
          onRecordProgress(video.id, el.duration, el.duration, true);
          if (autoNext && hasNext && nextVideo) {
            setAutoNextSeconds(5);
          }
        }}
        onError={() => {
          setPlaybackError(true);
          setIsPlaying(false);
          setControlsVisible(true);
        }}
      >
        {activeSubBlobUrl && (
          <track
            key={activeSubBlobUrl}
            kind="subtitles"
            src={activeSubBlobUrl}
            label="Subtitles"
            default
          />
        )}
      </video>

      {/* Click / Double-Click Gesture Catcher */}
      <div
        onClick={handleSurfaceClick}
        className="absolute inset-0 z-10"
      />

      {/* Top Gradient Title Strip (shown on hover / pause / fullscreen) */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-4 pt-3.5 pb-8 transition-opacity duration-200 ${
          showOverlay ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{video.cleanTitle}</p>
          <p className="truncate font-mono text-[11px] text-zinc-300/80">{video.folderName}</p>
        </div>

        {isFullscreen && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBackToLibrary();
            }}
            className="pointer-events-auto cursor-pointer rounded-lg border border-white/15 bg-black/70 px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-black"
          >
            {t.nav.backToLibrary}
          </button>
        )}
      </div>

      {/* Transient Center HUD Feedback Pill (Skip / Volume / Resume) */}
      {hudBadge && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/82 px-4 py-2 font-mono text-sm font-semibold text-white shadow-lg">
          {hudBadge}
        </div>
      )}

      {/* Playback Decode Error Fallback Card */}
      {playbackError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 p-6">
          <div className="max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-rose-400" />
            <h3 className="mt-3 text-sm font-semibold text-white">{t.player.playbackErrorTitle}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {t.player.playbackErrorBody}
            </p>
            <p className="mt-2 truncate font-mono text-[11px] text-[var(--text-muted)]">
              {video.fileName}
            </p>
          </div>
        </div>
      )}

      {/* Auto-Next Countdown Overlay */}
      {autoNextSeconds !== null && nextVideo && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[#141519] p-5 shadow-2xl">
            <p className="font-mono text-xs font-medium text-rose-400 tabular-nums">
              {t.player.autoNextTitle(autoNextSeconds)}
            </p>
            <p className="mt-1.5 line-clamp-2 text-sm font-semibold text-white">
              {nextVideo.cleanTitle}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)]">
              {nextVideo.folderName}
            </p>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAutoNextSeconds(null);
                  onNext();
                }}
                className="flex-1 cursor-pointer rounded-lg bg-[#E11D48] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                {t.player.playNow}
              </button>
              <button
                type="button"
                onClick={() => setAutoNextSeconds(null)}
                className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-white"
              >
                {t.player.cancelAutoNext}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls Dock (YouTube-grade custom bar, zero backdrop-blur) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/92 via-black/70 to-transparent px-3.5 pt-10 pb-3 transition-opacity duration-200 sm:px-4 ${
          showOverlay ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Settings Popovers anchored above control bar */}
        {activePopover === 'skip' && (
          <div className="mb-3 ml-auto w-full max-w-xs rounded-xl border border-[var(--border-strong)] bg-[#141519] p-3.5 text-xs shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{t.player.skipSettingsTitle}</span>
              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
              {t.player.skipSettingsHint}
            </p>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {normalizedPresets.map((sec) => (
                <span
                  key={sec}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-zinc-200"
                >
                  <span>{formatSkipDelta(sec)}</span>
                  {normalizedPresets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSkipPreset(sec)}
                      className="cursor-pointer text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>

            <form onSubmit={handleAddSkipPreset} className="mt-3 flex gap-1.5">
              <input
                type="number"
                step={1}
                min={-600}
                max={600}
                value={newSkipInput}
                onChange={(e) => setNewSkipInput(e.target.value)}
                placeholder={t.player.addSkipPlaceholder}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 cursor-pointer rounded-lg bg-[#F3F3F5] px-3 py-1.5 text-xs font-medium text-[#0F1012] hover:opacity-90"
              >
                {t.player.addSkipBtn}
              </button>
            </form>

            <button
              type="button"
              onClick={() => onUpdateSkipPresets([...DEFAULT_SKIP_PRESETS])}
              className="mt-2.5 inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t.player.resetDefaultsBtn}</span>
            </button>
          </div>
        )}

        {activePopover === 'speed' && (
          <div className="mb-3 ml-auto w-44 rounded-xl border border-[var(--border-strong)] bg-[#141519] p-1.5 text-xs shadow-2xl">
            <p className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              {t.player.speed}
            </p>
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => {
                  setPlaybackRate(rate);
                  setActivePopover(null);
                  flashHud(`${rate}×`);
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 font-mono text-xs text-zinc-200 hover:bg-[var(--bg-elevated)]"
              >
                <span>{rate === 1 ? '1× (Normal)' : `${rate}×`}</span>
                {playbackRate === rate && <Check className="h-3.5 w-3.5 text-rose-400" />}
              </button>
            ))}
          </div>
        )}

        {activePopover === 'subtitles' && (
          <div className="mb-3 ml-auto w-60 rounded-xl border border-[var(--border-strong)] bg-[#141519] p-1.5 text-xs shadow-2xl">
            <p className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              {t.player.subtitles}
            </p>
            {subtitleTracks.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">
                {t.player.noSubtitlesFound}
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubPath(null);
                    setActivePopover(null);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-[var(--bg-elevated)]"
                >
                  <span>{t.player.subtitlesOff}</span>
                  {selectedSubPath === null && <Check className="h-3.5 w-3.5 text-rose-400" />}
                </button>
                {subtitleTracks.map((track) => (
                  <button
                    key={track.path}
                    type="button"
                    onClick={() => {
                      setSelectedSubPath(track.path);
                      setActivePopover(null);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-[var(--bg-elevated)]"
                  >
                    <span className="truncate">
                      {track.label}{' '}
                      <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">
                        .{track.format}
                      </span>
                    </span>
                    {selectedSubPath === track.path && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    )}
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        {/* Crimson Timeline Scrubber */}
        <div
          ref={scrubberRef}
          onPointerDown={handleScrubPointerDown}
          onPointerMove={handleScrubPointerMove}
          onPointerUp={handleScrubPointerUp}
          onPointerLeave={() => setHoverTime(null)}
          className="group/scrub relative mb-2.5 flex h-4 cursor-pointer items-center"
        >
          {/* Hover Timestamp Tooltip */}
          {hoverTime && (
            <div
              className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/90 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums"
              style={{
                left: `${Math.max(4, Math.min(96, hoverTime.ratio * 100))}%`,
              }}
            >
              {formatTimecode(hoverTime.sec)}
            </div>
          )}

          {/* Track Background */}
          <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover/scrub:h-1.5">
            {/* Buffered Bar */}
            <div
              className="absolute inset-y-0 left-0 bg-white/35"
              style={{ width: `${bufferedPercent}%` }}
            />
            {/* Played Crimson Bar */}
            <div
              className="absolute inset-y-0 left-0 bg-[#E11D48]"
              style={{ width: `${playedPercent}%` }}
            />
          </div>

          {/* Scrubber Knob */}
          <div
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-[#E11D48] opacity-0 shadow transition-opacity group-hover/scrub:opacity-100"
            style={{ left: `${playedPercent}%` }}
          />
        </div>

        {/* Main Control Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left Cluster: Play, Prev/Next, Volume, Timecode */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              title={isPlaying ? t.player.pause : t.player.play}
              aria-label={isPlaying ? t.player.pause : t.player.play}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white transition-colors hover:bg-white/15"
            >
              {isPlaying ? (
                <Pause className="h-4.5 w-4.5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4.5 w-4.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              title={t.player.prevEpisode}
              aria-label={t.player.prevEpisode}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              title={t.player.nextEpisode}
              aria-label={t.player.nextEpisode}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            {/* Volume Toggle + Slider */}
            <div className="group/vol flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                title={muted || volume === 0 ? t.player.unmute : t.player.mute}
                aria-label={muted || volume === 0 ? t.player.unmute : t.player.mute}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/15 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : volume < 0.5 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (val > 0 && muted) setMuted(false);
                }}
                aria-label="Volume"
                className="hidden h-1 w-16 cursor-pointer accent-[#E11D48] sm:block"
              />
            </div>

            <span className="ml-1 font-mono text-xs text-zinc-200 tabular-nums">
              {formatTimecode(currentTime)}
              <span className="mx-1 text-zinc-500">/</span>
              <span className="text-zinc-400">{formatTimecode(duration)}</span>
            </span>
          </div>

          {/* Right Cluster: Configurable Skip Presets + Editor + CC + Speed + Theater + Fullscreen */}
          <div className="flex flex-wrap items-center gap-1">
            {/* Direct Clickable Custom Skip Buttons */}
            <div className="mr-1 flex items-center gap-1">
              {normalizedPresets.map((sec) => {
                const isOpJump = sec >= 60;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() =>
                      seekBy(sec, isOpJump ? t.player.skipOpLabel(sec) : formatSkipDelta(sec))
                    }
                    className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors tabular-nums ${
                      isOpJump
                        ? 'border border-rose-500/45 bg-rose-600/25 text-rose-200 hover:bg-rose-600/40'
                        : 'bg-white/10 text-zinc-200 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    {isOpJump ? t.player.skipOpLabel(sec) : formatSkipDelta(sec)}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setActivePopover((p) => (p === 'skip' ? null : 'skip'))}
                title={t.player.skipSettings}
                aria-label={t.player.skipSettings}
                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors ${
                  activePopover === 'skip'
                    ? 'bg-white/25 text-white'
                    : 'text-zinc-300 hover:bg-white/15 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Subtitles Button */}
            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'subtitles' ? null : 'subtitles'))}
              title={t.player.subtitles}
              aria-label={t.player.subtitles}
              className={`relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                selectedSubPath
                  ? 'text-white hover:bg-white/15'
                  : 'text-zinc-300 hover:bg-white/15 hover:text-white'
              }`}
            >
              <Subtitles className="h-4 w-4" />
              {selectedSubPath && (
                <span className="absolute right-1.5 bottom-1.5 left-1.5 h-0.5 rounded-full bg-[#E11D48]" />
              )}
            </button>

            {/* Playback Speed Button */}
            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'speed' ? null : 'speed'))}
              title={t.player.speed}
              className={`cursor-pointer rounded-lg px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                playbackRate !== 1 || activePopover === 'speed'
                  ? 'bg-white/20 text-white'
                  : 'text-zinc-300 hover:bg-white/15 hover:text-white'
              }`}
            >
              {playbackRate}×
            </button>

            {/* Theater Mode (hidden while in fullscreen) */}
            {!isFullscreen && (
              <button
                type="button"
                onClick={onToggleTheater}
                title={isTheater ? t.player.defaultView : t.player.theaterMode}
                aria-label={isTheater ? t.player.defaultView : t.player.theaterMode}
                className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                  isTheater
                    ? 'bg-white/20 text-white'
                    : 'text-zinc-300 hover:bg-white/15 hover:text-white'
                }`}
              >
                <RectangleHorizontal className="h-4 w-4" />
              </button>
            )}

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? t.player.exitFullscreen : t.player.enterFullscreen}
              aria-label={isFullscreen ? t.player.exitFullscreen : t.player.enterFullscreen}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/15 hover:text-white"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
