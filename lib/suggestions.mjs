import { naturalCompare, sortVideosNaturally } from './parser.mjs';

export const DEFAULT_CURATOR_CONFIG = {
  mode: 'all', // 'all' | 'selected' | 'same_series' | 'unwatched'
  includedFolders: [],
  excludedFolders: [],
  pinnedFolders: [],
  hideWatched: false,
};

export function normalizeCuratorConfig(raw = {}) {
  const validModes = ['all', 'selected', 'same_series', 'unwatched'];
  return {
    mode: validModes.includes(raw?.mode) ? raw.mode : 'all',
    includedFolders: Array.isArray(raw?.includedFolders)
      ? [...new Set(raw.includedFolders.filter((x) => typeof x === 'string' && x.length > 0))]
      : [],
    excludedFolders: Array.isArray(raw?.excludedFolders)
      ? [...new Set(raw.excludedFolders.filter((x) => typeof x === 'string' && x.length > 0))]
      : [],
    pinnedFolders: Array.isArray(raw?.pinnedFolders)
      ? [...new Set(raw.pinnedFolders.filter((x) => typeof x === 'string' && x.length > 0))]
      : [],
    hideWatched: Boolean(raw?.hideWatched),
  };
}

/**
 * Reorders a manual Up-Next queue immutably (for drag-and-drop).
 */
export function reorderQueue(queueIds, fromIndex, toIndex) {
  if (!Array.isArray(queueIds)) return [];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queueIds.length ||
    toIndex >= queueIds.length ||
    fromIndex === toIndex
  ) {
    return [...queueIds];
  }
  const next = [...queueIds];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Adds a video to the manual Up-Next queue ('next' puts it first, 'end' appends it).
 */
export function addToQueue(queueIds, videoId, position = 'end') {
  const filtered = (Array.isArray(queueIds) ? queueIds : []).filter((id) => id !== videoId);
  if (!videoId) return filtered;
  return position === 'next' ? [videoId, ...filtered] : [...filtered, videoId];
}

export function removeFromQueue(queueIds, videoId) {
  return (Array.isArray(queueIds) ? queueIds : []).filter((id) => id !== videoId);
}

/**
 * Computes YouTube-style Up Next, manual queue, same-series upcoming episodes,
 * and ranked User-Curated Suggestions for Kino's watch panel and Fullscreen Drag-Up Drawer.
 */
export function buildUpNextAndSuggestions({
  videos = [],
  currentVideoId = null,
  watchHistory = {},
  manualQueueIds = [],
  curatorConfig = DEFAULT_CURATOR_CONFIG,
  limit = 24,
}) {
  const config = normalizeCuratorConfig(curatorConfig);
  const byId = new Map(videos.map((v) => [v.id, v]));
  const currentVideo = currentVideoId ? byId.get(currentVideoId) || null : null;

  const excludedSet = new Set(config.excludedFolders);
  const includedSet = new Set(config.includedFolders);
  const pinnedSet = new Set(config.pinnedFolders);

  // 1. Resolve valid user manual queue (excluding currently playing video)
  const queue = [];
  const queueIdSet = new Set();
  for (const id of manualQueueIds || []) {
    if (id === currentVideoId || queueIdSet.has(id)) continue;
    const match = byId.get(id);
    if (match) {
      queue.push(match);
      queueIdSet.add(id);
    }
  }

  // 2. Same-series ordered list & upcoming episodes
  let sameSeriesNext = [];
  let currentIndexInSeries = -1;
  if (currentVideo) {
    const siblings = sortVideosNaturally(
      videos.filter((v) => v.folderPath === currentVideo.folderPath)
    );
    currentIndexInSeries = siblings.findIndex((v) => v.id === currentVideo.id);
    if (currentIndexInSeries >= 0) {
      sameSeriesNext = siblings.slice(currentIndexInSeries + 1);
    }
  }

  // Precompute the "next unwatched episode" per folder so suggestions surface the right episode
  const nextUnwatchedByFolder = new Map();
  const latestActivityByFolder = new Map();
  const grouped = new Map();

  for (const v of videos) {
    const key = v.folderPath || '';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(v);

    const prog = watchHistory[v.id];
    if (prog?.updatedAt) {
      const prev = latestActivityByFolder.get(key) || 0;
      if (prog.updatedAt > prev) latestActivityByFolder.set(key, prog.updatedAt);
    }
  }

  for (const [folder, list] of grouped.entries()) {
    const sorted = sortVideosNaturally(list);
    const firstUnwatched = sorted.find((v) => !watchHistory[v.id]?.isWatched) || sorted[0];
    if (firstUnwatched) nextUnwatchedByFolder.set(folder, firstUnwatched.id);
  }

  // 3. Determine primary Up Next target before ranking remaining suggestions
  let upNext = null;
  let upNextReason = null;
  if (queue.length > 0) {
    upNext = queue[0];
    upNextReason = 'queue';
  } else if (sameSeriesNext.length > 0) {
    upNext = sameSeriesNext[0];
    upNextReason = 'next_episode';
  }

  // 4. Filter & score curated suggestion pool
  const blockedIds = new Set();
  if (currentVideoId) blockedIds.add(currentVideoId);
  if (upNext) blockedIds.add(upNext.id);
  for (const qId of queueIdSet) blockedIds.add(qId);

  const scored = [];
  for (const video of videos) {
    if (blockedIds.has(video.id)) continue;

    const folder = video.folderPath || '';
    const isSameFolder = Boolean(currentVideo && folder === currentVideo.folderPath);
    const progress = watchHistory[video.id];
    const isWatched = Boolean(progress?.isWatched);
    const isInProgress = Boolean(progress?.shouldResume && !isWatched);

    // Curator filtering rules
    if (config.mode === 'same_series') {
      if (currentVideo && !isSameFolder) continue;
    } else {
      if (excludedSet.has(folder)) continue;
      if (config.mode === 'selected' && includedSet.size > 0 && !includedSet.has(folder)) {
        continue;
      }
    }

    if ((config.mode === 'unwatched' || config.hideWatched) && isWatched) {
      continue;
    }

    // Priority ranking score
    let score = 0;
    let reason = 'library';

    if (pinnedSet.has(folder)) {
      score += 100;
      reason = 'pinned';
    }

    if (isSameFolder) {
      const upcomingPos = sameSeriesNext.findIndex((s) => s.id === video.id);
      if (upcomingPos >= 0) {
        score += Math.max(20, 65 - upcomingPos * 4);
        if (reason === 'library') reason = 'same_series';
      } else {
        score += 12;
        if (reason === 'library') reason = 'same_series';
      }
    }

    if (isInProgress) {
      score += 50;
      if (reason === 'library') reason = 'continue';
    }

    if (!isSameFolder && nextUnwatchedByFolder.get(folder) === video.id) {
      score += 30;
      if (reason === 'library') reason = 'next_in_series';
    }

    if (isWatched) {
      score -= 45;
    }

    const folderRecency = latestActivityByFolder.get(folder) || 0;
    scored.push({
      video,
      score,
      reason,
      folderRecency,
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.folderRecency !== a.folderRecency) return b.folderRecency - a.folderRecency;
    const epA = a.video.episode ?? Number.MAX_SAFE_INTEGER;
    const epB = b.video.episode ?? Number.MAX_SAFE_INTEGER;
    if (a.video.folderPath === b.video.folderPath && epA !== epB) return epA - epB;
    return naturalCompare(a.video.cleanTitle, b.video.cleanTitle);
  });

  const capped = scored.slice(0, Math.max(0, limit));

  // If no manual queue & no next episode in same series, promote top suggestion to Up Next
  let suggestions = capped.map((item) => ({
    video: item.video,
    reason: item.reason,
  }));

  if (!upNext && suggestions.length > 0) {
    upNext = suggestions[0].video;
    upNextReason = 'suggestion';
    suggestions = suggestions.slice(1);
  }

  return {
    upNext,
    upNextReason,
    queue,
    sameSeriesNext,
    suggestions,
  };
}
