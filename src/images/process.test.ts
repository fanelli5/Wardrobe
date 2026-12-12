import { alphaBBox } from './process';

function mask(w: number, h: number, box: [number, number, number, number]) {
  const d = new Uint8ClampedArray(w * h * 4);
  const [x0, y0, x1, y1] = box;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d[(y * w + x) * 4 + 3] = 255;
  return d;
}

test('alphaBBox finds the opaque region and pads it by 4% of the long edge', () => {
  const b = alphaBBox(mask(200, 100, [50, 20, 150, 80]), 200, 100);
  expect(b).toEqual({ x: 42, y: 12, w: 116, h: 76 });
});

test('alphaBBox clamps padding to the image', () => {
  expect(alphaBBox(mask(100, 100, [0, 0, 100, 100]), 100, 100)).toEqual({ x: 0, y: 0, w: 100, h: 100 });
});

test('alphaBBox returns null for a fully transparent image', () => {
  expect(alphaBBox(new Uint8ClampedArray(10 * 10 * 4), 10, 10)).toBeNull();
});
