// A Swiper carousel whose arrows the site never handed to Swiper (an add-on's own buttons, which call Swiper from code
// the copy drops): a control labelled next or previous beside the carousel, inside a box holding no other carousel, is
// taken as its arrow by our slider script (Dé Gé Courtage's Elfsight reviews row, Webflow round 2, 2026-12-11).
// Where two carousels share the box, a labelled control is nobody's.
// Usage: node test-swiper-near-arrows.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const sw = (id) => `<div class="swiper swiper-initialized" id="s${id}" data-pv-swiper='${JSON.stringify({ id, effect: 'slide', speed: 0, loop: false, autoplay: 0, autoHeight: false, spv: 2, gap: 0 })}'>
<div class="swiper-wrapper">${[0, 1, 2, 3, 4].map((i) => `<div class="swiper-slide">${i}</div>`).join('')}</div></div>`;
const arrows = `<div aria-label="Previous" role="button" class="prev">&lt;</div><div aria-label="Next" role="button" class="next">&gt;</div>`;
const page = `<!doctype html><html><head><style>body{margin:0}.swiper{width:600px;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;height:60px;background:#ccc}</style></head><body>
<div class="reviews"><div class="inner"><div class="box">${sw(0)}</div>${arrows}</div></div>
<div class="pair">${sw(1)}${sw(2)}${arrows}</div>${SLIDER_SCRIPT}</body></html>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const p = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await p.setContent(page); await p.waitForTimeout(200);
  const x = (id) => p.evaluate((id) => Math.round(new DOMMatrix(getComputedStyle(document.querySelector(`#s${id} .swiper-wrapper`)).transform).m41), id);
  await p.locator('.reviews .next').click(); await p.waitForTimeout(100);
  assert.equal(await x(0), -300, 'the labelled "next" beside the carousel moves it on');
  await p.locator('.reviews .prev').click(); await p.waitForTimeout(100);
  assert.equal(await x(0), 0, 'and "previous" moves it back');
  await p.locator('.pair .next').click(); await p.waitForTimeout(100);
  assert.deepEqual([await x(1), await x(2)], [0, 0], 'a control shared by two carousels is left alone');
  console.log('swiper near arrows: ok');
} finally { await browser.close(); }

// Slides an add-on left as empty placeholders are no stops, and a carousel that plays by itself opens on its first slide.
{
  const slides = ['', '', 'a', 'b', 'c', 'd', '', ''].map((t, i) => `<div class="swiper-slide${i === 4 ? ' swiper-slide-active' : ''}">${t ? `<p>${t}</p>` : '<div class="skeleton"></div>'}</div>`).join('');
  const html = `<!doctype html><html><head><style>body{margin:0}.swiper{width:600px;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;height:60px}.skeleton{height:20px;background-image:linear-gradient(90deg,#eee,#ddd)}</style></head><body>
<div class="reviews"><div class="swiper swiper-initialized" data-pv-swiper='${JSON.stringify({ id: 0, effect: 'slide', speed: 0, loop: false, autoplay: 60000, autoHeight: false, spv: 2, gap: 0 })}'><div class="swiper-wrapper" style="transform:translate3d(-1200px,0px,0px)">${slides}</div></div>
<div aria-label="Next" role="button" class="next">&gt;</div></div>${SLIDER_SCRIPT}</body></html>`;
  const browser2 = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
  try {
    const p = await browser2.newPage({ viewport: { width: 1000, height: 600 } });
    await p.setContent(html); await p.waitForTimeout(200);
    const seen = () => p.evaluate(() => { const b = document.querySelector('.swiper').getBoundingClientRect(); return [...document.querySelectorAll('.swiper-slide')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= b.left - 1 && r.right <= b.right + 1; }).map((e) => e.textContent).join(','); });
    assert.equal(await seen(), 'a,b', 'opens on the first filled slides, not where it was saved and not on placeholders');
    for (let k = 0; k < 2; k++) { await p.locator('.next').click(); await p.waitForTimeout(100); }
    assert.equal(await seen(), 'c,d', 'moves through the filled slides');
    await p.locator('.next').click(); await p.waitForTimeout(100);
    assert.equal(await seen(), 'a,b', 'and goes round to the first, never on to a blank stretch');
    console.log('swiper placeholders: ok');
  } finally { await browser2.close(); }
}
