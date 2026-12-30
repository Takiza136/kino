import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { VideoRecord, WatchProgressEntry } from '../lib/parser.d.mts';
import {
  computeWatchProgress,
  DEFAULT_SKIP_PRESETS,
  formatTimecode,
} from '../lib/playback.mjs';
import { DEFAULT_CURATOR_CONFIG, normalizeCuratorConfig } from '../lib/suggestions.mjs';
import { COPY } from './i18n/copy.ts';
import type { KinoPersistedState, Lang, ThumbnailMeta } from './types/app.ts';
import {
  isTauriRuntime,
  loadPersistedState,
  pickVideoFolders,
  savePersistedState,
  scanLibraryFolders,
} from './services/bridge.ts';
import {
  buildThumbCacheKey,
  clearThumbnailCache,
  extractVideoThumbnail,
  loadCachedThumbnails,
  saveThumbnailsBatchToCache,
} from './services/thumbnails.ts';
import { TopNav } from './components/TopNav.tsx';
import { LibraryHome } from './components/LibraryHome.tsx';
import { FolderManagerModal } from './components/FolderManagerModal.tsx';

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem('kino_lang');
    return saved === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

export function App() {
  const inDesktop = isTauriRuntime();

  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [folders, setFolders] = useState<string[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [watchHistory, setWatchHistory] = useState<Record<string, WatchProgressEntry>>({});
  const [skipPresets, setSkipPresets] = useState<number[]>([...DEFAULT_SKIP_PRESETS]);
  const [curatorConfig, setCuratorConfig] = useState(DEFAULT_CURATOR_CONFIG);
  const [thumbnails, setThumbnails] = useState<Record<string, ThumbnailMeta>>({});
  const [thumbVersion, setThumbVersion] = useState(0);
  const [thumbProgress, setThumbProgress] = useState<{ done: number; total: number } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(null);
  const [resumeToast, setResumeToast] = useState<string | null>(null);
  const [foldersModalOpen, setFoldersModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const lastSavedTickRef = useRef<number>(0);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const thumbnailsRef = useRef<Record<string, ThumbnailMeta>>({});
  thumbnailsRef.current = thumbnails;

  const t = COPY[lang];

  // Hydrate persisted app state & IndexedDB thumbnail cache on launch
  useEffect(() => {
    let active = true;

    Promise.all([
      loadCachedThumbnails(),
      inDesktop ? loadPersistedState<Partial<KinoPersistedState>>() : Promise.resolve(null),
    ])
      .then(async ([cachedThumbs, saved]) => {
        if (!active) return;
        setThumbnails(cachedThumbs);

        if (saved) {
          const savedFolders = Array.isArray(saved.folders) ? saved.folders : [];
          setFolders(savedFolders);
          if (saved.watchHistory && typeof saved.watchHistory === 'object') {
            setWatchHistory(saved.watchHistory);
          }
          if (Array.isArray(saved.skipPresets) && saved.skipPresets.length > 0) {
            setSkipPresets(saved.skipPresets);
          }
          if (saved.curatorConfig) {
            setCuratorConfig(normalizeCuratorConfig(saved.curatorConfig));
          }
          if (saved.lang === 'en' || saved.lang === 'id') {
            setLang(saved.lang);
          }

          if (inDesktop && savedFolders.length > 0) {
            setIsScanning(true);
            try {
              const scanned = await scanLibraryFolders(savedFolders);
              if (active) setVideos(scanned);
            } catch (err) {
              if (active) setStatusError(String(err));
            } finally {
              if (active) setIsScanning(false);
            }
          }
        }
      })
      .finally(() => {
        if (active) setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [inDesktop]);

  // Persist app state automatically whenever core slices change (debounced)
  useEffect(() => {
    if (!hydrated || !inDesktop) return;
    const payload: KinoPersistedState = {
      folders,
      watchHistory,
      skipPresets,
      curatorConfig,
      lang,
    };
    const timer = window.setTimeout(() => {
      savePersistedState(payload).catch(() => {});
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hydrated, inDesktop, folders, watchHistory, skipPresets, curatorConfig, lang]);

  // Keep localStorage lang synced for instant reload
  useEffect(() => {
    try {
      localStorage.setItem('kino_lang', lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Gentle single-worker, batched thumbnail extractor (pauses while watching, never stutters UI)
  useEffect(() => {
    if (!hydrated || videos.length === 0 || activeVideo) return;

    const missing = videos.filter((v) => !thumbnailsRef.current[buildThumbCacheKey(v)]);
    if (missing.length === 0) {
      setThumbProgress(null);
      return;
    }

    let cancelled = false;
    const total = missing.length;
    setThumbProgress({ done: 0, total });

    const runQueue = async () => {
      let pendingBatch: ThumbnailMeta[] = [];
      let lastFlush = Date.now();

      const flush = async (doneCount: number) => {
        if (pendingBatch.length === 0) return;
        const batch = pendingBatch;
        pendingBatch = [];
        lastFlush = Date.now();

        await saveThumbnailsBatchToCache(batch);
        if (cancelled) return;

        setThumbnails((prev) => {
          const next = { ...prev };
          for (const item of batch) next[item.cacheKey] = item;
          return next;
        });
        setThumbProgress({ done: doneCount, total });
      };

      for (let i = 0; i < total; i++) {
        if (cancelled) break;
        const meta = await extractVideoThumbnail(missing[i]);
        if (cancelled) break;

        pendingBatch.push(meta);
        const doneCount = i + 1;

        if (pendingBatch.length >= 6 || Date.now() - lastFlush >= 450 || doneCount === total) {
          await flush(doneCount);
        }

        // Yield 80ms so pointer movement and scrolling stay locked at 60 FPS
        await new Promise((r) => window.setTimeout(r, 80));
      }

      if (!cancelled) setThumbProgress(null);
    };

    runQueue();

    return () => {
      cancelled = true;
    };
  }, [hydrated, videos, activeVideo, thumbVersion]);

  const handleAddFolders = async () => {
    setStatusError(null);
    try {
      const picked = await pickVideoFolders();
      if (picked.length === 0) return;
      const merged = [...new Set([...folders, ...picked])];
      setFolders(merged);
      setIsScanning(true);
      const scanned = await scanLibraryFolders(merged);
      setVideos(scanned);
    } catch (err) {
      setStatusError(String(err));
    } finally {
      setIsScanning(false);
    }
  };

  const handleRemoveFolder = async (folderToRemove: string) => {
    const nextFolders = folders.filter((f) => f !== folderToRemove);
    setFolders(nextFolders);
    if (activeVideo && activeVideo.rootFolder === folderToRemove) {
      setActiveVideo(null);
    }
    if (nextFolders.length === 0) {
      setVideos([]);
      return;
    }
    setIsScanning(true);
    try {
      const scanned = await scanLibraryFolders(nextFolders);
      setVideos(scanned);
    } catch (err) {
      setStatusError(String(err));
    } finally {
      setIsScanning(false);
    }
  };

  const handleRescan = async () => {
    if (folders.length === 0) return;
    setIsScanning(true);
    setStatusError(null);
    try {
      const scanned = await scanLibraryFolders(folders);
      setVideos(scanned);
    } catch (err) {
      setStatusError(String(err));
    } finally {
      setIsScanning(false);
    }
  };

  const handleClearThumbnails = async () => {
    await clearThumbnailCache();
    setThumbnails({});
    setThumbVersion((v) => v + 1);
  };

  const recordVideoProgress = useCallback(
    (videoId: string, currentTime: number, duration: number, force = false) => {
      if (!Number.isFinite(duration) || duration <= 0) return;
      const now = Date.now();
      if (!force && now - lastSavedTickRef.current < 2500) return;
      lastSavedTickRef.current = now;

      const entry = computeWatchProgress(currentTime, duration, now);
      setWatchHistory((prev) => ({
        ...prev,
        [videoId]: entry,
      }));
    },
    []
  );

  const handleToggleWatched = useCallback(
    (video: VideoRecord, durationHint?: number | null) => {
      setWatchHistory((prev) => {
        const existing = prev[video.id];
        if (existing && (existing.isWatched || existing.percent > 0)) {
          const copy = { ...prev };
          delete copy[video.id];
          return copy;
        }
        const dur = durationHint && durationHint > 0 ? durationHint : 1440;
        return {
          ...prev,
          [video.id]: computeWatchProgress(dur, dur, Date.now()),
        };
      });
    },
    []
  );

  const handleSelectVideo = useCallback((video: VideoRecord) => {
    setActiveVideo(video);
    setResumeToast(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoHome = () => {
    if (activeVideo && videoElRef.current) {
      recordVideoProgress(
        activeVideo.id,
        videoElRef.current.currentTime,
        videoElRef.current.duration,
        true
      );
    }
    setActiveVideo(null);
    setResumeToast(null);
  };

  const activeProgress = activeVideo ? watchHistory[activeVideo.id] : undefined;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopNav
        lang={lang}
        onLangChange={setLang}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (activeVideo && q.trim().length > 0) setActiveVideo(null);
        }}
        folderCount={folders.length}
        isScanning={isScanning}
        inDesktop={inDesktop}
        isWatching={Boolean(activeVideo)}
        onGoHome={handleGoHome}
        onOpenFolders={() => setFoldersModalOpen(true)}
        onRescan={handleRescan}
        t={t}
      />

      {statusError && (
        <div className="mx-auto mt-4 max-w-[1440px] px-4 sm:px-6">
          <div className="rounded-xl border border-rose-900/60 bg-rose-950/30 px-4 py-3 font-mono text-xs text-rose-200">
            {statusError}
          </div>
        </div>
      )}

      {activeVideo ? (
        <main className="mx-auto max-w-5xl space-y-4 px-4 py-5 sm:px-6">
          {/* Temporary Watch Preview Surface — PR #3 replaces controls with Kino Custom Player */}
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
            <div className="aspect-video w-full bg-black">
              <video
                ref={videoElRef}
                key={activeVideo.id}
                src={activeVideo.streamUrl}
                controls
                autoPlay
                className="h-full w-full"
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  const saved = watchHistory[activeVideo.id];
                  if (saved?.shouldResume && saved.position < el.duration - 8) {
                    el.currentTime = saved.position;
                    setResumeToast(t.previewWatch.resumeNotice(formatTimecode(saved.position)));
                    window.setTimeout(() => setResumeToast(null), 3200);
                  }
                }}
                onTimeUpdate={(e) => {
                  const el = e.currentTarget;
                  recordVideoProgress(activeVideo.id, el.currentTime, el.duration, false);
                }}
                onPause={(e) => {
                  const el = e.currentTarget;
                  recordVideoProgress(activeVideo.id, el.currentTime, el.duration, true);
                }}
                onEnded={(e) => {
                  const el = e.currentTarget;
                  recordVideoProgress(activeVideo.id, el.duration, el.duration, true);
                }}
              />
            </div>
          </div>

          <div className="kino-card flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold text-[var(--text-primary)]">
                  {activeVideo.cleanTitle}
                </h1>
                {resumeToast && (
                  <span className="rounded-md bg-rose-950/60 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                    {resumeToast}
                  </span>
                )}
              </div>
              <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                {activeVideo.folderName} · {activeVideo.fileName}
              </p>
              <p className="pt-1 text-xs text-[var(--text-secondary)]">
                {t.previewWatch.nextPrNote}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                handleToggleWatched(
                  activeVideo,
                  videoElRef.current?.duration || thumbnails[buildThumbCacheKey(activeVideo)]?.duration
                )
              }
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
            >
              {activeProgress?.isWatched ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.previewWatch.resetProgressBtn}</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>{t.previewWatch.markWatchedBtn}</span>
                </>
              )}
            </button>
          </div>
        </main>
      ) : (
        <LibraryHome
          videos={videos}
          folders={folders}
          thumbnails={thumbnails}
          watchHistory={watchHistory}
          searchQuery={searchQuery}
          onClearSearch={() => setSearchQuery('')}
          inDesktop={inDesktop}
          isScanning={isScanning}
          thumbProgress={thumbProgress}
          onAddFolders={handleAddFolders}
          onSelectVideo={handleSelectVideo}
          onToggleWatched={handleToggleWatched}
          t={t}
        />
      )}

      <FolderManagerModal
        open={foldersModalOpen}
        folders={folders}
        videos={videos}
        isScanning={isScanning}
        onClose={() => setFoldersModalOpen(false)}
        onAddFolders={handleAddFolders}
        onRemoveFolder={handleRemoveFolder}
        onRescan={handleRescan}
        onClearThumbnails={handleClearThumbnails}
        t={t}
      />
    </div>
  );
}

export default App;
