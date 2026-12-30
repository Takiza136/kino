import { memo, useMemo } from 'react';
import { Check, Film, Play, RotateCcw, Subtitles } from 'lucide-react';
import type { VideoRecord, WatchProgressEntry } from '../../lib/parser.d.mts';
import { formatTimecode } from '../../lib/playback.mjs';
import { matchSubtitleTracks } from '../../lib/subtitles.mjs';
import type { CopyDictionary } from '../i18n/copy.ts';
import type { ThumbnailMeta } from '../types/app.ts';

interface VideoCardProps {
  video: VideoRecord;
  thumbnail?: ThumbnailMeta;
  progress?: WatchProgressEntry;
  compact?: boolean;
  showRemaining?: boolean;
  onSelect: (video: VideoRecord) => void;
  onToggleWatched: (video: VideoRecord, durationHint?: number | null) => void;
  t: CopyDictionary;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const VideoCard = memo(function VideoCard({
  video,
  thumbnail,
  progress,
  compact = false,
  showRemaining = false,
  onSelect,
  onToggleWatched,
  t,
}: VideoCardProps) {
  const duration = thumbnail?.duration ?? progress?.duration ?? null;
  const hasSubs = useMemo(
    () => matchSubtitleTracks(video.filePath, video.subtitlePaths).length > 0,
    [video.filePath, video.subtitlePaths]
  );
  const isWatched = Boolean(progress?.isWatched);
  const progressPercent = isWatched ? 100 : progress?.percent || 0;
  const remainingSeconds =
    showRemaining && duration && progress && !isWatched
      ? Math.max(0, duration - progress.position)
      : null;

  return (
    <article
      className={`kino-video-card group flex flex-col ${
        compact ? 'w-[264px] shrink-0 sm:w-[288px]' : 'w-full'
      }`}
    >
      {/* 16:9 Thumbnail Frame (zero backdrop-blur for locked 60fps in WebView2) */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(video)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(video);
          }
        }}
        className="relative aspect-video w-full cursor-pointer overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors group-hover:border-[var(--border-strong)] focus:ring-2 focus:ring-rose-500/70 focus:outline-none"
      >
        {thumbnail?.dataUrl ? (
          <img
            src={thumbnail.dataUrl}
            alt={video.cleanTitle}
            loading="lazy"
            decoding="async"
            className={`h-full w-full object-cover ${
              isWatched ? 'opacity-80 group-hover:opacity-100' : ''
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#141518] text-[var(--text-muted)]">
            <Film className="h-6 w-6 opacity-45" />
            <span className="font-mono text-[10px] tracking-wide uppercase opacity-60">
              {thumbnail?.status === 'unsupported' && video.isMkv
                ? t.library.mkvFallbackNote
                : video.episodeLabel || video.extension.replace('.', '')}
            </span>
          </div>
        )}

        {/* Lightweight Hover Play Indicator (opacity only, no GPU blur) */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/80 text-white">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </div>
        </div>

        {/* Top-left minimal technical tags (only MKV or CC) */}
        <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1">
          {video.isMkv && (
            <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
              MKV
            </span>
          )}
          {hasSubs && (
            <span className="inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
              <Subtitles className="h-2.5 w-2.5" />
              CC
            </span>
          )}
        </div>

        {/* Top-right Quick Mark Watched / Reset button (visible on hover) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWatched(video, duration);
          }}
          title={isWatched || progressPercent > 0 ? t.library.resetProgress : t.library.markWatched}
          aria-label={
            isWatched || progressPercent > 0 ? t.library.resetProgress : t.library.markWatched
          }
          className="absolute top-2 right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-black/80 text-zinc-200 opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-black hover:text-white"
        >
          {isWatched || progressPercent > 0 ? (
            <RotateCcw className="h-3.5 w-3.5" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Bottom-right Real Duration Pill */}
        {duration !== null && duration > 0 && (
          <span className="pointer-events-none absolute right-2 bottom-2.5 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-100 tabular-nums">
            {formatTimecode(duration)}
          </span>
        )}

        {/* YouTube-style Bottom Crimson Watch Progress Bar */}
        {progressPercent > 0 && (
          <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] bg-white/15">
            <div
              className="h-full bg-[#E11D48]"
              style={{ width: `${Math.min(100, Math.max(3, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Metadata Below Thumbnail */}
      <div className="mt-2.5 px-0.5">
        <button
          type="button"
          onClick={() => onSelect(video)}
          title={video.cleanTitle}
          className="line-clamp-2 cursor-pointer text-left text-[13.5px] leading-[1.35] font-medium text-[var(--text-primary)] transition-colors hover:text-white"
        >
          {video.cleanTitle}
        </button>

        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[var(--text-secondary)]">
          <span className="max-w-[160px] truncate">{video.folderName}</span>
          <span className="text-[var(--text-muted)]">·</span>
          {remainingSeconds !== null ? (
            <span className="font-mono text-[11px] text-rose-400 tabular-nums">
              {t.library.timeLeft(formatTimecode(remainingSeconds))}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatFileSize(video.fileSize)}
            </span>
          )}
          {isWatched && (
            <>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400">
                <Check className="h-3 w-3" />
                {t.library.watchedBadge}
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
});
