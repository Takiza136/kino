import { useMemo } from 'react';
import { Check, Film, Play, RotateCcw } from 'lucide-react';
import { sortVideosNaturally } from '../../lib/parser.mjs';
import type { VideoRecord, WatchProgressEntry } from '../../lib/parser.d.mts';
import { formatTimecode } from '../../lib/playback.mjs';
import { buildUpNextAndSuggestions } from '../../lib/suggestions.mjs';
import type { CopyDictionary } from '../i18n/copy.ts';
import { buildThumbCacheKey } from '../services/thumbnails.ts';
import type { ThumbnailMeta } from '../types/app.ts';
import { KinoPlayer } from './KinoPlayer.tsx';

interface WatchViewProps {
  video: VideoRecord;
  allVideos: VideoRecord[];
  thumbnails: Record<string, ThumbnailMeta>;
  watchHistory: Record<string, WatchProgressEntry>;
  skipPresets: number[];
  onUpdateSkipPresets: (next: number[]) => void;
  autoNext: boolean;
  onToggleAutoNext: () => void;
  isTheater: boolean;
  onToggleTheater: () => void;
  isFullscreen: boolean;
  onFullscreenChange: (fs: boolean) => void;
  onSelectVideo: (video: VideoRecord) => void;
  onRecordProgress: (videoId: string, currentTime: number, duration: number, force?: boolean) => void;
  onToggleWatched: (video: VideoRecord, durationHint?: number | null) => void;
  onBackToLibrary: () => void;
  t: CopyDictionary;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function WatchView({
  video,
  allVideos,
  thumbnails,
  watchHistory,
  skipPresets,
  onUpdateSkipPresets,
  autoNext,
  onToggleAutoNext,
  isTheater,
  onToggleTheater,
  isFullscreen,
  onFullscreenChange,
  onSelectVideo,
  onRecordProgress,
  onToggleWatched,
  onBackToLibrary,
  t,
}: WatchViewProps) {
  const folderEpisodes = useMemo(
    () => sortVideosNaturally(allVideos.filter((v) => v.folderPath === video.folderPath)),
    [allVideos, video.folderPath]
  );

  // Pull videos from subsequent / other folders so the right column stays full like YouTube
  const otherFolderSuggestions = useMemo(() => {
    const result = buildUpNextAndSuggestions({
      videos: allVideos,
      currentVideoId: video.id,
      watchHistory,
      curatorConfig: {
        mode: 'all',
        excludedFolders: [video.folderPath],
      },
      limit: 24,
    });
    const combined: VideoRecord[] = [];
    if (result.upNext && result.upNext.folderPath !== video.folderPath) {
      combined.push(result.upNext);
    }
    for (const item of result.suggestions) {
      if (item.video.folderPath !== video.folderPath) {
        combined.push(item.video);
      }
    }
    return combined;
  }, [allVideos, video.id, video.folderPath, watchHistory]);

  const currentIndex = folderEpisodes.findIndex((v) => v.id === video.id);
  const prevVideo = currentIndex > 0 ? folderEpisodes[currentIndex - 1] : null;
  const nextVideo =
    currentIndex >= 0 && currentIndex < folderEpisodes.length - 1
      ? folderEpisodes[currentIndex + 1]
      : otherFolderSuggestions[0] || null;

  const activeProgress = watchHistory[video.id];
  const activeDurationHint =
    thumbnails[buildThumbCacheKey(video)]?.duration ?? activeProgress?.duration ?? null;

  const playerNode = (
    <KinoPlayer
      video={video}
      savedProgress={activeProgress}
      skipPresets={skipPresets}
      onUpdateSkipPresets={onUpdateSkipPresets}
      hasPrev={Boolean(prevVideo)}
      hasNext={Boolean(nextVideo)}
      nextVideo={nextVideo}
      autoNext={autoNext}
      isTheater={isTheater}
      onToggleTheater={onToggleTheater}
      isFullscreen={isFullscreen}
      onFullscreenChange={onFullscreenChange}
      onPrev={() => {
        if (prevVideo) onSelectVideo(prevVideo);
      }}
      onNext={() => {
        if (nextVideo) onSelectVideo(nextVideo);
      }}
      onRecordProgress={onRecordProgress}
      onBackToLibrary={onBackToLibrary}
      t={t}
    />
  );

  if (isFullscreen) {
    return playerNode;
  }

  return (
    <div className="pb-10">
      {/* Theater Mode renders player full-bleed across the top */}
      {isTheater && <div className="bg-black">{playerNode}</div>}

      <main
        className={`mx-auto max-w-[1440px] px-4 py-5 sm:px-6 ${
          isTheater ? 'space-y-6' : 'grid gap-6 lg:grid-cols-12'
        }`}
      >
        {/* Primary Column: Player (in default view) + Episode Metadata */}
        <div className={isTheater ? 'space-y-4' : 'space-y-4 lg:col-span-8 xl:col-span-9'}>
          {!isTheater && playerNode}

          <div className="kino-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <h1 className="text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
                  {video.cleanTitle}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-[var(--text-muted)]">
                  <span className="text-[var(--text-secondary)]">{video.folderName}</span>
                  <span>·</span>
                  <span className="uppercase">{video.extension.replace('.', '')}</span>
                  <span>·</span>
                  <span>{formatFileSize(video.fileSize)}</span>
                  {video.episodeLabel && (
                    <>
                      <span>·</span>
                      <span>{video.episodeLabel}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleAutoNext}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    autoNext
                      ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      autoNext ? 'bg-[#E11D48]' : 'bg-[var(--text-muted)]'
                    }`}
                  />
                  <span>{t.player.autoNextLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWatched(video, activeDurationHint)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                >
                  {activeProgress?.isWatched ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t.player.resetProgressBtn}</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{t.player.markWatchedBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[11px] text-[var(--text-muted)]">
              {t.player.shortcutsHint}
            </div>
          </div>
        </div>

        {/* Right Side Column: Current Folder Episodes + More From Other Folders */}
        <aside className={`space-y-4 ${isTheater ? '' : 'lg:col-span-4 xl:col-span-3'}`}>
          {/* Block 1: Current Folder Playlist */}
          <div className="kino-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {video.folderName}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">{t.player.seriesPanelTitle}</p>
              </div>
              <span className="shrink-0 rounded bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                {currentIndex + 1}/{folderEpisodes.length}
              </span>
            </div>

            <div className="max-h-[320px] divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {folderEpisodes.map((ep) => (
                <CompactVideoRow
                  key={ep.id}
                  ep={ep}
                  isActive={ep.id === video.id}
                  thumb={thumbnails[buildThumbCacheKey(ep)]}
                  prog={watchHistory[ep.id]}
                  onSelect={onSelectVideo}
                  t={t}
                />
              ))}
            </div>
          </div>

          {/* Block 2: Other Folders / Next Series Suggestions (fills right column like YouTube) */}
          {otherFolderSuggestions.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t.player.moreFoldersTitle}
                </h2>
                <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {otherFolderSuggestions.length}
                </span>
              </div>

              <div className="space-y-1.5">
                {otherFolderSuggestions.map((ep) => (
                  <CompactVideoRow
                    key={ep.id}
                    ep={ep}
                    isActive={false}
                    showFolder
                    borderless
                    thumb={thumbnails[buildThumbCacheKey(ep)]}
                    prog={watchHistory[ep.id]}
                    onSelect={onSelectVideo}
                    t={t}
                  />
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}

function CompactVideoRow({
  ep,
  isActive,
  showFolder = false,
  borderless = false,
  thumb,
  prog,
  onSelect,
  t,
}: {
  ep: VideoRecord;
  isActive: boolean;
  showFolder?: boolean;
  borderless?: boolean;
  thumb?: ThumbnailMeta;
  prog?: WatchProgressEntry;
  onSelect: (video: VideoRecord) => void;
  t: CopyDictionary;
}) {
  const pct = prog?.isWatched ? 100 : prog?.percent || 0;
  const dur = thumb?.duration ?? prog?.duration ?? null;

  return (
    <button
      type="button"
      onClick={() => onSelect(ep)}
      className={`flex w-full cursor-pointer items-center gap-3 text-left transition-colors ${
        borderless ? 'rounded-xl p-1.5 hover:bg-[var(--bg-surface)]' : 'p-2.5'
      } ${isActive ? 'bg-[var(--bg-elevated)]' : borderless ? '' : 'hover:bg-[var(--bg-elevated)]/60'}`}
    >
      {/* Mini 16:9 Thumbnail */}
      <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-[#141518]">
        {thumb?.dataUrl ? (
          <img
            src={thumb.dataUrl}
            alt={ep.cleanTitle}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
            <Film className="h-4 w-4 opacity-50" />
          </div>
        )}

        {isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
            <Play className="h-4 w-4 fill-white text-white" />
          </div>
        )}

        {dur !== null && dur > 0 && (
          <span className="absolute right-1 bottom-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[10px] text-zinc-100 tabular-nums">
            {formatTimecode(dur)}
          </span>
        )}

        {pct > 0 && (
          <div className="absolute right-0 bottom-0 left-0 h-[2.5px] bg-white/15">
            <div className="h-full bg-[#E11D48]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      {/* Episode Title & Folder/Status */}
      <div className="min-w-0 flex-1">
        <p
          className={`line-clamp-2 text-xs leading-snug font-medium ${
            isActive ? 'text-white' : 'text-[var(--text-primary)]'
          }`}
        >
          {ep.cleanTitle}
        </p>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          {isActive ? (
            <span className="font-medium text-rose-400">{t.player.nowPlaying}</span>
          ) : showFolder ? (
            <span className="truncate">{ep.folderName}</span>
          ) : prog?.isWatched ? (
            <span>{t.library.watchedBadge}</span>
          ) : (
            <span className="font-mono text-[10.5px]">
              {ep.episodeLabel || ep.extension.replace('.', '').toUpperCase()}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
