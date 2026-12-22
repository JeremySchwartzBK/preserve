// A header that swaps one class for another once the page scrolls (Guardian's React header: "theme--dark" goes and
// "theme--light" comes past 41 px). With only the new class put on, the copy kept both and its header stayed dark
// over the white page (custom-built sites, round 1, 2026-12-22). The class that goes is marked "!name" and taken off
// from its depth down by our stand-in.
// Usage: node test-header-scroll-swap.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { headerScroll } from './capture.mjs';
import { HEADER_SCROLL_SCRIPT } from './build.mjs';
const page = (code) => `<!doctype html><html><head><style>body{margin:0;height:4000px}header{position:sticky;top:0;height:80px}
.dark{color:rgb(255,255,255)}.light{color:rgb(0,0,0)}.dark.light{color:rgb(255,255,255)}</style></head><body>
<header class="nav dark"><a>Guardian</a></header>${code}</body></html>`;
const site = `<script>addEventListener('scroll',function(){var h=document.querySelector('header');h.classList.toggle('dark',scrollY<=40);h.classList.toggle('light',scrollY>40)})</script>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(page(site));
  const r = await headerScroll(p);
  assert.deepEqual([...r.marks].sort(), ['!dark@41', 'light@41'], `found both classes and their depth: ${r.marks}`);
  const mark = await p.evaluate(() => document.querySelector('header').getAttribute('data-pv-hscroll'));
  await p.setContent(page('').replace('<header class="nav dark"', `<header class="nav dark" data-pv-hscroll='${mark}'`) + HEADER_SCROLL_SCRIPT);
  const look = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(80); return p.evaluate(() => [document.querySelector('header').className, getComputedStyle(document.querySelector('header')).color]); };
  assert.deepEqual(await look(0), ['nav dark', 'rgb(255, 255, 255)'], 'top of the page: as it arrived');
  assert.deepEqual(await look(300), ['nav light', 'rgb(0, 0, 0)'], 'scrolled: the old class gone, the new one on');
  assert.deepEqual(await look(20), ['nav dark', 'rgb(255, 255, 255)'], 'back near the top: as it was');
  console.log('header scroll swap: ok');
} finally { await b.close(); }
