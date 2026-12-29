export const VIDEO_EXTENSIONS = ['.mp4', '.mkv', '.webm', '.m4v', '.mov', '.avi', '.ogv'];
export const NATIVE_BROWSER_EXTENSIONS = ['.mp4', '.webm', '.m4v', '.ogv'];
export const SUBTITLE_EXTENSIONS = ['.srt', '.vtt'];

export function getFileExtension(filePath) {
  const normalized = String(filePath || '').trim();
  const base = normalized.split(/[/\\]/).pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot).toLowerCase();
}

export function getFileName(filePath) {
  const normalized = String(filePath || '').replace(/[/\\]+$/, '');
  return normalized.split(/[/\\]/).pop() || '';
}

export function getParentFolderPath(filePath) {
  const normalized = String(filePath || '').replace(/[/\\]+$/, '');
  const idx = Math.max(normalized.lastIndexOf('/'), normalized.lastIndexOf('\\'));
  return idx > 0 ? normalized.slice(0, idx) : '';
}

export function getParentFolderName(filePath) {
  const parent = getParentFolderPath(filePath);
  return getFileName(parent) || 'Library';
}

export function isVideoFile(filePath) {
  return VIDEO_EXTENSIONS.includes(getFileExtension(filePath));
}

export function isSubtitleFile(filePath) {
  return SUBTITLE_EXTENSIONS.includes(getFileExtension(filePath));
}

function cleanDisplaySegment(text) {
  return String(text || '')
    // Strip fansub/release brackets e.g. [SubsPlease], [1080p], [A1B2C3D4], (BD 10-bit)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*(?:1080p|720p|480p|2160p|4k|hevc|x264|x265|10[- ]?bit|bd|bluray|web[- ]?dl|aac|flac|opus|dual[- ]?audio|sub\s*indo|multi[- ]?sub|batch)[^)]*\)/gi, ' ')
    // Strip standalone technical tokens
    .replace(/\b(?:2160p|1080p|720p|540p|480p|4k|uhd|fhd|hd|hevc|h\.?265|h\.?264|x265|x264|av1|vp9|10[- ]?bit|8[- ]?bit|web[- ]?dl|webrip|bluray|blu-ray|bdrip|dvdrip|hdtv|aac|ac3|eac3|dts|flac|opus|dual[- ]?audio|multi[- ]?sub|sub\s*indo|uncensored|remux)\b/gi, ' ')
    .replace(/[_]+/g, ' ')
    .replace(/\.(?=\S)/g, ' ')
    .replace(/\s*[-–—]+\s*$/g, '')
    .replace(/^\s*[-–—]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function padEpisode(num) {
  if (!Number.isFinite(num)) return '';
  const rounded = Math.floor(num);
  return rounded < 10 ? `0${rounded}` : String(rounded);
}

/**
 * Parses an anime/series batch filename into clean display title, series name, season, and episode.
 */
export function parseVideoFilename(fileName, folderName = '') {
  const baseName = getFileName(fileName);
  const extension = getFileExtension(baseName);
  const rawStem = extension ? baseName.slice(0, -extension.length) : baseName;

  const cleaned = cleanDisplaySegment(rawStem);
  const cleanFolder = cleanDisplaySegment(folderName);

  let season = null;
  let episode = null;
  let extractedSeries = '';
  let episodeSubtitle = '';

  // Pattern 1: S01E05 / S2E12v2 / 2x04
  const seMatch = cleaned.match(/^(.*?)\bS(\d{1,2})\s*E(\d{1,4})(?:v\d+)?\b(.*)$/i)
    || cleaned.match(/^(.*?)\b(\d{1,2})x(\d{1,4})\b(.*)$/i);

  if (seMatch) {
    extractedSeries = cleanDisplaySegment(seMatch[1]);
    season = Number(seMatch[2]);
    episode = Number(seMatch[3]);
    episodeSubtitle = cleanDisplaySegment(seMatch[4]);
  } else {
    // Pattern 2: Episode 05 / Ep 12 / Ep.03 / OVA 01 / SP 02 / #07
    const epWordMatch = cleaned.match(
      /^(.*?)\b(?:episode|ep\.?|eps\.?|ova|sp)\s*(\d{1,4})(?:v\d+)?\b(.*)$/i
    ) || cleaned.match(/^(.*?)#(\d{1,4})(?:v\d+)?\b(.*)$/i);

    if (epWordMatch) {
      extractedSeries = cleanDisplaySegment(epWordMatch[1]);
      episode = Number(epWordMatch[2]);
      episodeSubtitle = cleanDisplaySegment(epWordMatch[3]);
    } else {
      // Pattern 3: Classic anime dash format "Frieren - 05" or "Frieren - 05 - Phantoms"
      const dashEpMatch = cleaned.match(/^(.+?)\s+[-–—]\s+(\d{1,4})(?:v\d+)?(?:\s+[-–—:]\s+(.*))?$/);
      if (dashEpMatch) {
        extractedSeries = cleanDisplaySegment(dashEpMatch[1]);
        episode = Number(dashEpMatch[2]);
        episodeSubtitle = cleanDisplaySegment(dashEpMatch[3] || '');
      } else {
        // Pattern 4: Leading episode number "01 - Pilot" or "05 The Beginning" or pure "01"
        const leadingMatch = cleaned.match(/^(\d{1,4})(?:v\d+)?(?:\s*[-–—:.]\s*(.+)|\s+(.+))?$/);
        if (leadingMatch) {
          episode = Number(leadingMatch[1]);
          episodeSubtitle = cleanDisplaySegment(leadingMatch[2] || leadingMatch[3] || '');
        }
      }
    }
  }

  // Try to infer season from folder name if filename had none (e.g., "Jujutsu Kaisen Season 2")
  if (season === null && cleanFolder) {
    const folderSeasonMatch = cleanFolder.match(/\b(?:season|s)\s*(\d{1,2})\b/i);
    if (folderSeasonMatch) {
      season = Number(folderSeasonMatch[1]);
    }
  }

  const seriesName =
    (extractedSeries && extractedSeries.length >= 2 ? extractedSeries : '')
    || cleanFolder
    || cleaned
    || rawStem;

  let episodeLabel = null;
  if (season !== null && episode !== null) {
    episodeLabel = `S${padEpisode(season)}E${padEpisode(episode)}`;
  } else if (episode !== null) {
    episodeLabel = `Ep ${padEpisode(episode)}`;
  }

  let cleanTitle = cleaned || rawStem;
  if (episodeLabel) {
    if (episodeSubtitle) {
      cleanTitle = `${seriesName} — ${episodeLabel}: ${episodeSubtitle}`;
    } else {
      cleanTitle = `${seriesName} — ${episodeLabel}`;
    }
  }

  return {
    cleanTitle,
    seriesName,
    episodeSubtitle,
    season,
    episode,
    episodeLabel,
    rawStem,
    extension,
    isMkv: extension === '.mkv',
    isLikelyNativeBrowser: NATIVE_BROWSER_EXTENSIONS.includes(extension),
  };
}

/**
 * Natural alphanumeric comparator so "Ep 2" always precedes "Ep 10".
 */
export function naturalCompare(a, b) {
  const partsA = String(a || '').split(/(\d+)/);
  const partsB = String(b || '').split(/(\d+)/);
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i++) {
    const segA = partsA[i] ?? '';
    const segB = partsB[i] ?? '';
    if (segA === segB) continue;

    const numA = /^\d+$/.test(segA) ? Number(segA) : null;
    const numB = /^\d+$/.test(segB) ? Number(segB) : null;

    if (numA !== null && numB !== null && numA !== numB) {
      return numA - numB;
    }

    const cmp = segA.localeCompare(segB, undefined, { sensitivity: 'base' });
    if (cmp !== 0) return cmp;
  }

  return 0;
}

/**
 * Sorts video entries cleanly by folder/series, season, episode number, then natural filename.
 */
export function sortVideosNaturally(videos) {
  return [...videos].sort((a, b) => {
    const folderCmp = naturalCompare(a.folderPath || a.seriesName, b.folderPath || b.seriesName);
    if (folderCmp !== 0) return folderCmp;

    const seasonA = a.season ?? Number.MAX_SAFE_INTEGER;
    const seasonB = b.season ?? Number.MAX_SAFE_INTEGER;
    if (seasonA !== seasonB) return seasonA - seasonB;

    const epA = a.episode ?? Number.MAX_SAFE_INTEGER;
    const epB = b.episode ?? Number.MAX_SAFE_INTEGER;
    if (epA !== epB) return epA - epB;

    return naturalCompare(a.fileName || a.cleanTitle, b.fileName || b.cleanTitle);
  });
}

/**
 * Groups local video items by their batch folder into SeriesGroup records.
 */
export function groupVideosBySeries(videos, watchHistory = {}) {
  const map = new Map();

  for (const video of videos) {
    const key = video.folderPath || video.seriesName || 'Library';
    if (!map.has(key)) {
      map.set(key, {
        id: key,
        name: video.folderName || video.seriesName || 'Library',
        seriesName: video.seriesName || video.folderName || 'Library',
        folderPath: video.folderPath || key,
        rootFolder: video.rootFolder || '',
        videos: [],
      });
    }
    map.get(key).videos.push(video);
  }

  const groups = [];
  for (const entry of map.values()) {
    const sorted = sortVideosNaturally(entry.videos);
    let watchedCount = 0;
    let inProgressCount = 0;
    let lastWatchedAt = 0;
    let nextUnwatchedVideoId = null;

    for (const v of sorted) {
      const progress = watchHistory[v.id];
      if (progress?.isWatched) {
        watchedCount += 1;
      } else {
        if (!nextUnwatchedVideoId) nextUnwatchedVideoId = v.id;
        if (progress?.shouldResume) inProgressCount += 1;
      }
      if (progress?.updatedAt && progress.updatedAt > lastWatchedAt) {
        lastWatchedAt = progress.updatedAt;
      }
    }

    groups.push({
      id: entry.id,
      name: entry.name,
      seriesName: entry.seriesName,
      folderPath: entry.folderPath,
      rootFolder: entry.rootFolder,
      episodeCount: sorted.length,
      watchedCount,
      inProgressCount,
      lastWatchedAt,
      coverVideoId: nextUnwatchedVideoId || sorted[0]?.id || null,
      nextUnwatchedVideoId: nextUnwatchedVideoId || sorted[0]?.id || null,
      videos: sorted,
    });
  }

  return groups.sort((a, b) => naturalCompare(a.name, b.name));
}
