import { cleanMask } from './mask';

function grid(w: number, h: number, rects: [number, number, number, number, number][]) {
  const m = new Uint8ClampedArray(w * h);
  for (const [x0, y0, x1, y1, v] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * w + x] = v;
  return m;
}

test('cleanMask removes small specks and keeps the main object', () => {
  const m = grid(50, 50, [[10, 10, 30, 30, 255], [45, 45, 47, 47, 255]]);
  const c = cleanMask(m, 50, 50);
  expect(c[20 * 50 + 20]).toBe(255);
  expect(c[46 * 50 + 46]).toBe(0);
});

test('cleanMask keeps two similar objects (a pair of shoes)', () => {
  const m = grid(60, 30, [[2, 5, 22, 25, 255], [35, 5, 55, 25, 255]]);
  const c = cleanMask(m, 60, 30);
  expect(c[15 * 60 + 10]).toBe(255);
  expect(c[15 * 60 + 45]).toBe(255);
});

test('cleanMask keeps soft edge pixels next to the object', () => {
  const m = grid(40, 40, [[10, 10, 30, 30, 255], [30, 10, 32, 30, 90]]);
  expect(cleanMask(m, 40, 40)[20 * 40 + 31]).toBe(90);
});
