import { getFileExtension, getFileName, getParentFolderPath } from './parser.mjs';

const LANG_LABELS = {
  id: 'Indonesian',
  ind: 'Indonesian',
  indo: 'Indonesian',
  en: 'English',
  eng: 'English',
  jp: 'Japanese',
  jpn: 'Japanese',
  ja: 'Japanese',
  ms: 'Malay',
  may: 'Malay',
  zh: 'Chinese',
  es: 'Spanish',
  fr: 'French',
};

/**
 * Pure 0-dependency SubRip (.srt) to WebVTT (.vtt) converter.
 */
export function srtToVtt(srtText) {
  const normalized = String(srtText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!normalized) return 'WEBVTT\n\n';
  if (/^WEBVTT\b/i.test(normalized)) return `${normalized}\n`;

  const blocks = normalized.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    if (lines.length === 0) continue;

    // Skip numeric cue index on first line if present
    let startIdx = 0;
    if (/^\d+$/.test(lines[0].trim()) && lines.length >= 2) {
      startIdx = 1;
    }

    const timingLine = lines[startIdx] || '';
    const timingMatch = timingLine.match(
      /^(\d{1,2}:\d{2}:\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2})[,.](\d{1,3})(.*)$/
    );
    if (!timingMatch) continue;

    const padHour = (hms) => (hms.length === 7 ? `0${hms}` : hms);
    const padMs = (ms) => ms.padEnd(3, '0');

    const start = `${padHour(timingMatch[1])}.${padMs(timingMatch[2])}`;
    const end = `${padHour(timingMatch[3])}.${padMs(timingMatch[4])}`;
    const rest = timingMatch[5] || '';
    const body = lines
      .slice(startIdx + 1)
      .join('\n')
      // Strip ASS/SSA inline override tags like {\an8} if leaked into .srt
      .replace(/\{\\[^}]*\}/g, '')
      .trim();

    if (!body) continue;
    cues.push(`${start} --> ${end}${rest}\n${body}`);
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Matches sibling .srt / .vtt subtitle files to a given video path in the same folder.
 */
export function matchSubtitleTracks(videoPath, subtitlePaths = []) {
  const videoDir = getParentFolderPath(videoPath).toLowerCase();
  const videoName = getFileName(videoPath);
  const videoExt = getFileExtension(videoName);
  const videoStem = (videoExt ? videoName.slice(0, -videoExt.length) : videoName).toLowerCase();

  const matches = [];

  for (const subPath of subtitlePaths || []) {
    const subDir = getParentFolderPath(subPath).toLowerCase();
    if (videoDir && subDir && subDir !== videoDir) continue;

    const subName = getFileName(subPath);
    const subExt = getFileExtension(subName);
    if (subExt !== '.srt' && subExt !== '.vtt') continue;

    const subStem = subName.slice(0, -subExt.length);
    const subStemLower = subStem.toLowerCase();

    if (subStemLower !== videoStem && !subStemLower.startsWith(`${videoStem}.`) && !subStemLower.startsWith(`${videoStem} `) && !subStemLower.startsWith(`${videoStem}_`) && !subStemLower.startsWith(`${videoStem}-`)) {
      continue;
    }

    const suffix = subStem.slice(videoStem.length).replace(/^[\s._-]+/, '').replace(/^\[|\]$/g, '').trim();
    const token = suffix.toLowerCase().split(/[\s._-]+/)[0] || '';
    const label = LANG_LABELS[token] || (suffix ? suffix : 'Default');
    const langCode = LANG_LABELS[token] ? token.slice(0, 2) : 'und';

    matches.push({
      path: subPath,
      fileName: subName,
      format: subExt.slice(1),
      langCode,
      label,
      isExactMatch: subStemLower === videoStem,
    });
  }

  matches.sort((a, b) => {
    if (a.isExactMatch !== b.isExactMatch) return a.isExactMatch ? -1 : 1;
    if (a.langCode === 'id' && b.langCode !== 'id') return -1;
    if (b.langCode === 'id' && a.langCode !== 'id') return 1;
    return a.label.localeCompare(b.label);
  });

  return matches.map((m, idx) => ({
    path: m.path,
    fileName: m.fileName,
    format: m.format,
    langCode: m.langCode,
    label: m.label,
    isDefault: idx === 0,
  }));
}
