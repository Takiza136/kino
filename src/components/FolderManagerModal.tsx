import { useEffect, useState } from 'react';
import { Folder, FolderPlus, ImageOff, RefreshCw, Trash2, X } from 'lucide-react';
import type { VideoRecord } from '../../lib/parser.d.mts';
import type { CopyDictionary } from '../i18n/copy.ts';

interface FolderManagerModalProps {
  open: boolean;
  folders: string[];
  videos: VideoRecord[];
  isScanning: boolean;
  onClose: () => void;
  onAddFolders: () => void;
  onRemoveFolder: (folderPath: string) => void;
  onRescan: () => void;
  onClearThumbnails: () => Promise<void>;
  t: CopyDictionary;
}

export function FolderManagerModal({
  open,
  folders,
  videos,
  isScanning,
  onClose,
  onAddFolders,
  onRemoveFolder,
  onRescan,
  onClearThumbnails,
  t,
}: FolderManagerModalProps) {
  const [clearedNotice, setClearedNotice] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleRebuild = async () => {
    await onClearThumbnails();
    setClearedNotice(true);
    window.setTimeout(() => setClearedNotice(false), 2400);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 id="folder-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
              {t.foldersModal.title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {t.foldersModal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.foldersModal.closeAria}
            className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] space-y-2 overflow-y-auto p-5">
          {folders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              {t.foldersModal.emptyList}
            </div>
          ) : (
            folders.map((folder) => {
              const count = videos.filter((v) => v.rootFolder === folder).length;
              return (
                <div
                  key={folder}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Folder className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    <div className="min-w-0">
                      <p
                        title={folder}
                        className="truncate font-mono text-xs text-[var(--text-primary)]"
                      >
                        {folder}
                      </p>
                      <p className="font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                        {t.foldersModal.videosCount(count)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveFolder(folder)}
                    aria-label={t.foldersModal.removeAria}
                    title={t.foldersModal.removeAria}
                    className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-rose-950/50 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRebuild}
              disabled={videos.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <ImageOff className="h-3.5 w-3.5" />
              <span>{clearedNotice ? t.foldersModal.clearedThumbs : t.foldersModal.clearThumbs}</span>
            </button>

            <button
              type="button"
              onClick={onRescan}
              disabled={folders.length === 0 || isScanning}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{t.foldersModal.rescanAll}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onAddFolders}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#E11D48] px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{t.foldersModal.addFolder}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
