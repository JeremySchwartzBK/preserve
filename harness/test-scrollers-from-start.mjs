// A row an earlier step of the capture left at its far end: its forward arrow has nothing to do there, so only the
// back arrow was found, and the copy's row could go back and never forward (Little Cup Coffee's Instagram row, held
// for lost arrows; Shopify working set 2026-12-23). The row is put at its start before its arrows are tried.
// Usage: node test-scrollers-from-start.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordScrollers } = await import('./scrollers.mjs');
const PAGE = `<!doctype html><style>body{margin:0}button{width:40px;height:40px}</style>
<section id="a" data-section-id="a" style="position:relative;margin:20px"><div class="ctl"><button class="nav nav--prev" aria-label="Previous posts" data-d="-1">&lt;</button><button class="nav nav--next" aria-label="Next posts" data-d="1">&gt;</button></div>
<div class="row" style="display:flex;gap:20px;overflow-x:auto;width:900px;scrollbar-width:none">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div style="flex:0 0 280px;height:200px;background:#9ab">${i}</div>`).join('')}</div></section>
<div style="height:1200px"></div>
<script>var r=document.querySelector('.row'),p=document.querySelector('.nav--prev');function ends(){p.style.display=r.scrollLeft<=1?'none':''}r.addEventListener('scroll',ends);ends();
document.querySelectorAll('button[data-d]').forEach(function(b){b.addEventListener('click',function(){r.scrollBy({left:600*b.dataset.d,behavior:'smooth'})})})</script>`;
const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'rowsFromStart'; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.setContent(PAGE);
    await page.evaluate(() => { const r = document.querySelector('.row'); r.scrollLeft = r.scrollWidth; }); await page.waitForTimeout(200);
    await recordScrollers(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-scr-by]')].map((b) => b.className.split('--')[1] + ' ' + b.getAttribute('data-pv-scr-by').split(':').pop()).sort());
    await page.close(); return got;
  };
  const on = await run(false);
  assert.equal(on.length, 2, 'both arrows are found: ' + JSON.stringify(on));
  assert.ok(on.some((x) => /^next /.test(x) && !/-/.test(x)) && on.some((x) => /^prev -/.test(x)), 'forward and back: ' + JSON.stringify(on));
  const off = await run(true);
  assert.ok(!off.some((x) => /^next/.test(x)), 'rule off: the forward arrow is not found at the far end: ' + JSON.stringify(off));
  console.log('scrollers from start: ok');
} finally { await browser.close(); }
process.exit(0);
