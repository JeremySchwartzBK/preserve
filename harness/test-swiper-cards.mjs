// A stack of cards (Swiper's "cards" effect) keeps its look in the copy and turns when swiped or pressed on (build.mjs
// SLIDER_SCRIPT). The row of such a slideshow does not move: each card carries its own place, tilt and depth by how far
// it is from the one in front. Moved as a plain row, the stack stood shifted aside and a swipe emptied it (The Creator
// Accountant's reviews on a phone, 2026-12-22). A stack whose saved cards cannot be read is left exactly as saved.
// Made-up page, saved the way Swiper leaves one. Usage: node test-swiper-cards.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const W = 280, at = 1;
const look = (k) => (k === 0 ? `translate3d(${-at * W}px, 0px, 0px) rotateZ(0deg) scale(1)` : null);
const card = (i) => { const k = i - at, pct = [-7.25, 0, 7.25, 13, 17.25][k + 1]; const tf = look(k) || `translate3d(calc(${pct}% ${i ? '- ' + i * W : '+ 0'}px), 0px, ${-100 * Math.abs(k)}px) rotateZ(${2 * k}deg) scale(1)`;
  return `<div class="swiper-slide${k === 0 ? ' swiper-slide-active' : ''}" id="c${i}" style="width:${W}px;z-index:${6 - Math.abs(k)};transform:${tf}">Card ${i}<div class="swiper-slide-shadow" style="opacity:${Math.min(1, Math.abs(k))}"></div></div>`; };
const page0 = (cards, cfg) => `<!doctype html><body style="margin:0"><style>.swiper{width:${W}px;margin:40px 60px;overflow:visible}.swiper-wrapper{display:flex;position:relative;width:100%;height:300px}
.swiper-slide{flex-shrink:0;height:300px;background:#88c;transition-property:transform;transform-origin:center bottom}.swiper-slide-shadow{position:absolute;inset:0;background:rgba(0,0,0,.2);pointer-events:none}</style>
<div class="swiper swiper-cards swiper-initialized swiper-horizontal" id="s" data-pv-swiper='${JSON.stringify(cfg)}'><div class="swiper-wrapper" id="w" style="transform:translate3d(0px,0px,0px)">${cards}</div></div>
<div class="swiper-button-next" id="n" style="width:30px;height:30px;background:#333"></div>${SLIDER_SCRIPT}</body>`;
const CFG = { id: 0, effect: 'cards', speed: 100, loop: false, autoplay: 0, spv: 1, gap: 0 };

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 500 } });
  await page.setContent(page0([0, 1, 2, 3, 4].map(card).join(''), CFG)); await page.waitForTimeout(300);
  const front = () => page.evaluate(() => { const cs = [...document.querySelectorAll('.swiper-slide')]; const f = cs.slice().sort((a, b) => b.style.zIndex - a.style.zIndex)[0]; return { id: f.id, left: Math.round(f.getBoundingClientRect().left), active: f.classList.contains('swiper-slide-active'), row: document.getElementById('w').style.transform.replace(/\s/g, ''), tilt: cs.map((c) => (/rotateZ\((-?[\d.]+)deg/.exec(c.style.transform) || [])[1]).join(',') }; });
  let f = await front();
  assert.deepEqual([f.id, f.left, f.active, f.row], ['c1', 60, true, 'translate3d(0px,0px,0px)'], 'at rest the saved card is in front, in the box, and the row has not moved: ' + JSON.stringify(f));
  assert.equal(f.tilt, '-2,0,2,4,6', 'each card keeps its tilt');
  await page.click('#n'); await page.waitForTimeout(400); f = await front();
  assert.deepEqual([f.id, f.left, f.active, f.row], ['c2', 60, true, 'translate3d(0px,0px,0px)'], 'the arrow brings the next card to the front, in the same place: ' + JSON.stringify(f));
  assert.equal(f.tilt, '-2,-2,0,2,4', 'and every card takes the look of its new place in the stack');
  await page.mouse.move(120, 200); await page.mouse.down(); await page.mouse.move(320, 200, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(400); f = await front();
  assert.equal(f.id, 'c1', 'a swipe back turns it back: ' + JSON.stringify(f));
  assert.equal(await page.evaluate(() => document.getElementById('c1').querySelector('.swiper-slide-shadow').style.opacity), '0', 'the card in front carries no shadow');

  // Cards saved some other way are left alone, row and all.
  await page.setContent(page0([0, 1, 2].map((i) => `<div class="swiper-slide${i === 1 ? ' swiper-slide-active' : ''}" id="c${i}" style="width:${W}px;z-index:${3 - i};transform:matrix(1, 0, 0, 1, ${-i * W}, 0)">Card ${i}</div>`).join(''), CFG)); await page.waitForTimeout(300);
  await page.click('#n'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.getElementById('c1').style.transform + '|' + document.getElementById('w').style.transform.replace(/\s/g, '')), `matrix(1, 0, 0, 1, ${-W}, 0)|translate3d(0px,0px,0px)`, 'a stack that cannot be read stays as saved');
  console.log('ok: a stack of cards keeps its look and turns');
} finally { await browser.close(); }
