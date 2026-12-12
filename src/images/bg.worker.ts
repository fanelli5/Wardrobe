/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';
import { cleanMask } from './mask';

const SIZE = 1024;
const CACHE = 'wardrobe-model-v1';
let session: ort.InferenceSession | null = null;

ort.env.wasm.numThreads = 1;

type In = { type: 'load'; modelUrl: string } | { type: 'run'; id: number; pixels: Uint8ClampedArray; modelUrl: string };

async function fetchModel(url: string): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Model download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) postMessage({ type: 'progress', loaded: got, total });
  }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } }));
  return buf.buffer;
}

async function ensure(url: string) {
  if (session) return session;
  const bytes = await fetchModel(url);
  session = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return session;
}

self.onmessage = async (e: MessageEvent<In>) => {
  const m = e.data;
  try {
    const s = await ensure(m.modelUrl);
    if (m.type === 'load') { postMessage({ type: 'loaded' }); return; }
    const px = m.pixels;
    const n = SIZE * SIZE;
    const input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      input[i] = px[i * 4] / 255 - 0.5;
      input[n + i] = px[i * 4 + 1] / 255 - 0.5;
      input[2 * n + i] = px[i * 4 + 2] / 255 - 0.5;
    }
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
    const raw = out[s.outputNames[0]].data as Float32Array;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const v = raw[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = hi - lo || 1;
    const mask = new Uint8ClampedArray(n);
    // Normalize, then stretch so faint background noise drops out and the garment stays solid.
    for (let i = 0; i < n; i++) {
      const v = (raw[i] - lo) / span;
      mask[i] = Math.min(1, Math.max(0, (v - 0.25) / 0.5)) * 255;
    }
    const clean = cleanMask(mask, SIZE, SIZE);
    postMessage({ type: 'done', id: m.id, mask: clean }, { transfer: [clean.buffer] });
  } catch (err) {
    const phase = session ? 'run' : 'load';
    postMessage({ type: 'error', id: m.type === 'run' ? m.id : -1, phase, message: String((err as Error)?.message ?? err) });
  }
};
