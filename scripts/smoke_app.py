"""End-to-end smoke test in headless Chromium at iPhone size against the Vite dev server.

Usage: python3 scripts/smoke_app.py <photos_dir> <out_dir>
photos_dir holds JPEGs named <slot>_<anything>.jpg (slot = shirt, pants, shoes, jacket, coat, hat).
Adds every photo, waits for cutouts, then screenshots each screen in light and dark mode.
"""
import glob, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

photos, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
NAMES = {'shirt': 'Shirt', 'pants': 'Pants', 'shoes': 'Shoes', 'jacket': 'Jacket', 'coat': 'Coat', 'hat': 'Hat'}
srv = subprocess.Popen(['npx', 'vite', '--port', '5199', '--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
errors = []
try:
    time.sleep(4)
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 402, 'height': 874}, device_scale_factor=2, color_scheme='light')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'open-meteo' not in m.text and 'ERR_' not in m.text else None)
        pg.goto('http://localhost:5199/Wardrobe/')
        pg.wait_for_load_state('networkidle'); time.sleep(3)
        pg.reload(); pg.wait_for_load_state('networkidle'); time.sleep(1)
        pg.screenshot(path=f'{out}/01-today-empty.png')
        files = sorted(glob.glob(f'{photos}/*.jpg'))
        pg.get_by_role('button', name='Add item').first.click()
        time.sleep(0.6)
        pg.screenshot(path=f'{out}/02-add-sheet.png')
        for i, f in enumerate(files):
            slot = os.path.basename(f).split('_')[0]
            pg.locator('input[aria-label="Choose photo"]').set_input_files(f)
            pg.get_by_role('radio', name=NAMES[slot], exact=True).click()
            if i == 0:
                pg.wait_for_selector('text=Background removed on your phone.', timeout=180000)
                pg.screenshot(path=f'{out}/03-add-cutout.png')
            pg.get_by_role('button', name='Save and add another').click()
            pg.wait_for_selector('input[aria-label="Choose photo"]', state='attached', timeout=20000)
        pg.get_by_role('button', name='Done').click()
        time.sleep(0.6)
        # wait for all cutouts
        for _ in range(240):
            n = pg.evaluate("""async () => { const m = await import('/Wardrobe/src/db/db.ts'); return m.db.items.where('cutoutStatus').equals('pending').count(); }""")
            if n == 0: break
            time.sleep(1)
        pg.get_by_role('tab', name='Closet').click(); time.sleep(0.8)
        pg.screenshot(path=f'{out}/04-closet.png')
        pg.get_by_role('tab', name='Today').click(); time.sleep(1)
        pg.screenshot(path=f'{out}/05-today.png')
        # Swipe the shirt row by one item and check the label follows (review finding I3)
        before = pg.evaluate("[...document.querySelector('[aria-label=\"Shirt choices\"]').querySelectorAll('.it')].findIndex(e => e.classList.contains('sel'))")
        pg.evaluate("(() => { const s = document.querySelector('[aria-label=\"Shirt choices\"]'); s.scrollBy({left: 102}); })()")
        time.sleep(1.0)
        after = pg.evaluate("[...document.querySelector('[aria-label=\"Shirt choices\"]').querySelectorAll('.it')].findIndex(e => e.classList.contains('sel'))")
        print('swipe label', before, '->', after)
        assert before != after, 'swipe did not change the pick'
        # Keep the shirt, then Suggest twice: the shirt must not change (review finding C1)
        pg.get_by_role('button', name='Keep shirt').click()
        for _ in range(2):
            pg.get_by_role('button', name='Suggest').click(); time.sleep(1.2)
        kept = pg.evaluate("[...document.querySelector('[aria-label=\"Shirt choices\"]').querySelectorAll('.it')].findIndex(e => e.classList.contains('sel'))")
        assert kept == after, f'Keep failed: {after} -> {kept}'
        pg.get_by_role('tab', name='Closet').click(); time.sleep(0.4)
        pg.get_by_role('tab', name='Today').click(); time.sleep(0.8)
        assert pg.get_by_role('button', name='Keep shirt').get_attribute('aria-pressed') == 'true', 'draft lost on tab switch'
        print('keep + tab switch OK')
        pg.screenshot(path=f'{out}/06-today-suggest.png')
        pg.get_by_role('button', name='Wear this outfit').click(); time.sleep(0.5)
        pg.screenshot(path=f'{out}/07-today-logged.png')
        for tab in ['History', 'Settings']:
            pg.get_by_role('tab', name=tab).click(); time.sleep(0.8)
            pg.screenshot(path=f'{out}/08-{tab.lower()}.png', full_page=False)
        pg.emulate_media(color_scheme='dark')
        for tab in ['Today', 'Closet', 'History', 'Settings']:
            pg.get_by_role('tab', name=tab).click(); time.sleep(0.8)
            pg.screenshot(path=f'{out}/09-dark-{tab.lower()}.png')
        b.close()
    print('errors:', errors)
    print('SMOKE OK' if not errors else 'SMOKE HAD ERRORS')
finally:
    srv.terminate()
