/**
 * Clean a soft segmentation mask: keep only the main object(s) and drop speckles.
 * Components smaller than `keepRatio` of the largest one are removed (two shoes both survive).
 */
export function cleanMask(m: Uint8ClampedArray, w: number, h: number, keepRatio = 0.15, grow = 3): Uint8ClampedArray {
  const n = w * h;
  const label = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const stack = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (m[i] <= 127 || label[i] !== -1) continue;
    const id = sizes.length;
    let top = 0, size = 0;
    stack[top++] = i; label[i] = id;
    while (top) {
      const p = stack[--top]; size++;
      const x = p % w, y = (p - x) / w;
      if (x > 0 && m[p - 1] > 127 && label[p - 1] === -1) { label[p - 1] = id; stack[top++] = p - 1; }
      if (x < w - 1 && m[p + 1] > 127 && label[p + 1] === -1) { label[p + 1] = id; stack[top++] = p + 1; }
      if (y > 0 && m[p - w] > 127 && label[p - w] === -1) { label[p - w] = id; stack[top++] = p - w; }
      if (y < h - 1 && m[p + w] > 127 && label[p + w] === -1) { label[p + w] = id; stack[top++] = p + w; }
    }
    sizes.push(size);
  }
  const out = new Uint8ClampedArray(n);
  if (!sizes.length) return out;
  const biggest = Math.max(...sizes);
  const keep = sizes.map((s) => s >= biggest * keepRatio);
  // Kept core, then grow it a few pixels so soft edges next to the object survive.
  const k = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (label[i] >= 0 && keep[label[i]]) k[i] = 1;
  const tmp = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let d = -grow; d <= grow && !v; d++) { const xx = x + d; if (xx >= 0 && xx < w && k[y * w + xx]) v = 1; }
    tmp[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let d = -grow; d <= grow && !v; d++) { const yy = y + d; if (yy >= 0 && yy < h && tmp[yy * w + x]) v = 1; }
    if (v) out[y * w + x] = m[y * w + x];
  }
  return out;
}
