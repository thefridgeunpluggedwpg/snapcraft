#!/usr/bin/env python3
"""Rebuild index.html from src/, inlining Konva.js and Cropper.js.

Needs: npm install konva@10.9.0 cropperjs@1.7.0
(or set SNAPCRAFT_MODULES to a node_modules folder that already has them).

The published index.html in this repo is already built. You only need this
script if you change src/.
"""
from pathlib import Path
import os, re, sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
NM = Path(os.environ.get('SNAPCRAFT_MODULES') or (ROOT / 'node_modules'))

def read(p):
    return Path(p).read_text(encoding='utf-8')

def main():
    konva_js = NM / 'konva' / 'konva.min.js'
    crop_js = NM / 'cropperjs' / 'dist' / 'cropper.min.js'
    crop_css = NM / 'cropperjs' / 'dist' / 'cropper.min.css'
    if not konva_js.exists() or not crop_js.exists():
        sys.exit(
            'Missing Konva.js or Cropper.js.\n'
            'From this folder run: npm install konva@10.9.0 cropperjs@1.7.0\n'
            'Or set SNAPCRAFT_MODULES to a node_modules path that has them.'
        )

    konva = read(konva_js)
    cropjs = read(crop_js)
    cropcss = read(crop_css)
    klic_path = NM / 'konva' / 'LICENSE'
    clic_path = NM / 'cropperjs' / 'LICENSE'
    klic = read(klic_path) if klic_path.exists() else (
        'MIT License\n\nOriginal work Copyright (C) 2011 - 2013 by Eric Rowell (KineticJS)\n'
        'Modified work Copyright (C) 2014 - present by Anton Lavrenov (Konva)'
    )
    clic = read(clic_path) if clic_path.exists() else (
        'The MIT License (MIT)\n\nCopyright 2015-present Chen Fengyuan'
    )
    ver = re.search(r'v[\d.]+', konva[:800])
    konva_ver = ver.group(0) if ver else 'v10.9.0'

    crop_over = """
.cropper-view-box{outline:2px solid var(--color-ink);outline-color:var(--color-ink)}
.cropper-line{background-color:transparent}
.cropper-point{width:26px!important;height:26px!important;background:var(--color-ink);border-radius:50%;opacity:1;box-shadow:0 1px 6px var(--color-paper-3)}
.cropper-point.point-e,.cropper-point.point-w{width:14px!important;height:34px!important;border-radius:7px;margin-top:-17px}
.cropper-point.point-n,.cropper-point.point-s{width:34px!important;height:14px!important;border-radius:7px;margin-left:-17px}
.cropper-point.point-e{right:-7px}.cropper-point.point-w{left:-7px}.cropper-point.point-n{top:-7px}.cropper-point.point-s{bottom:-7px}
.cropper-point.point-ne{right:-13px;top:-13px}.cropper-point.point-nw{left:-13px;top:-13px}.cropper-point.point-se{right:-13px;bottom:-13px}.cropper-point.point-sw{left:-13px;bottom:-13px}
.cropper-point.point-se:before{display:none}
.cropper-modal{background:var(--color-paper-3);opacity:.6}
"""
    js = '\n'.join(read(SRC / f) for f in ['core.js', 'editor.js', 'editor2.js', 'collage.js', 'desktop.js', 'main.js'])
    html = f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#22242a">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400;500&family=Atkinson+Hyperlegible+Mono:wght@400;500&display=swap" rel="stylesheet">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="PhotoPixel">
<meta name="application-name" content="PhotoPixel">
<meta name="description" content="PhotoPixel is an offline photo editor and collage maker by Hammer and Pixel Studios. Nothing leaves your phone.">
<title>PhotoPixel</title>
<link rel="icon" type="image/png" sizes="32x32" href="./icons/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png">
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
<link rel="manifest" href="./manifest.webmanifest">
<!--
PhotoPixel — photo editor and collage maker by Hammer and Pixel Studios.
Copyright (c) 2026 Hammer and Pixel Studios. Released under the MIT License (see LICENSE).
Single self-contained page. Runs offline after the first load. No server, no analytics.
Photos stay on this device.

Third-party code bundled in this file (all MIT licensed). Full texts also in THIRD-PARTY-NOTICES:
 * Konva.js {konva_ver} — https://konvajs.org
{klic}
 * Cropper.js 1.7 — https://github.com/fengyuanchen/cropperjs
{clic}
 * StackBlur 0.5 (inside Konva.js) — Copyright (c) 2010 Mario Klingemann, MIT.
   The full StackBlur license text is kept in the Konva.js source below and in THIRD-PARTY-NOTICES.
-->
<style>{cropcss}
{crop_over}
{read(SRC / 'app.css')}</style>
</head><body>
{read(SRC / 'app.html')}
<script>/* Konva.js (MIT) */
{konva}</script>
<script>/* Cropper.js (MIT) */
{cropjs}</script>
<script>
{js}
</script>
</body></html>
"""
    dest = ROOT / 'index.html'
    dest.write_text(html, encoding='utf-8')
    print('built', dest, dest.stat().st_size // 1024, 'KB')

if __name__ == '__main__':
    main()
