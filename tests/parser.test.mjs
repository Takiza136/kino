import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groupVideosBySeries,
  isSubtitleFile,
  isVideoFile,
  naturalCompare,
  parseVideoFilename,
  sortVideosNaturally,
} from '../lib/parser.mjs';

test('parseVideoFilename handles fansub anime MKV, S01E05 series, and Indonesian batch MP4', () => {
  const anime = parseVideoFilename(
    '[SubsPlease] Frieren - 05 (1080p) [A1B2C3D4].mkv',
    'Frieren Beyond Journeys End'
  );
  assert.equal(anime.seriesName, 'Frieren');
  assert.equal(anime.episode, 5);
  assert.equal(anime.episodeLabel, 'Ep 05');
  assert.equal(anime.isMkv, true);
  assert.equal(anime.isLikelyNativeBrowser, false);

  const series = parseVideoFilename(
    'Attack.on.Titan.S04E12.1080p.BluRay.x264.mp4',
    'Attack on Titan'
  );
  assert.equal(series.seriesName, 'Attack on Titan');
  assert.equal(series.season, 4);
  assert.equal(series.episode, 12);
  assert.equal(series.episodeLabel, 'S04E12');
  assert.equal(series.isMkv, false);
  assert.equal(series.isLikelyNativeBrowser, true);

  const indoBatch = parseVideoFilename(
    '[Samehadaku] Jujutsu_Kaisen_Ep_03_Sub_Indo_720p.mp4',
    'Jujutsu Kaisen Season 2'
  );
  assert.equal(indoBatch.seriesName, 'Jujutsu Kaisen');
  assert.equal(indoBatch.season, 2);
  assert.equal(indoBatch.episode, 3);
  assert.equal(indoBatch.episodeLabel, 'S02E03');

  const leadingNum = parseVideoFilename('02 - The Journey Begins.mp4', 'Dungeon Meshi');
  assert.equal(leadingNum.seriesName, 'Dungeon Meshi');
  assert.equal(leadingNum.episode, 2);
  assert.equal(leadingNum.episodeSubtitle, 'The Journey Begins');
});

test('isVideoFile and isSubtitleFile classify common local media extensions accurately', () => {
  assert.equal(isVideoFile('D:\\Anime\\ep01.MP4'), true);
  assert.equal(isVideoFile('D:\\Anime\\ep01.mkv'), true);
  assert.equal(isVideoFile('D:\\Anime\\ep01.srt'), false);
  assert.equal(isSubtitleFile('D:\\Anime\\ep01.SRT'), true);
  assert.equal(isSubtitleFile('D:\\Anime\\ep01.vtt'), true);
  assert.equal(isSubtitleFile('D:\\Anime\\readme.txt'), false);
});

test('naturalCompare and sortVideosNaturally order Ep 2 before Ep 10', () => {
  assert.ok(naturalCompare('Ep 2', 'Ep 10') < 0);

  const list = [
    { fileName: 'Ep 10.mp4', folderPath: 'D:\\Anime\\A', season: 1, episode: 10 },
    { fileName: 'Ep 2.mp4', folderPath: 'D:\\Anime\\A', season: 1, episode: 2 },
    { fileName: 'Ep 1.mp4', folderPath: 'D:\\Anime\\A', season: 1, episode: 1 },
  ];

  const sorted = sortVideosNaturally(list);
  assert.deepEqual(
    sorted.map((v) => v.episode),
    [1, 2, 10]
  );
});

test('groupVideosBySeries groups folders cleanly and computes watched and next unwatched', () => {
  const videos = [
    {
      id: 'v2',
      fileName: 'Ep 02.mp4',
      folderPath: 'D:\\Anime\\Frieren',
      folderName: 'Frieren',
      seriesName: 'Frieren',
      season: null,
      episode: 2,
    },
    {
      id: 'v1',
      fileName: 'Ep 01.mp4',
      folderPath: 'D:\\Anime\\Frieren',
      folderName: 'Frieren',
      seriesName: 'Frieren',
      season: null,
      episode: 1,
    },
  ];

  const groups = groupVideosBySeries(videos, {
    v1: { position: 1380, duration: 1420, percent: 97, isWatched: true, shouldResume: false, updatedAt: 1000 },
  });

  assert.equal(groups.length, 1);
  assert.equal(groups[0].episodeCount, 2);
  assert.equal(groups[0].watchedCount, 1);
  assert.equal(groups[0].nextUnwatchedVideoId, 'v2');
  assert.deepEqual(
    groups[0].videos.map((v) => v.id),
    ['v1', 'v2']
  );
});
