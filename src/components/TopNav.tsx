import { useEffect, useRef } from 'react';
import { ArrowLeft, FolderOpen, RefreshCw, Search, X } from 'lucide-react';
import type { CopyDictionary } from '../i18n/copy.ts';
import type { Lang } from '../types/app.ts';
import { KinoLogo } from './KinoLogo.tsx';

interface TopNavProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  folderCount: number;
  isScanning: boolean;
  inDesktop: boolean;
  isWatching: boolean;
  onGoHome: () => void;
  onOpenFolders: () => void;
  onRescan: () => void;
  t: CopyDictionary;
}

export function TopNav({
  lang,
  onLangChange,
  searchQuery,
  onSearchChange,
  folderCount,
  isScanning,
  inDesktop,
  isWatching,
  onGoHome,
  onOpenFolders,
  onRescan,
  t,
}: TopNavProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Minimal Step-Back (when watching) + Kino Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          {isWatching && (
            <button
              type="button"
              onClick={onGoHome}
              title={t.nav.backToLibrary}
              aria-label={t.nav.backToLibrary}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}

          <button
            type="button"
            onClick={onGoHome}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg py-1 pr-1.5 text-left transition-opacity hover:opacity-90"
          >
            <KinoLogo className="h-7 w-7 shrink-0" />
            <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              Kino
            </span>
          </button>
        </div>

        {/* Center: YouTube-style Search Input */}
        <div className="relative hidden max-w-lg flex-1 sm:block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.nav.searchPlaceholder}
            className="w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-9 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--border-strong)] focus:bg-[var(--bg-elevated)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t.nav.clearSearch}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right: Folder Manager, Rescan, Language Toggle */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenFolders}
            disabled={!inDesktop}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>{t.nav.foldersBtn}</span>
            {folderCount > 0 && (
              <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                {folderCount}
              </span>
            )}
          </button>

          {inDesktop && folderCount > 0 && (
            <button
              type="button"
              onClick={onRescan}
              disabled={isScanning}
              title={t.nav.rescanBtn}
              aria-label={t.nav.rescanBtn}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            </button>
          )}

          {/* EN / ID Toggle */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 font-mono text-[11px]"
          >
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`cursor-pointer rounded-md px-2 py-1 font-medium transition-colors ${
                lang === 'en'
                  ? 'bg-[#F3F3F5] text-[#0F1012]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onLangChange('id')}
              className={`cursor-pointer rounded-md px-2 py-1 font-medium transition-colors ${
                lang === 'id'
                  ? 'bg-[#F3F3F5] text-[#0F1012]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              ID
            </button>
          </div>
        </div>
      </div>

      {/* Compact mobile search bar */}
      <div className="border-t border-[var(--border-subtle)] px-4 py-2 sm:hidden">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.nav.searchPlaceholder}
            className="w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-8 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t.nav.clearSearch}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--text-muted)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
