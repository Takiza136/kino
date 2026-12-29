import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToQueue,
  buildUpNextAndSuggestions,
  removeFromQueue,
  reorderQueue,
} from '../lib/suggestions.mjs';

const SAMPLE_VIDEOS = [
  { id: 'f1', cleanTitle: 'Frieren — Ep 01', folderPath: 'D:\\Anime\\Frieren', episode: 1, season: null },
  { id: 'f2', cleanTitle: 'Frieren — Ep 02', folderPath: 'D:\\Anime\\Frieren', episode: 2, season: null },
  { id: 'f3', cleanTitle: 'Frieren — Ep 03', folderPath: 'D:\\Anime\\Frieren', episode: 3, season: null },
  { id: 'd1', cleanTitle: 'Dandadan — Ep 01', folderPath: 'D:\\Anime\\Dandadan', episode: 1, season: null },
  { id: 'd2', cleanTitle: 'Dandadan — Ep 02', folderPath: 'D:\\Anime\\Dandadan', episode: 2, season: null },
  { id: 'k1', cleanTitle: 'Kingdom — Ep 01', folderPath: 'D:\\Anime\\Kingdom', episode: 1, season: null },
];

test('buildUpNextAndSuggestions prioritizes manual queue over next episode, and defaults to next episode', () => {
  const natural = buildUpNextAndSuggestions({
    videos: SAMPLE_VIDEOS,
    currentVideoId: 'f1',
  });
  assert.equal(natural.upNext?.id, 'f2');
  assert.equal(natural.upNextReason, 'next_episode');
  assert.deepEqual(
    natural.sameSeriesNext.map((v) => v.id),
    ['f2', 'f3']
  );

  const queued = buildUpNextAndSuggestions({
    videos: SAMPLE_VIDEOS,
    currentVideoId: 'f1',
    manualQueueIds: ['k1', 'd1'],
  });
  assert.equal(queued.upNext?.id, 'k1');
  assert.equal(queued.upNextReason, 'queue');
  assert.deepEqual(
    queued.queue.map((v) => v.id),
    ['k1', 'd1']
  );
  // Queued items should not be duplicated inside suggestions
  assert.ok(!queued.suggestions.some((s) => s.video.id === 'k1' || s.video.id === 'd1'));
});

test('User-Curated Suggestion Pool respects includedFolders, excludedFolders, pinnedFolders, and hideWatched', () => {
  const watchHistory = {
    d1: { position: 1400, duration: 1420, percent: 99, isWatched: true, shouldResume: false, updatedAt: 500 },
  };

  // Pin Kingdom, exclude Dandadan
  const res1 = buildUpNextAndSuggestions({
    videos: SAMPLE_VIDEOS,
    currentVideoId: 'f1',
    watchHistory,
    curatorConfig: {
      mode: 'all',
      pinnedFolders: ['D:\\Anime\\Kingdom'],
      excludedFolders: ['D:\\Anime\\Dandadan'],
    },
  });
  assert.equal(res1.suggestions[0]?.video.id, 'k1');
  assert.equal(res1.suggestions[0]?.reason, 'pinned');
  assert.ok(!res1.suggestions.some((s) => s.video.folderPath === 'D:\\Anime\\Dandadan'));

  // Selected folders only + hideWatched
  const res2 = buildUpNextAndSuggestions({
    videos: SAMPLE_VIDEOS,
    currentVideoId: 'f1',
    watchHistory,
    curatorConfig: {
      mode: 'selected',
      includedFolders: ['D:\\Anime\\Dandadan'],
      hideWatched: true,
    },
  });
  assert.deepEqual(
    res2.suggestions.map((s) => s.video.id),
    ['d2']
  );
});

test('queue helpers reorder, insert next/end, deduplicate, and remove immutably', () => {
  let q = ['a', 'b', 'c'];
  q = reorderQueue(q, 2, 0);
  assert.deepEqual(q, ['c', 'a', 'b']);

  q = addToQueue(q, 'b', 'next');
  assert.deepEqual(q, ['b', 'c', 'a']);

  q = addToQueue(q, 'd', 'end');
  assert.deepEqual(q, ['b', 'c', 'a', 'd']);

  q = removeFromQueue(q, 'c');
  assert.deepEqual(q, ['b', 'a', 'd']);
});
