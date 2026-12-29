export const VIDEO_EXTENSIONS: string[];
export const NATIVE_BROWSER_EXTENSIONS: string[];
export const SUBTITLE_EXTENSIONS: string[];

export interface ParsedVideoMeta {
  cleanTitle: string;
  seriesName: string;
  episodeSubtitle: string;
  season: number | null;
  episode: number | null;
  episodeLabel: string | null;
  rawStem: string;
  extension: string;
  isMkv: boolean;
  isLikelyNativeBrowser: boolean;
}

export interface VideoRecord extends ParsedVideoMeta {
  id: string;
  filePath: string;
  fileName: string;
  folderPath: string;
  folderName: string;
  rootFolder: string;
  fileSize: number;
  modifiedAt: number;
  streamUrl: string;
  subtitlePaths: string[];
  duration?: number;
}

export interface WatchProgressEntry {
  position: number;
  duration: number;
  percent: number;
  isWatched: boolean;
  shouldResume: boolean;
  updatedAt: number;
}

export interface SeriesGroup {
  id: string;
  name: string;
  seriesName: string;
  folderPath: string;
  rootFolder: string;
  episodeCount: number;
  watchedCount: number;
  inProgressCount: number;
  lastWatchedAt: number;
  coverVideoId: string | null;
  nextUnwatchedVideoId: string | null;
  videos: VideoRecord[];
}

export function getFileExtension(filePath: string): string;
export function getFileName(filePath: string): string;
export function getParentFolderPath(filePath: string): string;
export function getParentFolderName(filePath: string): string;
export function isVideoFile(filePath: string): boolean;
export function isSubtitleFile(filePath: string): boolean;
export function parseVideoFilename(fileName: string, folderName?: string): ParsedVideoMeta;
export function naturalCompare(a: string, b: string): number;
export function sortVideosNaturally<T extends Partial<VideoRecord>>(videos: T[]): T[];
export function groupVideosBySeries(
  videos: VideoRecord[],
  watchHistory?: Record<string, WatchProgressEntry>
): SeriesGroup[];
