import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSeekTarget,
  computeWatchProgress,
  DEFAULT_SKIP_PRESETS,
  formatSkipDelta,
  formatTimecode,
  sanitizeSkipPresets,
} from '../lib/playback.mjs';

test('computeSeekTarget supports custom skip intervals like +85s OP and clamps safely', () => {
  assert.equal(computeSeekTarget(120, 1440, 85), 205);
  assert.equal(computeSeekTarget(3, 1440, -10), 0);
  assert.equal(computeSeekTarget(1400, 1440, 85), 1440);
});

test('computeWatchProgress distinguishes resumeable vs watched (>= 90%) accurately', () => {
  const fresh = computeWatchProgress(2, 1440);
  assert.equal(fresh.shouldResume, false);
  assert.equal(fresh.isWatched, false);

  const mid = computeWatchProgress(720, 1440);
  assert.equal(mid.percent, 50);
  assert.equal(mid.shouldResume, true);
  assert.equal(mid.isWatched, false);

  const done = computeWatchProgress(1320, 1440);
  assert.equal(done.isWatched, true);
  assert.equal(done.shouldResume, false);
});

test('formatTimecode, formatSkipDelta, and sanitizeSkipPresets handle edge inputs cleanly', () => {
  assert.equal(formatTimecode(65), '1:05');
  assert.equal(formatTimecode(3661), '1:01:01');
  assert.equal(formatSkipDelta(-10), '-10s');
  assert.equal(formatSkipDelta(85), '+85s');

  assert.deepEqual(sanitizeSkipPresets([85, -10, 0, 10, -5, -10, 9999]), [-10, -5, 10, 85, 600]);
  assert.deepEqual(sanitizeSkipPresets([]), DEFAULT_SKIP_PRESETS);
});
