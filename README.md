# SnapCraft

**Open the app:** https://thefridgeunpluggedwpg.github.io/snapcraft/

Photo editor and collage maker by Hammer and Pixel Studios. It runs in your browser, installs to your phone’s home screen, and keeps every photo on your device. No account, no server, no analytics.

## Install on your phone

1. Open the link above in **Safari on iPhone** or **Chrome on Android**.
2. Tap **Install SnapCraft**.
   - **Android and desktop Chrome:** confirm the install prompt.
   - **iPhone:** tap **Share**, then **Add to Home Screen**.
3. After the first load, SnapCraft works offline.

You can also use it in the browser without installing.

## What it does

Crop and straighten, 13 effects, 11 adjust sliders, manual cutout, text, stickers, draw, borders, undo and redo, hold-to-compare, 54 collage layouts, and JPG or PNG export.

## Source

The live app is `index.html` (one file, libraries inlined) plus the small PWA files: `manifest.webmanifest`, `sw.js`, and `icons/`. Editable source is in `src/`. To rebuild after editing source:

```bash
npm install konva@10.9.0 cropperjs@1.7.0
python3 build.py
```

## License

SnapCraft is MIT, Copyright 2026 Hammer and Pixel Studios. See [LICENSE](LICENSE).

Third-party libraries (also MIT), with notices kept in the app file:

- Konva.js 10.9.0 — Copyright (C) 2011–2013 Eric Rowell (KineticJS); Copyright (C) 2014–present Anton Lavrenov (Konva)
- Cropper.js 1.7 — Copyright 2015–present Chen Fengyuan
- StackBlur 0.5 (bundled inside Konva.js) — Copyright (c) 2010 Mario Klingemann

Full texts are in [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES).
