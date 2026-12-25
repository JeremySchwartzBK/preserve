// A fan of cards (Swiper's "creative" effect) keeps its place in the copy and turns when its arrows are pressed
// (build.mjs SLIDER_SCRIPT). The row of such a slideshow stays where the site put it: each card carries its own place,
// depth and size by how far it is from the one in front. Moved as a plain row, the whole fan slid out of its box, the
// section stood empty and the arrows brought nothing into view (a studio's row of nine cards, spot check 4 rerun,
// 2026-12-23). The site's own rules there also put the two cards beside the front one under the rest, so the card seen
// behind on each side is the one two along: the copy keeps that through every turn.
// Made-up page, saved the way Swiper leaves a looping fan. Usage: node test-swiper-fan.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const W = 200, N = 5, D = 2, at = D;                       // five cards, two copies at each end, the first real one in front
const order = [3, 4, 0, 1, 2, 3, 4, 0, 1];
const card = (r, i) => { const k = i - at, dup = i < D || i >= D + N;
  const tf = k === 0 ? `translate3d(${-i * W}px, 0px, 0px) scale(1)` : `translate3d(${i ? `calc(${k < 0 ? -80 : 80}% - ${i * W}px)` : `${k < 0 ? -80 : 80}%`}, 0px, -500px) scale(0.8)`;
  return `<div class="swiper-slide${dup ? ' swiper-slide-duplicate' : ''}${k === 0 ? ' swiper-slide-visible swiper-slide-active' : k === -1 ? ' swiper-slide-visible swiper-slide-prev' : k === 1 ? ' swiper-slide-visible swiper-slide-next' : ''}" id="c${i}" data-swiper-slide-index="${r}" style="width:${W}px;z-index:${order.length - Math.abs(k)};transform:${tf}">Card ${r}</div>`; };
const page0 = (extra = '') => `<!doctype html><body style="margin:0"><style>.box{width:600px;margin:20px 0;perspective:1200px}.swiper-wrapper{display:flex;position:relative;width:100%;height:260px;transform-style:preserve-3d}
.swiper-slide{flex-shrink:0;height:260px;background:#7a9;outline:1px solid #234;transition-property:transform}.swiper-slide-prev,.swiper-slide-next{z-index:3!important}.swiper-slide-active{z-index:20!important}</style>
<div class="box swiper-creative swiper-3d swiper-initialized swiper-horizontal" id="s" ${extra} data-pv-swiper='${JSON.stringify({ id: 0, effect: 'creative', speed: 100, loop: true, autoplay: 0, spv: 3, gap: 0 })}'>
<div class="swiper-wrapper" id="w" style="transform:translateX(calc(50% - ${W / 2}px))">${order.map(card).join('')}</div></div>
<button id="n" data-pv-swiper-next="0">next</button><button id="p" data-pv-swiper-prev="0">prev</button>${SLIDER_SCRIPT}</body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 700, height: 400 } });
  await page.setContent(page0()); await page.waitForTimeout(300);
  // The card in front, where it sits, the card seen behind it on each side, and whether the row was moved.
  const see = () => page.evaluate(() => { const top = (x) => { const e = document.elementsFromPoint(x, 150).find((e) => e.classList.contains('swiper-slide')); return e ? e.textContent : '-'; };
    const a = document.querySelector('.swiper-slide-active'), r = a.getBoundingClientRect();
    return { front: a.textContent, left: Math.round(r.left), width: Math.round(r.width), behind: top(150) + '|' + top(450), row: document.getElementById('w').style.transform, mid: top(300) }; });
  const ROW = `translateX(calc(50% - ${W / 2}px))`;
  let v = await see();
  assert.deepEqual([v.front, v.mid, v.left, v.width, v.row], ['Card 0', 'Card 0', 200, 200, ROW], 'at rest the saved card is in front, in the middle of the box, and the row is where the site put it: ' + JSON.stringify(v));
  assert.equal(v.behind, 'Card 3|Card 2', 'the card seen behind on each side is the one two along, as the site\'s rules have it');
  await page.click('#n'); await page.waitForTimeout(400); v = await see();
  assert.deepEqual([v.front, v.mid, v.left, v.width, v.row], ['Card 1', 'Card 1', 200, 200, ROW], 'the arrow brings the next card to the front, in the same place: ' + JSON.stringify(v));
  assert.equal(v.behind, 'Card 4|Card 3', 'and the cards behind are again the ones two along');
  await page.click('#p'); await page.click('#p'); await page.waitForTimeout(500); v = await see();
  assert.deepEqual([v.front, v.left, v.behind], ['Card 4', 200, 'Card 2|Card 1'], 'back past the first card the fan goes round to the last: ' + JSON.stringify(v));
  for (let i = 0; i < 7; i++) { await page.click('#n'); await page.waitForTimeout(260); } v = await see();
  assert.deepEqual([v.front, v.left, v.behind, v.row], ['Card 1', 200, 'Card 4|Card 3', ROW], 'and on round the loop, never off into an empty stretch: ' + JSON.stringify(v));

  // The window narrower: the cards take the width the site's rules give them, and the fan still sits in the middle.
  await page.addStyleTag({ content: '.box{width:450px!important}.swiper-slide{width:150px!important}' });
  await page.evaluate(() => { document.getElementById('w').style.transform = 'translateX(calc(50% - 75px))'; }); await page.setViewportSize({ width: 500, height: 400 }); await page.waitForTimeout(300);
  await page.click('#n'); await page.waitForTimeout(400); v = await see();
  assert.deepEqual([v.front, v.left, v.width], ['Card 2', 150, 150], 'at another width each card moves by the width it has now: ' + JSON.stringify(v));

  // With the switch off the row is played as a plain one, as before.
  await page.setViewportSize({ width: 700, height: 400 }); await page.setContent(page0('data-pv-nofan=""')); await page.waitForTimeout(300);
  assert.notEqual((await see()).row, ROW, 'data-pv-nofan leaves the row to the plain path');
  console.log('ok: a fan of cards keeps its place and turns');
} finally { await browser.close(); }
