export interface SubtitleTrackInfo {
  path: string;
  fileName: string;
  format: 'srt' | 'vtt';
  langCode: string;
  label: string;
  isDefault: boolean;
}

export function srtToVtt(srtText: string): string;
export function matchSubtitleTracks(
  videoPath: string,
  subtitlePaths: string[]
): SubtitleTrackInfo[];
