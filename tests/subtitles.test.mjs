import test from 'node:test';
import assert from 'node:assert/strict';
import { matchSubtitleTracks, srtToVtt } from '../lib/subtitles.mjs';

test('srtToVtt converts SubRip timestamps, strips BOM & ASS tags, and outputs valid WEBVTT', () => {
  const srt = [
    '\uFEFF1',
    '00:00:01,250 --> 00:00:04,500',
    '{\\an8}Halo dunia!',
    'Baris kedua.',
    '',
    '2',
    '00:01:05,00 --> 00:01:08,750',
    'Skip OP 85 detik.',
  ].join('\r\n');

  const vtt = srtToVtt(srt);
  assert.ok(vtt.startsWith('WEBVTT\n\n'));
  assert.match(vtt, /00:00:01\.250 --> 00:00:04\.500/);
  assert.match(vtt, /Halo dunia!\nBaris kedua\./);
  assert.doesNotMatch(vtt, /\{\\an8\}/);
  assert.match(vtt, /00:01:05\.000 --> 00:01:08\.750/);
});

test('matchSubtitleTracks matches exact and language-suffixed sibling subtitles cleanly', () => {
  const video = 'D:\\Anime\\Frieren\\Frieren - 01.mkv';
  const subs = [
    'D:\\Anime\\Frieren\\Frieren - 01.en.srt',
    'D:\\Anime\\Frieren\\Frieren - 01.id.vtt',
    'D:\\Anime\\Frieren\\Frieren - 01.srt',
    'D:\\Anime\\Frieren\\Frieren - 02.srt',
    'D:\\Anime\\Other\\Frieren - 01.srt',
  ];

  const tracks = matchSubtitleTracks(video, subs);
  assert.equal(tracks.length, 3);
  assert.equal(tracks[0].fileName, 'Frieren - 01.srt');
  assert.equal(tracks[0].isDefault, true);
  assert.equal(tracks[1].label, 'Indonesian');
  assert.equal(tracks[2].label, 'English');
});
