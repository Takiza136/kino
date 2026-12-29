import { useEffect, useMemo, useState } from 'react';
import { Film, FolderPlus, HardDrive, Play, RefreshCw, Server } from 'lucide-react';
import { groupVideosBySeries } from '../lib/parser.mjs';
import type { VideoRecord } from '../lib/parser.d.mts';
import { DEFAULT_SKIP_PRESETS, formatSkipDelta } from '../lib/playback.mjs';
import { KinoLogo } from './components/KinoLogo.tsx';
import {
  getServerInfo,
  isTauriRuntime,
  loadPersistedState,
  pickVideoFolders,
  savePersistedState,
  scanLibraryFolders,
  type ServerInfo,
} from './services/bridge.ts';

interface KinoPersistedSlice {
  folders: string[];
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function App() {
  const inDesktop = isTauriRuntime();
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (!inDesktop) return;
    let mounted = true;

    Promise.all([getServerInfo(), loadPersistedState<KinoPersistedSlice>()])
      .then(async ([info, saved]) => {
        if (!mounted) return;
        setServerInfo(info);
        const savedFolders = Array.isArray(saved?.folders) ? saved.folders : [];
        setFolders(savedFolders);
        if (savedFolders.length > 0) {
          setIsScanning(true);
          const scanned = await scanLibraryFolders(savedFolders);
          if (mounted) setVideos(scanned);
        }
      })
      .catch((err) => {
        if (mounted) setStatusError(String(err));
      })
      .finally(() => {
        if (mounted) setIsScanning(false);
      });

    return () => {
      mounted = false;
    };
  }, [inDesktop]);

  const seriesGroups = useMemo(() => groupVideosBySeries(videos), [videos]);

  const handleAddFolders = async () => {
    setStatusError(null);
    try {
      const picked = await pickVideoFolders();
      if (picked.length === 0) return;
      const merged = [...new Set([...folders, ...picked])];
      setFolders(merged);
      setIsScanning(true);
      await savePersistedState({ folders: merged });
      const scanned = await scanLibraryFolders(merged);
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

  const mp4Count = videos.filter((v) => v.extension === '.mp4').length;
  const mkvCount = videos.filter((v) => v.isMkv).length;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <KinoLogo className="h-7 w-7" />
            <div className="leading-tight">
              <span className="text-sm font-semibold tracking-tight">Kino</span>
              <span className="ml-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                v0.1 · PR #1
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {inDesktop && folders.length > 0 && (
              <button
                type="button"
                onClick={handleRescan}
                disabled={isScanning}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                <span>Rescan</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleAddFolders}
              disabled={!inDesktop || isScanning}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#F3F3F5] px-3.5 py-1.5 text-xs font-medium text-[#0F1012] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>Add Video Folder</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-7">
        {/* Backend Runtime Diagnostic Strip */}
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="kino-card p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Desktop Runtime</span>
              <HardDrive className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="mt-2 font-mono text-sm font-medium">
              {inDesktop ? 'Tauri v2 · Connected' : 'Browser Preview Mode'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {inDesktop
                ? 'Native Rust folder scanner active'
                : 'Launch via npm run tauri:dev for local disk access'}
            </p>
          </div>

          <div className="kino-card p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>HTTP Range Streamer</span>
              <Server className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="mt-2 truncate font-mono text-sm font-medium">
              {serverInfo ? serverInfo.baseUrl : 'Standby'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              206 Partial Content · 64 KB chunk streaming
            </p>
          </div>

          <div className="kino-card p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Library Index</span>
              <Film className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="mt-2 font-mono text-sm font-medium tabular-nums">
              {videos.length.toLocaleString()} videos · {seriesGroups.length} folders
            </p>
            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              MP4: {mp4Count} · MKV: {mkvCount} · Skip: {DEFAULT_SKIP_PRESETS.map(formatSkipDelta).join(' ')}
            </p>
          </div>
        </section>

        {statusError && (
          <div className="rounded-xl border border-rose-900/60 bg-rose-950/30 px-4 py-3 font-mono text-xs text-rose-200">
            {statusError}
          </div>
        )}

        {/* Instant Local Stream Test Player (verifies .mp4 / .mkv HTTP Range seeking in PR #1) */}
        {activeVideo && (
          <section className="kino-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{activeVideo.cleanTitle}</p>
                <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                  {activeVideo.fileName} · {formatFileSize(activeVideo.fileSize)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="cursor-pointer rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Close preview
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <video
                key={activeVideo.id}
                src={activeVideo.streamUrl}
                controls
                autoPlay
                className="h-full w-full"
              />
            </div>
          </section>
        )}

        {/* Scanned Series List */}
        {seriesGroups.length === 0 ? (
          <section className="kino-card flex flex-col items-center justify-center px-6 py-16 text-center">
            <KinoLogo className="h-11 w-11" />
            <h1 className="mt-4 text-base font-semibold">
              Add your downloaded anime or series folder
            </h1>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
              Kino scans batch folders locally with Rust, parses episode numbers naturally, and
              streams gigabyte video files over a private 127.0.0.1 HTTP Range server.
            </p>
            <button
              type="button"
              onClick={handleAddFolders}
              disabled={!inDesktop}
              className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Select Local Folder</span>
            </button>
          </section>
        ) : (
          <section className="space-y-4">
            {seriesGroups.map((group) => (
              <div key={group.id} className="kino-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold">{group.name}</h2>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {group.folderPath}
                    </p>
                  </div>
                  <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    {group.episodeCount} episodes
                  </span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {group.videos.slice(0, 12).map((video) => (
                    <button
                      key={video.id}
                      type="button"
                      onClick={() => setActiveVideo(video)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Play className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        <span className="truncate text-xs font-medium">{video.cleanTitle}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                        <span className="uppercase">{video.extension.replace('.', '')}</span>
                        <span>·</span>
                        <span>{formatFileSize(video.fileSize)}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
