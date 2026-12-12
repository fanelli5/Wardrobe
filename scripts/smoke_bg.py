"""Smoke test: run background removal in headless Chromium against the Vite dev server.

Usage: python3 scripts/smoke_bg.py <photo.jpg> [out.png]
Starts `npx vite --port 5199`, removes the background, checks corners are transparent and the centre is opaque.
"""
import base64, subprocess, sys, time, io
from playwright.sync_api import sync_playwright
from PIL import Image

photo, out = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else '/tmp/smoke_cutout.png')
srv = subprocess.Popen(['npx', 'vite', '--port', '5199', '--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(4)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:5199/Wardrobe/')
        pg.wait_for_load_state('networkidle')
        for _ in range(3):  # Vite may reload once while it optimizes dependencies
            try:
                pg.evaluate("import('/Wardrobe/src/images/bg.ts').then(() => 1)"); time.sleep(2)
                pg.evaluate("import('/Wardrobe/src/images/bg.ts').then(() => 1)"); break
            except Exception:
                pg.wait_for_load_state('networkidle'); time.sleep(2)
        b64 = base64.b64encode(open(photo, 'rb').read()).decode()
        t = time.time()
        res = pg.evaluate("""async (b64) => {
            const m = await import('/Wardrobe/src/images/bg.ts');
            const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
            const blob = await m.removeBackground(new Blob([bytes], {type: 'image/jpeg'}));
            const buf = new Uint8Array(await blob.arrayBuffer());
            let s = ''; for (const x of buf) s += String.fromCharCode(x);
            return {type: blob.type, b64: btoa(s)};
        }""", b64)
        dt = time.time() - t
        im = Image.open(io.BytesIO(base64.b64decode(res['b64']))).convert('RGBA')
        im.save(out)
        w, h = im.size
        a = im.getchannel('A')
        corners = [a.getpixel((0, 0)), a.getpixel((w - 1, 0)), a.getpixel((0, h - 1)), a.getpixel((w - 1, h - 1))]
        centre = a.getpixel((w // 2, h // 2))
        print(f"type={res['type']} size={w}x{h} corners={corners} centre={centre} seconds={dt:.1f} errors={errs}")
        assert res['type'] == 'image/png' and max(corners) < 30 and centre > 200 and not errs, 'smoke failed'
        print('SMOKE OK')
        b.close()
finally:
    srv.terminate()
