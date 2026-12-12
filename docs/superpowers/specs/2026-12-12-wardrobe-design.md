# Wardrobe: Design

Date: 2026-12-12
Owner: Anthony Fanelli (GitHub: fanelli5)
Repo: github.com/fanelli5/Wardrobe (public, MIT)
Status: Approved by owner 2026-12-12 ("Ok, i like it. Start building.")

## 1. Intent and why

Anthony wants a personal digital closet on his iPhone 17 Pro. He photographs every clothing item he owns, then uses the app day to day to put outfits together by mixing and matching his own pieces. The app also suggests outfits from the current season and today's weather, and those suggestions should get better over time by learning his personal taste from what he actually wears.

It is inspired by Wardrowbe and Libre Closet, but both need a server (and Wardrowbe relies on AI services). Anthony wants something that costs $0 forever, that he fully owns (his code on his GitHub), and that needs no syncing between devices.

Success looks like: he can add a new purchase in a few seconds, build an outfit with a few swipes each morning, and the app feels smooth and professional, like a polished native app.

## 2. Goals

- Catalog every wardrobe item with a photo, with the background removed automatically.
- Mix and match outfits slot by slot (shirt, pants, shoes, etc.), with any slot allowed to be empty.
- Suggest outfits filtered by today's weather and the season, ranked by learned personal taste.
- Learn taste from what he logs as worn and what he rejects.
- Adding new items later must be fast: photo, pick slot, save.
- Smooth, professional UI with subtle animation.
- Work offline after first load. All data stays on the phone.

## 3. Non-goals

- Syncing between devices, accounts, or logins.
- Fashion trends of any kind (explicitly rejected by owner).
- Paid AI services, cloud vision, or any server-side processing.
- Automatic lookup of store listings from a photo (not doable at $0; manual workaround below).
- Sharing outfits socially.
- A native iOS app (possible later; this is the web app beta).

## 4. Anti-goals (failure even if it technically works)

- Anything that costs money now or later.
- Losing his closet data (photos and history are hours of work to recreate).
- Feeling janky, laggy, or "web-app cheap" on the iPhone.
- Making item entry tedious (many required fields, slow saves).
- Over-animated UI that gets in the way.

## 5. Constraints

- **$0 hard line.** No paid hosting, APIs, or developer accounts.
- **Owner's computer is Windows (Surface Pro 9), no Mac.** Rules out native iOS builds for now.
- **Target device: iPhone 17 Pro, Safari, installed to Home Screen.** Must look and feel right there first. Desktop browsers only need to not break.
- **Hosting: GitHub Pages from the public repo fanelli5/Wardrobe** (GitHub Free includes Pages for public repos). Site URL will be `https://fanelli5.github.io/Wardrobe/`, so the build must use base path `/Wardrobe/`.
- **License: MIT.** Every dependency and any bundled or downloaded model must have an MIT-compatible license (MIT, Apache-2.0, ISC, BSD, OFL for fonts). This rules out AGPL libraries such as `@imgly/background-removal`.
- **iOS storage facts (checked against WebKit/MDN docs):**
  - Home Screen web apps are exempt from Safari's 7-day storage cap.
  - The app can request persistent storage (`navigator.storage.persist()`), which exempts it from eviction.
  - Quota is large (roughly 60% of disk per origin on iOS 17+).
  - **Safari and the Home Screen app do NOT share storage.** The owner must always use the Home Screen icon. The app should detect when it is running in a Safari tab (not standalone) and show a one-time explainer.

## 6. Approaches considered

| Approach | Trade-offs | Verdict |
|---|---|---|
| **A. Installable web app (PWA), all data on the phone, hosted on GitHub Pages** | $0, owner's own code, works offline, no server. Data lives only on the phone, so it needs backup/export. Some native polish (haptics, share-sheet target) is unavailable. | **Chosen** |
| B. Fork Libre Closet | Mature organizer, but it needs a server (Docker), and it's AGPL while the owner chose MIT. | Rejected |
| C. Fork Wardrowbe | Full-featured, MIT, but needs a server (Docker Compose), and its smart features rely on AI services. | Rejected |
| D. Native iOS app | Best feel, but needs a Mac to build and $99/yr to avoid reinstalling every 7 days. Breaks $0 and his hardware. | Rejected for now; revisit later |

Owner agreed to the web app as a beta.

## 7. Decided by the owner

- Name: **Wardrobe**.
- Repo: public, MIT, `fanelli5/Wardrobe`.
- Outfit slots: shirt, pants, belt, shoes, socks, hat, sunglasses, watch, sweatshirt/jacket, coat. Any slot may be empty (N/A). Custom slots can be added later.
- Main use: picking his own outfit by mixing and matching. Suggestions help but are secondary.
- No trends. Suggestions use season and weather only, plus learned taste.
- Taste is personal and can't be written as rules. The app should learn it over time.
- Automatic background removal for every item, run **once per item**, and the cutout is saved.
- Store product images are welcome as a source: he saves the image from the store's page (or takes a screenshot) and adds it like any photo.
- $0 hard line.
- Engineering and UI decisions are delegated to Claude as principal engineer and UI/UX lead. He wants it smooth and professional with subtle animations, using his UI/UX Pro Max database.

## 7a. Assumptions made when the owner said to start building

The owner did not answer these three questions, so the builder made the calls:
- **Photos:** flat-lay, hanging, or store images. Photos of clothes being worn are out of scope for v1.
- **One item, several slots:** each item has a primary slot plus optional "Also works as" slots (for example, an overshirt usable as Shirt or Jacket).
- **Scale:** designed for 500+ items (thumbnails in lists, a backup streamed item by item).
- **Bad cutouts:** "Redo cutout" and "Use original photo" in v1. A touch brush editor is deferred.

## 8. The product

### 8.1 Navigation

Bottom tab bar with 4 tabs and a raised center Add button:

`Today | Closet | (+) | History | Settings`

The tab bar respects the iPhone safe area (home indicator). Tab switches use a short fade with a small (8px) vertical offset.

### 8.2 Today (the main screen)

```
┌──────────────────────────────┐
│ Sat, Dec 12      ☁ 34° / 22° │  weather chip (tap: details)
│ Cold, light snow             │
├──────────────────────────────┤
│ HAT         [ none ][🧢][🧢]  │  each slot = horizontal snap row
│ COAT        [🧥][🧥][ none ]  │  center item = selected
│ JACKET      [🧥][🧥][🧥]      │  lock icon at row end
│ SHIRT       [👕][👕][👕]      │
│ WATCH       [⌚][⌚][ none ]   │
│ BELT        ...              │
│ PANTS       ...              │
│ SOCKS       ...              │
│ SHOES       ...              │
├──────────────────────────────┤
│  [ ✦ Suggest ]  [ Wearing this ]
└──────────────────────────────┘
```

- One row per slot, in body order top to bottom: hat, sunglasses, coat, sweatshirt/jacket, shirt, watch, belt, pants, socks, shoes. Custom slots slot into the order the owner sets in Settings.
- Each row is a horizontal, snap-scrolling strip of that slot's item cutouts. The centered item is the selection. Every row starts with a "None" card so any slot can be empty.
- Rows with no items yet show a quiet "Add a [slot]" prompt instead of a strip.
- **Lock** per row: a locked slot keeps its pick when Suggest runs ("keep these jeans, suggest the rest").
- **Suggest**: fills unlocked slots with the best-ranked combination (see 8.6). Pressing again shows the next-best distinct combination. Rows animate to their new pick.
- **Wearing this**: logs today's outfit (one log per day; logging again the same day replaces it after a confirm). Short success animation.
- **Thumbs down** (small control near Suggest, visible only right after a suggestion): rejects the current suggestion and records negative feedback.
- On first open of the day, Today pre-fills with the top suggestion. If an outfit was already logged today, it shows that outfit instead.
- Swipes happen only inside rows, never from the screen edge, to avoid fighting iOS gestures.

### 8.3 Closet

- Grid of item cutouts on a neutral card background, grouped by slot with sticky section headers.
- Filter chips at the top: All plus each slot.
- Shows a count per slot.
- Tap an item to open its detail sheet: large cutout, toggle to the original photo, editable fields, times worn, last worn, Redo cutout, Use original instead, Archive, Delete (with confirm).
- Archived items are hidden from Today and suggestions but kept in history.

### 8.4 Add item (the + button)

Flow, designed to take a few seconds:

1. Sheet slides up with two choices: **Take photo** or **Choose from Photos**. (Store images and screenshots come in through Choose from Photos.)
2. Owner picks the **slot** (large tappable chips). This is the only required field.
3. **Save** is available immediately. Background removal runs in the background. The item appears right away with a subtle shimmer until its cutout is ready, then crossfades to the cutout.
4. Optional fields on the same sheet (collapsed under "More details"): name, color, warmth (light / medium / heavy), seasons (spring, summer, fall, winter; default all), notes.
5. "Add another" keeps the sheet open on step 1 for batch entry. This matters for the first big catalog session.

### 8.5 History

- Reverse-chronological list of logged outfits, each shown as a compact row of cutouts with the date.
- Tap a day to open that outfit, with an option to load it into Today.
- Small stats section: most worn items, items not worn in 60+ days, items never worn.

### 8.6 Suggestions and learning

**Weather input:** Open-Meteo (free, no API key) daily forecast for the owner's location: high, low, apparent temperature, precipitation, weather code. Location comes from the phone's geolocation (asked once) or a city set manually in Settings (Open-Meteo geocoding). Units default to °F. The forecast is cached, so the app still works offline with the last forecast.

**Temperature bands (by the day's apparent high):**

| Band | Apparent high |
|---|---|
| Hot | 80°F and up |
| Warm | 65 to 79°F |
| Cool | 50 to 64°F |
| Cold | 35 to 49°F |
| Freezing | below 35°F |

**Rules (filters, not taste):**
- Coat slot: suggested in Cold and Freezing, otherwise left as None.
- Sweatshirt/jacket slot: suggested in Cool, Cold, Freezing. In Warm it's suggested only if the low is 15°F or more below the high.
- Item warmth vs band: heavy items aren't suggested in Hot/Warm, and light items aren't suggested as the outer layer in Cold/Freezing. Items with no warmth set are allowed in every band.
- Season tag: items are only suggested in their tagged seasons (default: all). Season comes from the date and the device's hemisphere (from latitude).
- Sunglasses: suggested when the weather code is clear or mostly clear.
- Shirt, pants, and shoes are always filled when items exist. Belt, socks, watch, and hat are filled from learned taste (see below). If he has usually worn a slot in this band, it gets filled.

**Taste learning (on-device, no AI):**
- Every logged outfit adds +1 to the affinity of every pair of items in it, and +1 to each item's affinity with the current temperature band.
- A thumbs down on a suggestion adds -1 to the pairs that suggestion introduced (pairs that weren't in locked or already-chosen slots).
- Recency penalty: items worn in the last few days score lower, so the same outfit doesn't repeat back to back.
- Slot usage: per band, track how often each optional slot was filled, to decide whether to fill it.
- Ranking: generate a few hundred random valid candidates, score each (sum of pair affinities + band affinity - recency penalty + small random jitter), and present the best. "Suggest" again walks down the ranked list, skipping near-duplicates.
- Cold start: with no history, scores are near zero, so suggestions are essentially random within the rules. That's expected and gets better as he logs.

Exact constants (weights, decay, number of candidates) are left to the builder, tuned so behavior matches this section.

### 8.7 Settings

- Location: use current location, or set a city.
- Units: °F / °C.
- Slots: rename, reorder, hide, add custom slots (each custom slot is optional / may be empty).
- **Backup**: Export (single file containing all data and images) and Import (merge or replace, with confirm). Shows the date of the last backup.
- Storage: shows space used, and whether persistent storage was granted.
- Background removal: shows whether the model is downloaded, with a "Download now" button (recommend Wi-Fi) and "Re-run on all items without a cutout."
- About: version, link to the GitHub repo.

### 8.8 Backup reminders

Since data lives only on the phone, a gentle, dismissible banner appears on Today if there's no backup in the last 30 days, or after 10 new items since the last backup. It's never modal.

## 9. Design system (revised after owner review of mockup v1)

Mockup v1 (warm stone + gold, DM Sans, all-caps tracked labels, identical rounded cards with soft shadows, flat clip-art garments) was rejected by the owner as looking "AI-generated." v2 fixes this. The principle: **the clothes are the design; the UI should look like a well-made native iOS app and otherwise get out of the way.**

- **Type:** the iPhone system font (SF Pro via `-apple-system`). Native, crisp, no download. iOS-style large titles (34pt bold), 17pt body, 13 to 15pt secondary. Sentence case everywhere. No all-caps labels, no letter-spaced eyebrows.
- **Color (light):** canvas `#FFFFFF`, surface `#F3F3F1` (photo tiles, secondary buttons), ink `#16181D`, secondary text `#6A6D74`, hairlines `#E6E6E2`.
- **Accent:** loden green `#36533F` (from wool loden cloth), used only for active tab, "+" actions, Keep state, the selected slot chip, and the logged confirmation.
- **Dark mode:** follows the iPhone setting. iOS-native blacks and greys: canvas `#000000`, surface `#1C1C1E`, grouped cells `#2C2C2E`, secondary text `#98989F`, accent lightened to `#8DB597`.
- **Photos:** cutouts sit directly on the canvas (Today) or on soft surface tiles (Closet), with at most a faint drop shadow in light mode. No card borders, no boxed shadows.
- **Today rows:** the left column shows the slot name and the selected item's name, plus a "Keep" toggle (this replaces the lock icon). The strip shows large cutouts (about 96pt). Neighbors are dimmed and scaled down, and the strip edges fade out.
- **Controls:** iOS conventions. "+" in the top-right of the nav bar (no raised center tab button), a 4-tab bar (Today, Closet, History, Settings) with a blurred translucent background, grouped list cells in sheets, and Cancel/Save in the sheet header.
- **Copy:** plain sentences ("34° and cloudy, low of 22°", "Wear this outfit", "Logged for today", "Nothing yet / Add a watch"). No middle-dot meta strings.
- **Icons:** Lucide (ISC) or equivalent line icons at iOS sizes.
- **Motion:** the same subtle tier as before (150 to 300ms, interruptible, honors reduced motion). The signature moment is Suggest re-spinning the unkept rows with a short stagger.
- **Touch and layout:** 44pt minimum targets, safe-area insets, no edge swipes.

Reference: `mockup v2` (sent to owner 2026-12-12) is the visual source of truth for layout and styling.

## 10. Technical design

### 10.1 Stack (Claude's calls as principal engineer)

- **React + TypeScript, built with Vite.**
- **Motion** (`motion`, MIT) for animation.
- **Dexie** (Apache-2.0) over IndexedDB for data and image blobs.
- **vite-plugin-pwa** (MIT) for the service worker, offline caching, and the web app manifest.
- **Transformers.js** (`@huggingface/transformers`, Apache-2.0) for in-browser background removal, run in a Web Worker.
- **Lucide React** (ISC) for icons. **@fontsource/dm-sans** (OFL) for self-hosted fonts.
- A small zip library with an MIT-compatible license for the backup file (for example `fflate`, MIT).
- **Vitest** for unit tests. **Playwright** for smoke tests at an iPhone-sized viewport.
- Deployed to GitHub Pages by a GitHub Actions workflow on every push to `main`.

All versions are pinned at build time. Licenses are checked before adding any dependency (Section 5).

### 10.2 Data model

- **Item:** id, slotId, name?, color?, warmth? (light|medium|heavy), seasons (subset of 4, default all), notes?, original image blob, cutout image blob?, thumbnail blob, cutoutStatus (pending|done|failed|skipped), archived, createdAt, updatedAt.
- **Slot:** id, name, order, hidden, isCustom. The 10 default slots are seeded on first run.
- **OutfitLog:** id, date (local YYYY-MM-DD, unique), picks (slotId to itemId or none), weather snapshot (band, high, low, code), source (manual|suggestion|edited-suggestion).
- **Affinity:** pair key (sorted itemId pair) to score. Item-band key to score.
- **Feedback:** stored as affinity changes. A raw event log is optional, but useful for recomputing.
- **Settings:** location, units, last backup date, model status, onboarding flags.
- **Schema versioning** via Dexie versions, so future updates migrate data without loss.

### 10.3 Images

- On add: downscale the original (long edge around 1600px, JPEG) before storing, to keep storage sane.
- Cutout: transparent PNG (or WebP if Safari encodes it reliably; builder verifies), long edge around 1024px, auto-cropped to the garment's bounding box with small padding, so items line up consistently in rows.
- Thumbnail (about 400px) for grids and rows.
- Each cutout is generated once and saved. It's regenerated only on "Redo cutout."

### 10.4 Background removal

- Runs on the phone in a Web Worker via Transformers.js, using WebGPU when available and WASM otherwise.
- **Model choice requires a spike on the actual iPhone before committing.** The candidate must be Apache-2.0/MIT licensed and work on general objects (not portrait-only models like MODNet). A reviewer reported that ORMBG is tuned for photos of people, so it is no longer the lead candidate (not independently verified). IS-Net general-use (the model rembg ships as `isnet-general-use`) produced clean cutouts on 27 real clothing photos in a server-side test on 2026-12-12; its license and a browser-ready ONNX build still need to be confirmed. The builder may find a smaller Apache-licensed alternative. Pass criteria on iPhone 17 Pro: clean cutouts on clothing photos, under about 10 seconds per item, and no tab crash from memory.
- The model is downloaded once on first use (with a progress indicator) and cached for offline use. Settings offers "Download now."
- Failure handling: if removal fails or the model isn't available (offline before first download), the item is saved with its original photo and cutoutStatus=pending. Pending items are retried automatically the next time the model is available. The owner can also choose "Use original instead."
- If no model passes the spike, ship with the original photos plus a manual "tap to remove background later" path, and report back to the owner rather than silently downgrading.

### 10.5 Offline and install

- Service worker precaches the app shell. The model is cached on first download. Weather falls back to the last cached forecast.
- Manifest: name "Wardrobe," standalone display, theme colors for light and dark, proper app icons (including the apple-touch-icon). The icon is a simple monochrome mark (a hanger) in the stone palette.
- On first launch in a Safari tab (not standalone), show a short "Add to Home Screen" explainer, including the warning that Safari and the Home Screen app keep separate data.
- Request persistent storage on first launch from the Home Screen.

### 10.6 Privacy

- Photos, items, history, and taste data never leave the phone.
- Outbound network calls are limited to: the app's own files (GitHub Pages), the one-time model download, and Open-Meteo (approximate coordinates, or the city name for geocoding).

## 11. Testing and verification

- Unit tests for the suggestion engine (rules per band, locks, affinity updates, recency, cold start), date/season logic, and backup round-trip (export then import gives identical data).
- Playwright smoke tests at an iPhone-sized viewport: add item, mix outfit, suggest, log, export/import.
- Real-device check on the owner's iPhone after deploy: install to Home Screen, persistence after closing the app, background removal speed and quality, offline launch.
- Accessibility pass: contrast in both modes, 44pt targets, reduced motion, VoiceOver labels on icon buttons.

## 12. Left to the builder

- Exact background-removal model (after the spike), image sizes, and formats.
- Suggestion constants and the candidate-generation details.
- Component and state structure, routing approach, file layout.
- Exact dark-mode token values and the warm muted-foreground swap (must meet contrast).
- Icon artwork details.
- Empty states and microcopy, in a plain, friendly tone.

## 13. Delivery

- Built in the repo `fanelli5/Wardrobe` on `main`, deployed to `https://fanelli5.github.io/Wardrobe/`.
- Background-removal spike first. Then data layer and Add flow, then Today, then suggestions, then Closet, History, and Settings/backup, then polish.
- Nothing is pushed to the public repo without the owner's go-ahead to start building.
