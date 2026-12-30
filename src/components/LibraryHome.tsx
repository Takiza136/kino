import { useMemo, useState } from 'react';
import { FolderPlus, Layers, LayoutGrid, Loader2 } from 'lucide-react';
import { groupVideosBySeries, sortVideosNaturally } from '../../lib/parser.mjs';
import type { VideoRecord, WatchProgressEntry } from '../../lib/parser.d.mts';
import type { CopyDictionary } from '../i18n/copy.ts';
import { buildThumbCacheKey } from '../services/thumbnails.ts';
import type { ThumbnailMeta } from '../types/app.ts';
import { KinoLogo } from './KinoLogo.tsx';
import { VideoCard } from './VideoCard.tsx';

type SortMode = 'natural' | 'recent_watched' | 'newest_file' | 'largest';
type ViewMode = 'grid' | 'grouped';

interface LibraryHomeProps {
  videos: VideoRecord[];
  folders: string[];
  thumbnails: Record<string, ThumbnailMeta>;
  watchHistory: Record<string, WatchProgressEntry>;
  searchQuery: string;
  onClearSearch: () => void;
  inDesktop: boolean;
  isScanning: boolean;
  thumbProgress: { done: number; total: number } | null;
  onAddFolders: () => void;
  onSelectVideo: (video: VideoRecord) => void;
  onToggleWatched: (video: VideoRecord, durationHint?: number | null) => void;
  t: CopyDictionary;
}

export function LibraryHome({
  videos,
  folders,
  thumbnails,
  watchHistory,
  searchQuery,
  onClearSearch,
  inDesktop,
  isScanning,
  thumbProgress,
  onAddFolders,
  onSelectVideo,
  onToggleWatched,
  t,
}: LibraryHomeProps) {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('natural');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const seriesGroups = useMemo(
    () => groupVideosBySeries(videos, watchHistory),
    [videos, watchHistory]
  );

  // In-progress episodes sorted by most recently watched
  const continueWatching = useMemo(() => {
    return videos
      .filter((v) => watchHistory[v.id]?.shouldResume && !watchHistory[v.id]?.isWatched)
      .sort((a, b) => (watchHistory[b.id]?.updatedAt || 0) - (watchHistory[a.id]?.updatedAt || 0))
      .slice(0, 12);
  }, [videos, watchHistory]);

  const unwatchedCount = useMemo(
    () => videos.filter((v) => !watchHistory[v.id]?.isWatched).length,
    [videos, watchHistory]
  );

  // Ensure activeFilter stays valid if folders are removed
  const effectiveFilter = useMemo(() => {
    if (activeFilter === 'all' || activeFilter === 'unwatched' || activeFilter === 'in_progress') {
      return activeFilter;
    }
    return seriesGroups.some((g) => g.id === activeFilter) ? activeFilter : 'all';
  }, [activeFilter, seriesGroups]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = videos.filter((v) => {
      if (effectiveFilter === 'unwatched' && watchHistory[v.id]?.isWatched) return false;
      if (
        effectiveFilter === 'in_progress' &&
        !(watchHistory[v.id]?.shouldResume && !watchHistory[v.id]?.isWatched)
      ) {
        return false;
      }
      if (
        effectiveFilter !== 'all' &&
        effectiveFilter !== 'unwatched' &&
        effectiveFilter !== 'in_progress' &&
        v.folderPath !== effectiveFilter
      ) {
        return false;
      }

      if (q) {
        const hay = `${v.cleanTitle} ${v.seriesName} ${v.folderName} ${v.fileName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'natural') {
      return sortVideosNaturally(list);
    }
    if (sortMode === 'recent_watched') {
      return [...list].sort((a, b) => {
        const ta = watchHistory[a.id]?.updatedAt || 0;
        const tb = watchHistory[b.id]?.updatedAt || 0;
        if (tb !== ta) return tb - ta;
        return 0;
      });
    }
    if (sortMode === 'newest_file') {
      return [...list].sort((a, b) => b.modifiedAt - a.modifiedAt);
    }
    return [...list].sort((a, b) => b.fileSize - a.fileSize);
  }, [videos, effectiveFilter, searchQuery, sortMode, watchHistory]);

  const groupedFiltered = useMemo(
    () => groupVideosBySeries(filteredVideos, watchHistory),
    [filteredVideos, watchHistory]
  );

  // Empty Onboarding State (no folders configured yet)
  if (folders.length === 0 && videos.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <div className="kino-card flex flex-col items-center px-6 py-14 text-center sm:px-10">
          <KinoLogo className="h-12 w-12" />
          <h1 className="mt-5 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {t.empty.title}
          </h1>
          <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
            {t.empty.subtitle}
          </p>

          <button
            type="button"
            onClick={onAddFolders}
            disabled={!inDesktop || isScanning}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#E11D48] px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FolderPlus className="h-4 w-4" />
            <span>{t.empty.addFolderCta}</span>
          </button>

          {!inDesktop && (
            <p className="mt-3 font-mono text-[11px] text-[var(--text-muted)]">
              {t.empty.browserNote}
            </p>
          )}

          <div className="mt-10 grid w-full gap-3 border-t border-[var(--border-subtle)] pt-8 text-left sm:grid-cols-3">
            {t.empty.features.map((feat) => (
              <div
                key={feat.title}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4"
              >
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">{feat.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {feat.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-5 sm:px-6">
      {/* YouTube-style Sticky Horizontal Filter Chips */}
      <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1">
        <FilterChip
          label={t.library.filterAll}
          count={videos.length}
          active={effectiveFilter === 'all'}
          onClick={() => setActiveFilter('all')}
        />
        <FilterChip
          label={t.library.filterUnwatched}
          count={unwatchedCount}
          active={effectiveFilter === 'unwatched'}
          onClick={() => setActiveFilter('unwatched')}
        />
        {continueWatching.length > 0 && (
          <FilterChip
            label={t.library.filterInProgress}
            count={continueWatching.length}
            active={effectiveFilter === 'in_progress'}
            onClick={() => setActiveFilter('in_progress')}
          />
        )}

        {seriesGroups.length > 0 && (
          <span className="mx-1 h-4 w-px shrink-0 bg-[var(--border-subtle)]" />
        )}

        {seriesGroups.map((group) => (
          <FilterChip
            key={group.id}
            label={group.name}
            count={group.episodeCount}
            active={effectiveFilter === group.id}
            onClick={() => setActiveFilter(group.id)}
          />
        ))}
      </div>

      {/* Continue Watching Shelf */}
      {continueWatching.length > 0 && effectiveFilter === 'all' && !searchQuery.trim() && (
        <section className="space-y-3 border-b border-[var(--border-subtle)] pb-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {t.library.continueWatching}
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {continueWatching.length}
            </span>
          </div>

          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1">
            {continueWatching.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                thumbnail={thumbnails[buildThumbCacheKey(video)]}
                progress={watchHistory[video.id]}
                compact
                showRemaining
                onSelect={onSelectVideo}
                onToggleWatched={onToggleWatched}
                t={t}
              />
            ))}
          </div>
        </section>
      )}

      {/* Sub-toolbar: Live Video Count, Thumbnail Queue Status, View Mode & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
            {isScanning
              ? t.library.scanningText
              : t.library.showingCount(filteredVideos.length, videos.length, seriesGroups.length)}
          </span>

          {thumbProgress && thumbProgress.done < thumbProgress.total && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              <Loader2 className="h-3 w-3 animate-spin" />
              {t.library.thumbnailsProgress(thumbProgress.done, thumbProgress.total)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Grid vs By Folder Toggle */}
          <div
            role="group"
            aria-label="Library layout"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{t.library.viewGrid}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                viewMode === 'grouped'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{t.library.viewGrouped}</span>
            </button>
          </div>

          {/* Sort Select */}
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span className="hidden sm:inline">{t.library.sortLabel}:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            >
              <option value="natural">{t.library.sortNatural}</option>
              <option value="recent_watched">{t.library.sortRecentWatched}</option>
              <option value="newest_file">{t.library.sortNewestFile}</option>
              <option value="largest">{t.library.sortLargest}</option>
            </select>
          </label>
        </div>
      </div>

      {/* Main Content Area: Empty Filter OR Grid OR Grouped by Folder */}
      {filteredVideos.length === 0 ? (
        <div className="kino-card flex flex-col items-center justify-center px-6 py-16 text-center">
          <p className="text-sm text-[var(--text-secondary)]">{t.library.noMatches}</p>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('all');
              onClearSearch();
            }}
            className="mt-4 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            {t.library.resetFilters}
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <section className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredVideos.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              thumbnail={thumbnails[buildThumbCacheKey(video)]}
              progress={watchHistory[video.id]}
              onSelect={onSelectVideo}
              onToggleWatched={onToggleWatched}
              t={t}
            />
          ))}
        </section>
      ) : (
        <div className="space-y-8">
          {groupedFiltered.map((group) => (
            <section key={group.id} className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {group.name}
                  </h2>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {t.library.episodesCount(group.episodeCount)}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {t.library.watchedProgress(group.watchedCount, group.episodeCount)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {group.videos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    thumbnail={thumbnails[buildThumbCacheKey(video)]}
                    progress={watchHistory[video.id]}
                    onSelect={onSelectVideo}
                    onToggleWatched={onToggleWatched}
                    t={t}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
        active
          ? 'border-[#F3F3F5] bg-[#F3F3F5] text-[#0F1012]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
      }`}
    >
      <span className="max-w-[180px] truncate">{label}</span>
      <span
        className={`font-mono text-[10.5px] tabular-nums ${
          active ? 'text-[#0F1012]/70' : 'text-[var(--text-muted)]'
        }`}
      >
        {count}
      </span>
    </button>
  );
}
