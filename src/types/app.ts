import type { WatchProgressEntry } from '../../lib/parser.d.mts';
import type { CuratorConfig } from '../../lib/suggestions.d.mts';

export type Lang = 'en' | 'id';

export interface KinoPersistedState {
  folders: string[];
  watchHistory: Record<string, WatchProgressEntry>;
  skipPresets: number[];
  curatorConfig: CuratorConfig;
  lang: Lang;
}

export interface ThumbnailMeta {
  cacheKey: string;
  dataUrl: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  status: 'ready' | 'unsupported';
  updatedAt: number;
}
