import { db } from '../db/db';
import { alphaBBox, canvas, fit, loadImage, makeThumb, toBlob } from './process';

const SIZE = 1024;
export const MODEL_URL = `${import.meta.env.BASE_URL}models/isnet-general-use-q8.onnx`;
const MODEL_CACHE = 'wardrobe-model-v1';

export type ModelState =
  | { kind: 'unknown' }
  | { kind: 'absent' }
  | { kind: 'downloading'; progress: number }
  | { kind: 'ready' }
  | { kind: 'error'; message: string };

let state: ModelState = { kind: 'unknown' };
const listeners = new Set<() => void>();
function setState(s: ModelState) { state = s; listeners.forEach((l) => l()); }
export const modelStore = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => listeners.delete(l); },
};

export class ModelUnavailableError extends Error {}

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { res: (m: Uint8ClampedArray) => void; rej: (e: Error) => void }>();
let loadWaiters: { res: () => void; rej: (e: Error) => void }[] = [];

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./bg.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'progress') setState({ kind: 'downloading', progress: m.loaded / m.total });
    else if (m.type === 'loaded') { setState({ kind: 'ready' }); loadWaiters.forEach((w) => w.res()); loadWaiters = []; }
    else if (m.type === 'done') { setState({ kind: 'ready' }); waiting.get(m.id)?.res(m.mask); waiting.delete(m.id); }
    else if (m.type === 'error') {
      const err = m.phase === 'load' ? new ModelUnavailableError(m.message) : new Error(m.message);
      if (m.phase === 'load') {
        setState({ kind: 'error', message: m.message });
        // A failed load leaves no session; start fresh next time.
        worker?.terminate(); worker = null;
        waiting.forEach((w) => w.rej(err)); waiting.clear();
        loadWaiters.forEach((w) => w.rej(err)); loadWaiters = [];
      } else { waiting.get(m.id)?.rej(err); waiting.delete(m.id); }
    }
  };
  worker.onerror = (e) => {
    const err = new Error(e.message || 'Background removal crashed');
    waiting.forEach((w) => w.rej(err)); waiting.clear();
    worker?.terminate(); worker = null;
  };
  return worker;
}

export async function modelStatus(): Promise<'absent' | 'cached'> {
  if (!('caches' in self)) return 'absent';
  const c = await caches.open(MODEL_CACHE);
  return (await c.match(MODEL_URL)) ? 'cached' : 'absent';
}

export async function refreshModelState(): Promise<void> {
  if (state.kind === 'downloading' || state.kind === 'ready') return;
  setState((await modelStatus()) === 'cached' ? { kind: 'ready' } : { kind: 'absent' });
}

export function downloadModel(): Promise<void> {
  setState({ kind: 'downloading', progress: 0 });
  return new Promise((res, rej) => {
    loadWaiters.push({ res, rej });
    getWorker().postMessage({ type: 'load', modelUrl: MODEL_URL });
  });
}

/** Cut the garment out of a photo. Returns a transparent PNG cropped to the garment, long edge ≤1024. */
export async function removeBackground(original: Blob): Promise<Blob> {
  const img = await loadImage(original);
  const W = img.naturalWidth, H = img.naturalHeight;

  const sq = canvas(SIZE, SIZE);
  const sctx = sq.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0, SIZE, SIZE);
  const pixels = sctx.getImageData(0, 0, SIZE, SIZE).data;

  if (state.kind !== 'ready') setState({ kind: 'downloading', progress: 0 });
  const id = nextId++;
  const mask = await new Promise<Uint8ClampedArray>((res, rej) => {
    waiting.set(id, { res, rej });
    getWorker().postMessage({ type: 'run', id, pixels, modelUrl: MODEL_URL }, [pixels.buffer]);
  });

  // Mask (1024²) -> alpha image -> scaled to the photo's size.
  const m = canvas(SIZE, SIZE);
  const mctx = m.getContext('2d')!;
  const md = mctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < mask.length; i++) { md.data[i * 4 + 3] = mask[i]; }
  mctx.putImageData(md, 0, 0);

  const out = canvas(W, H);
  const o = out.getContext('2d', { willReadFrequently: true })!;
  o.drawImage(img, 0, 0, W, H);
  o.globalCompositeOperation = 'destination-in';
  o.drawImage(m, 0, 0, W, H);

  const box = alphaBBox(o.getImageData(0, 0, W, H).data, W, H) ?? { x: 0, y: 0, w: W, h: H };
  const { w, h } = fit(box.w, box.h, 1024);
  const crop = canvas(w, h);
  crop.getContext('2d')!.drawImage(out, box.x, box.y, box.w, box.h, 0, 0, w, h);
  return toBlob(crop, 'image/png');
}

const jobs = new Map<string, Promise<Blob>>();

/** One cutout per item id at a time; later callers share the same promise. */
export function cutoutJob(id: string, original: Blob): Promise<Blob> {
  let j = jobs.get(id);
  if (!j) {
    j = removeBackground(original);
    jobs.set(id, j);
    j.catch(() => {}).finally(() => setTimeout(() => jobs.delete(id), 60_000));
  }
  return j;
}

let running: Promise<void> | null = null;

/** Cut out every item still waiting for a cutout, one at a time. Safe to call repeatedly. */
export function processPending(): Promise<void> {
  if (running) return running;
  running = (async () => {
    try {
      for (;;) {
        const next = await db.items.where('cutoutStatus').equals('pending').first();
        if (!next) break;
        try {
          const cutout = await cutoutJob(next.id, next.original);
          const thumb = await makeThumb(cutout);
          await db.items.update(next.id, { cutout, thumb, cutoutStatus: 'done', updatedAt: Date.now() });
        } catch (e) {
          jobs.delete(next.id);
          if (e instanceof ModelUnavailableError) break; // stay pending; retry when the model is reachable
          await db.items.update(next.id, { cutoutStatus: 'failed', updatedAt: Date.now() });
        }
      }
    } finally {
      running = null;
    }
  })();
  return running;
}
