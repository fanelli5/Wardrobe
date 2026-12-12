export interface Box { x: number; y: number; w: number; h: number }

/** Tight box around pixels with alpha > threshold, padded by 4% of the image's long edge and clamped. */
export function alphaBBox(data: Uint8ClampedArray, w: number, h: number, threshold = 40): Box | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = Math.round(0.04 * Math.max(w, h));
  const nx0 = Math.max(0, x0 - pad), ny0 = Math.max(0, y0 - pad);
  const nx1 = Math.min(w, x1 + 1 + pad), ny1 = Math.min(h, y1 + 1 + pad);
  return { x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 };
}

/** Decode any image the browser understands (JPEG, PNG, HEIC on Safari), honoring EXIF orientation. */
export async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // Revoke after decode; the decoded image stays usable for drawing.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function fit(w: number, h: number, maxEdge: number): { w: number; h: number } {
  const k = Math.min(1, maxEdge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function toBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), type, quality));
}

/** Downscale a camera/library photo to a 1600px long edge JPEG. */
export async function prepareOriginal(file: Blob): Promise<Blob> {
  const img = await loadImage(file);
  const { w, h } = fit(img.naturalWidth, img.naturalHeight, 1600);
  const c = canvas(w, h);
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return toBlob(c, 'image/jpeg', 0.85);
}

/** Small preview for lists. PNG keeps transparency for cutouts. */
export async function makeThumb(b: Blob, size = 400): Promise<Blob> {
  const img = await loadImage(b);
  const { w, h } = fit(img.naturalWidth, img.naturalHeight, size);
  const c = canvas(w, h);
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return b.type === 'image/png' ? toBlob(c, 'image/png') : toBlob(c, 'image/jpeg', 0.8);
}
