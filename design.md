# PhotoPixel design.md — Hallmark redesign of SnapCraft (full, scope app)

Locked system for the PhotoPixel redesign, 2026-12-01. Kyler (Hammer and Pixel
Studios) asked for the Hallmark redesign; the M3E Canvas design is reference
only and its share link is unreadable in M3E Canvas itself.

## Picks

- **Redesign** · full · app screens: Home, Editor, Collage, sheets (Export, Text,
  Stickers, Confirm, Shortcuts, Install) · scope app
- **Before** · Floor 219 FAIL (2a x10, 7a x6, 19, 27 x2, 33 x3, 34 x2, 39a x2,
  48 x191, 63, 76) · Reflex 94 (24b x94, mostly vendored Cropper.js CSS) ·
  WARN 7 · a purple-to-pink gradient system; the home screen structure and the
  tool set are clear and stay
- **Keeps** · every id, handler, field, route and script hook (see
  .hallmark/before.json) · the tool set: Crop, 13 effects, 11 adjust sliders,
  Cutout with Paintbrush first, Text, stickers, draw, borders, undo/redo,
  hold-to-compare, 54 collage layouts, JPG/PNG export · facts: works offline,
  nothing leaves your phone, Hammer and Pixel Studios, Konva.js and Cropper.js
  (MIT), 4096 px cap on phones, desktop workspace at 900 px and up
- **Files** · edit: src/app.css, src/app.html, src/core.js, src/main.js,
  src/editor2.js (strings only), build.py, manifest.webmanifest, sw.js,
  README.md, index.html (rebuilt) · create: design.md, icons/icon.svg (new
  mark), icons/icon-192.png, icon-512.png, maskable variants,
  apple-touch-icon.png, favicon-32.png (all regenerated) · delete: none
- **Theme** · Console, dealt (seed photopixel-dark-photo-editor-09fe) ·
  colourway adapted: accent warm neutral white, not amber · console: graphite
- **Owner rules (hard)** · no purple, no pink, no lavender (#CAC3DC) anywhere ·
  black / dark charcoal, not pitch black · white and neutral greys · at most
  one subtle neutral accent
- **Shape** · draw was Workbench / Counter hero for a landing page; swapped for
  app screens per redesign.md (full depth on an app screen recomposes each
  screen inside its shell; no hero stage, no hero review)
- **Chrome** · edge-aligned top bar kept · bottom tool strip kept, selected tool
  marked by a soft tint and an accent spine · desktop rail, Layers panel and
  status bar kept, retokened
- **Signature** · the photo itself at full fidelity on the deepest step · the
  wordmark set in Host Grotesk 500, solid ink, no gradient · measured readings
  (pixel size, zoom, print size, file size) in Atkinson Hyperlegible Mono
- **Material** · graphite ground in three lightness steps, pale ink, hairline
  panels cut from one surface, Host Grotesk 500 for reading, Atkinson
  Hyperlegible Mono for what was measured · accent warm white for the one
  primary action and the selected state · cool blue for instrument readings
  only · no shadow, glow, bloom or gradient on a surface
- **Job** · try · the action is Edit a Photo, the one primary button on Home ·
  the product at work is the editor itself, captured, not mocked
- **Imagery** · screenshots of the product itself (the app running); no stock
  photos, no drawn illustration past icon size · the logo mark is the product's
  own mark at icon size
- **Copy** · tagline rewritten with no em dash · "Pick 2 to 9 photos" (no en
  dash) · footer split into lines (no middle dots) · every SnapCraft renamed
  PhotoPixel except the internal IndexedDB name `snapcraft`, kept so saved
  stickers survive the rename
- **States** · focus: 2px solid warm white, instant · disabled: opacity 0.55,
  cursor not-allowed, muted ink, native attribute · reduced motion: all
  animation and transition collapse to 0.01ms
- **Pre-emit critique** · P5 H4 E4 S5 R4 V4 · weakest: E and H · the desktop
  rail labels were 10px (under gate 75) and the six strip tools read as six
  equals · fix: rail labels raised to 11px; the selected tool gets a soft tint
  panel and an accent spine so the eye lands on the current tool

## Follow-up pass, 2026-12-01 (bug fixes + control restyle + Clone, restyle depth)

Owner tested on his real phone and reported three bugs plus "too simple
looking with the circles", then clarified the brush was not landing under
his finger and asked for a Picsart-style magnifier and a Clone tool.

- **Bug 1, slider dials** · root cause: the track fill `--p` was the value %
  of the full track, but the thumb centre travels only (track − thumb), so
  the fill missed the thumb by up to half a thumb (14px) at the ends.
  Fix: `slider()` in core.js now computes `--p` from the thumb-centre
  position (RANGE_THUMB = 22, must match the CSS thumb) and repaints on
  resize via ResizeObserver. Verified by the harness: fill meets the thumb
  centre at every value.
- **Bug 2, Cutout zoom ghost** · root cause: a two-finger pinch starts as a
  one-finger brush stroke; in Paintbrush mode that first stroke clears the
  whole mask, and the cancel snapshot (`base`) was taken AFTER the clear, so
  cancelling the pinch made the clear permanent and the subject vanished
  into the 32% overlay ghost. Fix: `base` is snapshotted BEFORE the clear,
  strokes composite from a separate `workBase`, a cancelled first stroke
  reverts `selectStarted`, and a stroke that starts off-image defers the
  clear until a point lands inside the photo. Paint → trim with Erase →
  Confirm/Save still exports the trimmed transparent PNG.
- **Bug 3, crop flattened layers** · root cause: the op pipeline rasterised
  `items`/`draw`/`cutout` ops into the base canvas before the `crop` op ran,
  so after a crop they were pixels, not layers; on desktop,
  `syncLayerSizes()` stretched layer canvases to the new size. Fix:
  `remapOpsForGeometry()` in core.js rewrites layer ops into the
  cropped/rotated frame (positions, rotations incl. flips, sizes, stroke
  points, clone offsets, cutout masks) and moves them after the geometry
  ops; `Ed.commit` calls it, and `Desk.remapGeometry()` crops the desktop
  layer canvases the same way. `lyFlat` stays the only flatten, and it is an
  explicit user action with a confirm dialog. Trade-off recorded: a filter
  or adjust applied BEFORE a layer op no longer affects that layer after a
  crop (the layer op moves after the geometry op, so a filter before it
  applies to the base only); undo restores the pre-crop document exactly.
- **Coordinates** · root cause: Cutout defaulted Offset ON, so `brushPt`
  shifted the brush 70px above the finger for touch. Fix: Cutout now
  defaults Offset OFF (paint lands exactly under the finger); the Offset
  chip still turns it on explicitly. Draw already defaulted off.
- **Magnifier** · `BrushMixin.loupe()` was a 128px circle sampling the
  display. Now a 176×124 rounded-rect box at the top (flips to the bottom
  when the brush is near the top), 2.5x of the screen, with a brush-size
  ring, a crosshair and a total-magnification label (×2.5 at fit, more when
  zoomed in). Shows while stroking on touch in Cutout, Draw and Clone.
- **Control restyle (restyle depth)** · slider thumb is now a 22×30 pill
  with a 2px accent grip line (not a bare circle), 6px track, Firefox's own
  `::-moz-range-progress` is hidden and the track gradient is the fill (v9:
  the visible bar is inset by half a thumb so the grip lands exactly on the
  bar's ends); chips are 44px pills with a selected
  accent spine; swatches get a difference-blend check when selected; slider
  values are mono; Confirm selection and Export PNG are the filled primary.
  Touch targets 44px+ (52px for the main buttons). The Cropper resize
  handles stay round (functional handles, not Cutout controls).
- **Clone tool (new)** · tap to set the source, tap elsewhere to drag the
  clone. Own op `{t:'clone', strokes}` with per-stroke offset, undo/redo
  inside the tool and via Ed undo, a spot in the tool strip after Draw.
  Desktop keeps its own layer-based Clone Stamp (renamed `DeskCloneTool`,
  still on the rail and the S shortcut); the mobile Clone is flagged
  `mobileOnly` so the rail shows one Clone Stamp, not two Clones.
- **Verification** · `~/workspace/photopixel-fix-test.cjs` (Node, real
  pixel-buffer fake canvas): 37 checks, all passing — slider alignment,
  pinch-cancel, off-image stroke, coordinates, crop remap (incl. rot+flip,
  clone offsets), clone op and tool flow. Sloplint static on
  `src/app.html` + `src/app.css`: clean, 0 FAIL / 0 REFLEX / 0 WARN.
- **Leftover purple removed** · the lasso fill was still
  `rgba(214,77,255,.18)`; now warm white. The desktop Clone Stamp source
  marker was `#ffe14a`; now cool blue `#8ab4f8` (Console instrument colour).

## Tokens (Console, accent adapted to warm neutral white)

paper oklch(17% 0.008 250) · paper-2 oklch(21% 0.009 250) · paper-3
oklch(13.5% 0.007 250) · ink oklch(95% 0.005 250) · ink-2 oklch(83% 0.008 250) ·
muted oklch(71% 0.01 250) · rule oklch(31% 0.01 250) · rule-2 oklch(42% 0.012 250) ·
accent (warm white) oklch(88% 0.015 80) · accent-ink oklch(17% 0.008 250) ·
accent-soft oklch(26% 0.01 80) · focus oklch(88% 0.015 80) · cool oklch(77% 0.12 245) ·
cool-soft oklch(29% 0.05 245) · ok oklch(76% 0.15 150) · bad oklch(70% 0.17 25) ·
display/body Host Grotesk 500/400 · outlier Atkinson Hyperlegible Mono ·
radius card 10px, pill 6px · hairline 1px · no shadow.

## Follow-up pass 2, 2026-12-01 (crop zoom + reliable updates, cache v6)
- **Crop zooms in** · owner: "when you crop on something it should zoom in."
  CropTool now zooms the Cropper view into the crop box: after the box stops
  changing (180ms debounce, so it never fights a drag) and immediately on
  release, `zoomToCropBox()` zooms (pivot = box centre, cap 12x) until the box
  fills ~90% of the limiting container side; already close up means no zoom
  out. `zoomable` flipped false -> true, so pinch/wheel zoom also works inside
  Crop. The crop UI is a Cropper.js DOM overlay on top of the Ed canvas, so
  the zoom goes through Cropper's `zoomTo`, not `Ed.view` (zooming Ed.view
  would zoom the hidden canvas behind the overlay). Cropper fires a `crop`
  event for our own zoomTo too, so a `_zooming` flag guards the loop.
  Ratios, Straighten and the crop-apply path are unchanged; `getData()` is in
  image coordinates, so the zoom cannot change the crop result. On exit the
  overlay is destroyed and Ed.view was never touched, so the normal fit view
  is already there. Layers stay separate through a crop (pass 1 remap).
- **Stale PWA fixed** · owner saw "nothing has changed" on his phone while v5
  was live on the server. Root causes: (1) the worker was cache-first for
  navigations, so the first launch after a deploy served the stale shell while
  the new worker installed in the background; (2) the app registered the
  worker fire-and-forget — no updatefound handling, no `reg.update()` calls —
  so a running/resumed PWA never learned a new version existed and never
  reloaded (Android often resumes the app from recents instead of a fresh
  launch); (3) install was one atomic addAll, so a single failed asset could
  block activation of a new worker entirely. Fixes: navigations are now
  network-first (4s timeout, then cached shell), other assets stay
  cache-first; install caches the shell first with per-asset fallback and
  icons best-effort, skipWaiting always runs; the app now watches for updates
  (`updatefound` + `reg.update()` on visibility/focus/30-min interval) and
  shows a "New version available — Reload" banner (`#updBar`, token styling,
  user-tapped reload only, so the beforeunload unsaved-edits guard still
  protects a dirty editor). Offline still works via the cached shell.
- **Verification** · `node --check` on changed JS; crop-zoom math checked by
  hand (fill 0.9 on the limiting side, pivot = box centre, cap 12x, no-op when
  the box is already the whole image); SW logic reviewed against the v5
  failure modes above. Sloplint static sweep to be run before push.

## v7 · Desktop overhaul + high-res export · 2026-12-01
Theme stays Console (locked, no re-deal). Layout deliberately keeps the
classic-Photoshop shape Gerald already knows — tools down the left, options
bar across the top, Layers on the right, familiar names (Crop, Clone Stamp,
Healing Brush, Layers, Opacity) — polished inside that shape, not reinvented.
Light on old hardware: no new animations, no GPU effects; the new work is
static CSS + one hairline canvas frame.
- **Home (was the worst screen)** · v6 desktop review at 1919px: a ~430px
  phone column centred with ~740px empty dark space each side and a dead band
  below the buttons. Now a real dashboard: left column holds the wordmark,
  tagline and the six actions in a 2-up grid; right column (320px) holds a
  sidebar with Your stickers (up to 8 thumbnails from StickerDB, tap opens
  My Stickers), In this editor (tool list with icons), Desktop shortcuts
  (Space pan, +/− zoom, 0 fit, S/J/B/E/C/L, ?). Footer spans the full width.
  Narrow desktop (900–1023px) stacks the sidebar below. Mobile unchanged
  (`.home-actions` is `display:contents` there; sidebar is `desk-only`).
- **Editor shell** · review verdict: genuinely desktop-like, do not rework.
  Kept as-is except two plain spots: (1) ~450px dead space in the Layers
  panel is now a Document block (Working / Original / Print @300 DPI /
  Layers / Zoom, live from `Ed.srcFull` + `outDims()`), plus a layer count
  in the panel header and section labels (Layer / Mask); (2) unused black
  canvas space beside the photo gets a hairline frame so the photo reads as
  a sheet on the mat. Top bar gains a zoom cluster (Fit / − / % / + / 100%,
  click % cycles Fit→200%→Fit); status bar gains a dirty indicator
  (● Unsaved changes / Saved). Zoom % in the status bar is also clickable
  in the top bar only; the bar itself is untouched otherwise.
- **Tool options bars — the top-priority fix** · in every tool the top
  options bar overflowed horizontally and clipped controls at 1919px (and
  worse at 1440px): Cutout "Erase"→"Er", "Preview"→"Pre", Restore/Lasso/
  Invert/Reset + Opacity below the fold of a scrolling strip; Crop
  "YouTube 16:9" sliced by Straighten, 3:4/4:3 invisible with NO scrollbar;
  Adjust "Cool" sliced to a crescent, Fade/Sharpen/Blur/Vignette
  unreachable. Root cause: `#deskOpts .desk-opt-body` was a single
  horizontal flex row and the inner `.row.scroll` strips hid their
  scrollbars (`scrollbar-width:none`). Fix (desktop only): the options body
  now wraps (`flex-wrap:wrap`), every inner row/thumbs strip wraps to full
  width with visible overflow, sliders get `flex:1 1 260px`, the options
  area grows to max 190px with vertical scroll, and the Apply/Cancel
  actions stick to the top. Crop frame, thirds grid, dimmed surround and
  the Cutout hint pill are untouched.
- **Cancel contrast** · Cancel was dark grey text on near-black in all
  three tools (looked disabled, though it worked). Root cause: `.pill`
  sets dark accent-ink text and `.pill.ghost` only overrode the
  background. Fix: `.pill.ghost` now carries `color:var(--color-ink)` —
  a real bug on mobile too, so the fix is global, not desktop-only.
- **High-res export** · Exporter (core.js) gains Original / 2× / 4× on
  desktop only (a `desk-only` seg in the export sheet; mobile always
  Original). Working canvas tops at 2048px long edge, so 4× is real for
  smaller photos. Caps, for memory safety: 4K long edge (4096px) and
  ~16.7 MP total; anything requested above that is clamped and the sheet
  says so ("capped at 4K long edge"). PNG transparency intact for
  cutouts — red highlight is preview-only, unchanged. If `toBlob`
  returns null / throws at a big size (old Safari included), the export
  falls back to Original (1×) and toasts why instead of failing.
  `toBlob` floor is Safari 10.1; the `<a download>` attribute is ignored
  by old Safari (file opens in a tab — the sheet preview lets the user
  long-press/save there). No size option is offered on mobile.
- **Compatibility (Android, iOS, old Mac Safari, dad's desktop, owner's
  laptop — all as saved shortcuts, no native install)** · PWA path
  unchanged: manifest (192/512 + maskable, standalone, `./` scope),
  `apple-touch-icon` (iOS/Mac Safari Add to Home Screen / Add to Dock),
  theme-color, SW network-first navigations + update banner — all still
  live. Icons on the server are still the OLD pink/purple ones; the six
  new pixel-mountain PNGs are local-only until the owner signs in to
  GitHub. Nothing new in v7 uses bleeding-edge APIs: no `100dvh`,
  container queries, `backdrop-filter`, or clipboard. New CSS uses grid /
  flex / `aspect-ratio` (Safari 15+) with an `@supports not
  (aspect-ratio:1)` fixed-height fallback for the sticker thumbs. The
  whole Console palette is `oklch` (Safari 15.4+, pre-existing) — v7 adds
  an `@supports not (color: oklch(...))` block redefining the palette in
  sRGB hex so Safari <15.4 still gets a readable theme; `color-mix`
  (16.2+, pre-existing, hover/active tints only) degrades by being
  ignored. Photo loading used `createImageBitmap` only (Safari 15+) — v7
  adds an `<img>` + object-URL fallback so photos load on older Safari.
  Known old-Safari limits (pre-existing, not v7): `color-mix` tints
  absent <16.2; `:focus-visible` outline absent <15.4; Konva/Cropper
  themselves need a reasonably modern engine. No live old-Mac test was
  possible on this VM — this is a code/API audit, not a device check;
  the owner's dad's Mac is the real gate.
- **Verification** · `node --check` on changed JS; existing harnesses
  (fix-test, cropzoom-test, cutout-red-test) plus a new desktop harness
  (`~/workspace/photopixel-desktop-v7-test.cjs`) covering home grid,
  options wrap, Cancel contrast, export caps/fallback, and the Safari
  fallbacks. Sloplint static sweep to be run before push.

- **Follow-up 3 · 2026-12-01 · crop-zoom once-and-hold + portrait bottom-panel compaction (cache v8)** · Owner: v6 crop-zoom "re-zooms on every drag, worse than before" — flipped to zoom ONCE on open (60ms timer), hold still during any drag (_onCrop is a no-op), re-zoom on release only if the box changed >25% in size or moved mostly out of view (<50% visible); new "Fit full photo" chip restores the open-time fit ratio. Ratios/Straighten/apply path unchanged; layers stay separate. Owner correction: the too-tall bottom UI is in PORTRAIT, not landscape — portrait panel compacted (chips 44→40px, sliders 44→36px, top bar 60→52px, panel cap 46vh→34vh; Cutout panel ~348px→~252px at 390×844, canvas 436→540px). Landscape rules and desktop layout untouched. Harness photopixel-cropzoom-test.cjs rewritten to the new behaviour (47 checks: zoom math, release gating incl. 25% boundary, Fit, portrait CSS, landscape/desktop untouched) + fix-test 37/37 + cutout-red 18/18 + desktop-v7 49/49; sloplint clean (two token violations in the new block fixed with token math).

- **Follow-up 3b · 2026-12-01 · v7 desktop-check nits folded into v8** · (1) Layers panel: `.ly-list` was `flex:1`, so with one layer ~300px of empty stretch sat between the Background card and the Document block — now `flex:0 1 auto;min-height:0`, the list stays one row tall and Document moves up under it; with many layers it shrinks and scrolls. (2) Cutout: Offset + Preview moved from the below-the-fold view row into the tools row, so they are reachable without scrolling on desktop; the view row keeps only the zoom chips (duplicated in the desktop zoom cluster). (3) Tool switch: `Ed.startTool` (mobile) and `startDeskTool` (desktop) now exit the previous tool first — a Crop→Adjust switch no longer leaves the crop frame drawn with no way to dismiss it; the maskbrush pre-condition guard still runs before any switch. Non-issues not chased: My Stickers sheet / "?" overlay in the sandboxed demo (likely IndexedDB environment quirks); home tagline left as-is.

- **Follow-up 4 · 2026-12-01 · Fit actually zooms out + dials land on the ends (cache v9)** · Two v8 emulator findings, both fixed. (1) "Fit full photo" in Crop reset the aspect but the VIEW stayed zoomed in. Root cause, verified against the Cropper 1.7 source: with viewMode 1, `limitCanvas` clamps the canvas to no smaller than the crop box (min canvas = box size, re-derived after every box render), so `zoomTo(fitRatio)` was silently undone whenever the old box was taller/wider than the fit canvas — e.g. a landscape photo in a tall container, where the box can be 650px tall against a 228.6px fit canvas. Fix, in this order: aspect back to the photo's own (Original — it stays aspect-only; Fit also marks the Original chip), shrink the crop box to the fit-size full photo FIRST (re-derives the min canvas to the fit size), then `zoomTo` the fit ratio pivoted on the container centre, then assert the exact fit box once more. The fit ratio is the open-time capture when sane, else recomputed live from the container, so a stale capture can never zoom to the natural size. (2) Cutout Opacity at 100%: the thumb read as sitting at ~92–94% of the track. Root cause: the thumb centre travels only (track − thumb), and the v5 fill tracked the centre against the FULL track width, so at 100% the grip stopped ~4% short of the track end. Fix: the visible bar is now inset by half a thumb on each side (transparent caps in the track gradient), so the bar spans exactly the centre travel and the grip lands exactly on the bar's ends at 0/100%; `--p` is the grip position in px (thumb/2 + value% × (track − thumb)), computed in `slider()` from the same `--thumb` var the CSS uses (22px base, 20px in the portrait panel) — one source of truth, the v5/v8 22-vs-20 mismatch cannot recur. A `background-size/position` inset was tried first and REJECTED: measured in Chromium, Blink anchors a gradient line to the positioning area's origin, so a positioned tile left the fill 10px short of the grip; the gradient-stop form was verified instead. Firefox's own `::-moz-range-progress` is now hidden (the track gradient is the fill). Trade-off: the bar's ends are square (the inset defeats the 3px box radius) — a 3px corner on a 6px bar, accepted. Verification: pixel-measured in headless Chromium with the thumb hidden (fill ends exactly at the grip at 70%, fill covers the whole bar at 100%, grip on the bar ends at 0/100%) + a visual screenshot; harnesses: fix-test 44/44 (T1 rewritten to the new model), cropzoom-test 59/59 incl. a new Fit-zooms-out regression test (tall box vs landscape photo), cutout-red 18/18, desktop-v7 57/57.
