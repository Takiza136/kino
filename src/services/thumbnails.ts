import type { VideoRecord } from '../../lib/parser.d.mts';
import type { ThumbnailMeta } from '../types/app.ts';

const DB_NAME = 'kino_thumbnails_v1';
const DB_VERSION = 1;
const STORE_NAME = 'thumbnails';
const THUMB_WIDTH = 288;
const THUMB_HEIGHT = 162;
const EXTRACT_TIMEOUT_MS = 4500;

export function buildThumbCacheKey(video: Pick<VideoRecord, 'id' | 'modifiedAt'>): string {
  return `${video.id}:${video.modifiedAt}`;
}

function openThumbDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadCachedThumbnails(): Promise<Record<string, ThumbnailMeta>> {
  const db = await openThumbDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result: Record<string, ThumbnailMeta> = {};
        const items = (req.result || []) as ThumbnailMeta[];
        for (const item of items) {
          if (item?.cacheKey) result[item.cacheKey] = item;
        }
        resolve(result);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    } finally {
      db.close();
    }
  });
}

export async function saveThumbnailsBatchToCache(items: ThumbnailMeta[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openThumbDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const meta of items) {
        store.put(meta);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    } finally {
      db.close();
    }
  });
}

export async function clearThumbnailCache(): Promise<void> {
  const db = await openThumbDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    } finally {
      db.close();
    }
  });
}

function drawCoverFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): void {
  const vw = video.videoWidth || THUMB_WIDTH;
  const vh = video.videoHeight || THUMB_HEIGHT;
  const targetRatio = THUMB_WIDTH / THUMB_HEIGHT;
  const srcRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (srcRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else if (srcRatio < targetRatio) {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  ctx.fillStyle = '#0F1012';
  ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}

function encodeCanvasAsync(canvas: HTMLCanvasElement): Promise<string | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          resolve(typeof reader.result === 'string' ? reader.result : null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      },
      'image/webp',
      0.72
    );
  });
}

/**
 * Extracts a lightweight 16:9 thumbnail frame & real duration without blocking GPU readback.
 */
export function extractVideoThumbnail(video: VideoRecord): Promise<ThumbnailMeta> {
  const cacheKey = buildThumbCacheKey(video);

  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';

    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timer);
      el.onloadedmetadata = null;
      el.onseeked = null;
      el.onerror = null;
      el.pause();
      el.removeAttribute('src');
      el.load();
    };

    const finish = (meta: ThumbnailMeta) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(meta);
    };

    const timer = window.setTimeout(() => {
      const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
      finish({
        cacheKey,
        dataUrl: null,
        duration,
        width: el.videoWidth || null,
        height: el.videoHeight || null,
        status: 'unsupported',
        updatedAt: Date.now(),
      });
    }, EXTRACT_TIMEOUT_MS);

    el.onerror = () => {
      finish({
        cacheKey,
        dataUrl: null,
        duration: null,
        width: null,
        height: null,
        status: 'unsupported',
        updatedAt: Date.now(),
      });
    };

    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      if (!el.videoWidth || !el.videoHeight) {
        finish({
          cacheKey,
          dataUrl: null,
          duration: dur || null,
          width: null,
          height: null,
          status: 'unsupported',
          updatedAt: Date.now(),
        });
        return;
      }

      // Seek ~16% in (min 20s) so we land cleanly past black fade-ins without needing GPU getImageData stalls
      const targetSec =
        dur > 25 ? Math.min(Math.max(dur * 0.16, 20), dur - 5) : Math.min(1.5, dur * 0.45);
      try {
        el.currentTime = targetSec;
      } catch {
        finish({
          cacheKey,
          dataUrl: null,
          duration: dur || null,
          width: el.videoWidth,
          height: el.videoHeight,
          status: 'unsupported',
          updatedAt: Date.now(),
        });
      }
    };

    el.onseeked = () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
      const vw = el.videoWidth || null;
      const vh = el.videoHeight || null;
      const canvas = document.createElement('canvas');
      canvas.width = THUMB_WIDTH;
      canvas.height = THUMB_HEIGHT;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        finish({
          cacheKey,
          dataUrl: null,
          duration: dur,
          width: vw,
          height: vh,
          status: 'unsupported',
          updatedAt: Date.now(),
        });
        return;
      }

      try {
        drawCoverFrame(el, canvas, ctx);
        // Release video decoder immediately before async WebP encode
        el.pause();
        el.removeAttribute('src');
        el.load();

        encodeCanvasAsync(canvas).then((dataUrl) => {
          finish({
            cacheKey,
            dataUrl,
            duration: dur,
            width: vw,
            height: vh,
            status: dataUrl ? 'ready' : 'unsupported',
            updatedAt: Date.now(),
          });
        });
      } catch {
        finish({
          cacheKey,
          dataUrl: null,
          duration: dur,
          width: vw,
          height: vh,
          status: 'unsupported',
          updatedAt: Date.now(),
        });
      }
    };

    el.src = video.streamUrl;
  });
}
