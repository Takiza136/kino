import type { WatchProgressEntry } from './parser.d.mts';

export const DEFAULT_SKIP_PRESETS: number[];
export const WATCHED_THRESHOLD: number;
export const RESUME_MIN_SECONDS: number;

export function computeSeekTarget(
  currentTime: number,
  duration: number,
  deltaSeconds: number
): number;
export function computeWatchProgress(
  currentTime: number,
  duration: number,
  updatedAt?: number
): WatchProgressEntry;
export function formatTimecode(totalSeconds: number): string;
export function formatSkipDelta(deltaSeconds: number): string;
export function sanitizeSkipPresets(presets: number[]): number[];
