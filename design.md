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

## Tokens (Console, accent adapted to warm neutral white)

paper oklch(17% 0.008 250) · paper-2 oklch(21% 0.009 250) · paper-3
oklch(13.5% 0.007 250) · ink oklch(95% 0.005 250) · ink-2 oklch(83% 0.008 250) ·
muted oklch(71% 0.01 250) · rule oklch(31% 0.01 250) · rule-2 oklch(42% 0.012 250) ·
accent (warm white) oklch(88% 0.015 80) · accent-ink oklch(17% 0.008 250) ·
accent-soft oklch(26% 0.01 80) · focus oklch(88% 0.015 80) · cool oklch(77% 0.12 245) ·
cool-soft oklch(29% 0.05 245) · ok oklch(76% 0.15 150) · bad oklch(70% 0.17 25) ·
display/body Host Grotesk 500/400 · outlier Atkinson Hyperlegible Mono ·
radius card 10px, pill 6px · hairline 1px · no shadow.
