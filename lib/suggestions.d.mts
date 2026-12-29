import type { VideoRecord, WatchProgressEntry } from './parser.d.mts';

export type CuratorMode = 'all' | 'selected' | 'same_series' | 'unwatched';

export interface CuratorConfig {
  mode: CuratorMode;
  includedFolders: string[];
  excludedFolders: string[];
  pinnedFolders: string[];
  hideWatched: boolean;
}

export type SuggestionReason =
  | 'pinned'
  | 'same_series'
  | 'continue'
  | 'next_in_series'
  | 'library';

export type UpNextReason = 'queue' | 'next_episode' | 'suggestion' | null;

export interface SuggestedItem {
  video: VideoRecord;
  reason: SuggestionReason;
}

export interface UpNextResult {
  upNext: VideoRecord | null;
  upNextReason: UpNextReason;
  queue: VideoRecord[];
  sameSeriesNext: VideoRecord[];
  suggestions: SuggestedItem[];
}

export const DEFAULT_CURATOR_CONFIG: CuratorConfig;

export function normalizeCuratorConfig(raw?: Partial<CuratorConfig>): CuratorConfig;
export function reorderQueue(queueIds: string[], fromIndex: number, toIndex: number): string[];
export function addToQueue(
  queueIds: string[],
  videoId: string,
  position?: 'next' | 'end'
): string[];
export function removeFromQueue(queueIds: string[], videoId: string): string[];
export function buildUpNextAndSuggestions(options: {
  videos: VideoRecord[];
  currentVideoId?: string | null;
  watchHistory?: Record<string, WatchProgressEntry>;
  manualQueueIds?: string[];
  curatorConfig?: Partial<CuratorConfig>;
  limit?: number;
}): UpNextResult;
