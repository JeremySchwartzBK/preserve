// The page itself is never taken for a gallery, even when its class names say "carousel" (One Mag, 2026-11-30).
// Usage: node test-gallery-sel.mjs
import assert from 'node:assert/strict';
import { GALLERY_SEL, launch } from './lib.mjs';
const b = await launch();
const p = await b.newPage();
await p.setContent('<body class="tweak-carousel-auto tweak-slideshow-x"><div class="my-carousel"><img><img></div><div class="gallery-slideshow"></div></body>');
const found = await p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.tagName + '.' + e.className), GALLERY_SEL);
assert.deepEqual(found, ['DIV.my-carousel', 'DIV.gallery-slideshow']);
await b.close();
console.log('gallery-sel: ok');
