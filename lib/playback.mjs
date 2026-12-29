export const DEFAULT_SKIP_PRESETS = [-10, -5, 10, 85];
export const WATCHED_THRESHOLD = 0.9;
export const RESUME_MIN_SECONDS = 5;

export function computeSeekTarget(currentTime, duration, deltaSeconds) {
  const safeCurrent = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const safeDelta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
  const raw = safeCurrent + safeDelta;

  if (Number.isFinite(duration) && duration > 0) {
    return Math.max(0, Math.min(duration, raw));
  }
  return Math.max(0, raw);
}

export function computeWatchProgress(currentTime, duration, updatedAt = Date.now()) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safePosition =
    Number.isFinite(currentTime) && currentTime > 0
      ? safeDuration > 0
        ? Math.min(currentTime, safeDuration)
        : currentTime
      : 0;

  const ratio = safeDuration > 0 ? safePosition / safeDuration : 0;
  const percent = Math.round(Math.max(0, Math.min(100, ratio * 100)));
  const isWatched = safeDuration > 0 && ratio >= WATCHED_THRESHOLD;
  const shouldResume = !isWatched && safePosition >= RESUME_MIN_SECONDS && safeDuration > 15;

  return {
    position: Number(safePosition.toFixed(2)),
    duration: Number(safeDuration.toFixed(2)),
    percent,
    isWatched,
    shouldResume,
    updatedAt,
  };
}

export function formatTimecode(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  const secStr = seconds < 10 ? `0${seconds}` : String(seconds);
  if (hours > 0) {
    const minStr = minutes < 10 ? `0${minutes}` : String(minutes);
    return `${hours}:${minStr}:${secStr}`;
  }
  return `${minutes}:${secStr}`;
}

export function formatSkipDelta(deltaSeconds) {
  const val = Math.round(Number(deltaSeconds) || 0);
  return val >= 0 ? `+${val}s` : `${val}s`;
}

export function sanitizeSkipPresets(presets) {
  if (!Array.isArray(presets)) return [...DEFAULT_SKIP_PRESETS];
  const valid = [];
  const seen = new Set();

  for (const raw of presets) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n) || n === 0) continue;
    const clamped = Math.max(-600, Math.min(600, n));
    if (seen.has(clamped)) continue;
    seen.add(clamped);
    valid.push(clamped);
  }

  if (valid.length === 0) return [...DEFAULT_SKIP_PRESETS];
  return valid.sort((a, b) => a - b);
}
