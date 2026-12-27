// A row's arrows whose own names say nothing (class "circle-button"), each alone in an element of the theme's named
// for what it does, or holding the one word "Next" for screen readers: Mackage's journal row
// (<carousel-next-button><button class="circle-button">). They were never tried, so the row had no arrows in the
// copy and the check read "pressing next moves it on the live page, not in the copy" (Shopify reruns, 2026-12-22).
// And a row one line high that shows one message at a time (Steeltown Garage's announcement line, 2026-12-27).
// Usage: node test-scrollers-named-arrow.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordScrollers } = await import('./scrollers.mjs');

const row = (id, prev, next) => `<section id="${id}" data-section-id="${id}" style="position:relative;margin:20px"><div class="ctl">${prev}${next}</div>
<div class="row" style="display:flex;gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;scrollbar-width:none">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div style="flex:0 0 280px;height:200px;background:#9ab;scroll-snap-align:start">${i}</div>`).join('')}</div></section>`;
const PAGE = `<!doctype html><style>body{margin:0}button{width:40px;height:40px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}</style>
${row('a', '<carousel-prev-button><button class="circle-button" data-d="-1"><svg width="14" height="14"></svg></button></carousel-prev-button>', '<carousel-next-button><button class="circle-button" data-d="1"><svg width="14" height="14"></svg></button></carousel-next-button>')}
${row('b', '<button class="circle-button" data-d="-1"><span class="sr-only">Previous</span></button>', '<button class="circle-button" data-d="1"><span class="sr-only">Next</span></button>')}
${row('c', '<button class="circle-button" data-d="-1"><span class="sr-only">Save</span></button>', '<button class="circle-button" data-d="1"><span class="sr-only">Share</span></button>')}
<section id="d" data-section-id="d" style="position:relative;margin:20px"><div class="row" id="rowd" style="display:flex;gap:20px;overflow-x:auto;width:900px;scrollbar-width:none"><div style="position:sticky;left:0;flex:0 0 0;z-index:2;white-space:nowrap"><button is="previous-button" aria-controls="rowd" data-d="-1"></button><button is="next-button" aria-controls="rowd" data-d="1"></button></div>${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div style="flex:0 0 280px;height:200px;background:#9ab;scroll-snap-align:start">${i}</div>`).join('')}</div></section>
<section id="e" data-section-id="e" style="position:relative;margin:20px"><div class="row" id="rowe" style="display:flex;gap:20px;overflow-x:auto;width:900px;scrollbar-width:none"><div style="position:sticky;left:0;flex:0 0 0;z-index:2;white-space:nowrap"><button is="previous-button" data-d="-1"></button><button is="next-button" data-d="1"></button></div>${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div style="flex:0 0 280px;height:200px;background:#9ab;scroll-snap-align:start">${i}</div>`).join('')}</div></section>
<section id="f" data-section-id="f" style="position:relative;margin:0 20px"><div style="display:flex"><button aria-label="Previous Announcement" data-d="-0.5" style="height:26px"></button><div class="row" style="display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:450px;scrollbar-width:none">${[1, 2, 3].map((i) => `<div style="flex:0 0 450px;height:30px;scroll-snap-align:start">Message ${i}</div>`).join('')}</div><button aria-label="Next Announcement" data-d="0.5" style="height:26px"></button></div></section>
<div style="height:1200px"></div>
<script>document.querySelectorAll('button[data-d]').forEach(function(b){b.addEventListener('click',function(){var r=b.closest('section').querySelector('.row');r.scrollBy({left:900*b.dataset.d,behavior:'smooth'})})})</script>`;
const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.setContent(PAGE);
    await recordScrollers(page);
    const got = await page.evaluate(() => Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((i) => [i, document.querySelectorAll('#' + i + ' [data-pv-scr-by]').length])));
    await page.close(); return got;
  };
  assert.deepEqual(await run(''), { a: 2, b: 2, c: 0, d: 2, e: 0, f: 2 }, 'arrows named by their holder element or by their one word are found, and ones inside the row that name the row (aria-controls: Hikeep, 2026-12-23); other buttons are not');
  assert.deepEqual(await run('arrowNames,lowRows'), { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 }, 'without either rule none is tried');
  console.log('scrollers named arrow: ok');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
