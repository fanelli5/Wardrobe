# Wardrobe

A personal digital closet for iPhone. Photograph your clothes, mix and match outfits, and get suggestions based on the season, today's weather, and what you actually wear.

- Free, no accounts, no servers. Everything stays on your phone.
- Works offline once installed.
- Background removal runs on your phone (IS-Net, Apache-2.0).

## Use it

1. Open https://fanelli5.github.io/Wardrobe/ in Safari on your iPhone.
2. Tap Share, then **Add to Home Screen**.
3. Always open Wardrobe from the Home Screen icon. Safari and the Home Screen app keep separate data.
4. Export a backup from Settings now and then. Your closet lives only on your phone.

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run build    # production build in dist/
```

Pushing to `main` builds and deploys to GitHub Pages.

## Credits

- Background removal model: IS-Net general-use by Xuebin Qin et al. (Apache-2.0), uint8-quantized.
- Icons: Lucide (ISC).

MIT licensed.
