// A Swiper row with its arrows inside it: after a drag, the first press of "next" moves the row (it was swallowed as
// "the click that ends the drag" and did nothing), and an arrow's aria-disabled follows the row's ends
// (Lachenaie's product row, Shopify round 2). Usage: node test-swiper-drag-then-arrow.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><style>body{margin:0}.swiper{width:800px;position:relative}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;width:395px;height:200px;margin-right:10px;background:#ccd}
.arrow{position:absolute;top:-0px;width:40px;height:40px;background:#333;z-index:2}.swiper-button-next{right:0}.swiper-button-prev{right:50px}</style>
<div class="swiper swiper-initialized swiper-horizontal" data-pv-swiper='{"id":0,"effect":"slide","speed":0,"loop":false,"autoplay":0,"spv":2,"gap":10}'><div class="swiper-wrapper">${Array.from({ length: 6 }, (_, i) => `<div class="swiper-slide${i ? '' : ' swiper-slide-active'}"><a href="/p${i}">card ${i}</a></div>`).join('')}</div>
<div class="arrow swiper-button-prev swiper-button-disabled" role="button" aria-disabled="true" data-pv-swiper-prev="0"></div><div class="arrow swiper-button-next" role="button" aria-disabled="false" data-pv-swiper-next="0"></div></div>${SLIDER_SCRIPT}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.setContent(PAGE);
  const x = () => page.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41));
  const dis = (c) => page.getAttribute('.' + c, 'aria-disabled');
  // Drag from one card to another: the pointer lets go over a different card.
  await page.mouse.move(600, 120); await page.mouse.down(); await page.mouse.move(250, 120, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(250);
  assert.equal(await x(), -405, 'the drag moves the row one card');
  assert.equal(await dis('swiper-button-prev'), 'false', 'the back arrow says it can be pressed now');
  await page.click('.swiper-button-next'); await page.waitForTimeout(200);
  assert.equal(await x(), -810, 'the first press of next after a drag moves the row');
  for (let k = 0; k < 4; k++) await page.evaluate(() => document.querySelector('.swiper-button-next').click());
  await page.waitForTimeout(200);
  assert.equal(await x(), -1620); assert.equal(await dis('swiper-button-next'), 'true', 'and next says so at the end');
  // A drag that begins on a button of a card, and one longer than a card: it goes along, and passes as many cards as it
  // was long (Koiyu's best sellers, 2026-12-30). Switched off: no drag, and one card.
  for (const [off, dx, want] of [['', -430, -405], ['', -650, -810], ['__pvNoFarDrag', -650, -405], ['__pvNoButtonDrag', -650, 0]]) {
    const p4 = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    if (off) await p4.addInitScript((k) => { window[k] = true; }, off);
    await p4.goto('about:blank'); await p4.setContent(PAGE.replace(/<a href="\/p1">card 1<\/a>/, '<button type="button" style="width:300px;height:180px">Add to cart</button>'));
    await p4.mouse.move(700, 120); await p4.mouse.down(); for (let k = 1; k <= 10; k++) { await p4.mouse.move(700 + dx * k / 10, 120); await p4.waitForTimeout(45); } await p4.mouse.up(); await p4.waitForTimeout(250);
    assert.equal(await p4.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41)), want, `a drag of ${dx} from a button ${off}`);
    await p4.close();
  }
  // A Swiper its site told to leave touch alone (allowTouchMove false: the "Next" theme's phone rows scroll in a box
  // of the browser's own around them) is left alone in the copy too: no drag of ours, sideways panning not taken
  // from the page. Woonhero's phone rows followed a finger live and stood still in the copy (2026-12-10).
  const p2 = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await p2.setContent(PAGE.replace('"spv":2,"gap":10}', '"spv":2,"gap":10,"noTouch":1}'));
  assert.notEqual(await p2.evaluate(() => document.querySelector('.swiper').style.touchAction), 'pan-y');
  const x2 = () => p2.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41));
  await p2.mouse.move(600, 120); await p2.mouse.down(); await p2.mouse.move(250, 120, { steps: 8 }); await p2.mouse.up(); await p2.waitForTimeout(250);
  assert.equal(await x2(), 0, 'no drag of ours');
  await p2.click('.swiper-button-next'); await p2.waitForTimeout(200);
  assert.equal(await x2(), -405, 'its arrows still work');
  // A row whose slides all fit, on a site that has Swiper hold it still then (cfg.wo), takes no drag; without the note
  // it follows the mouse as before, and a row with more slides than fit is dragged either way (LeTAO, 2026-12-28).
  for (const [spv, wo, want] of [[6, 1, 0], [6, 0, -300], [2, 1, -300]]) {
    const p3 = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    await p3.setContent(PAGE.replace('"spv":2,"gap":10}', `"spv":${spv},"gap":10${wo ? ',"wo":1' : ''}}`));
    await p3.mouse.move(600, 120); await p3.mouse.down(); await p3.mouse.move(300, 120, { steps: 6 });
    assert.equal(await p3.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41)), want, `mid-drag, ${spv} of 6 shown, ${wo ? 'held when all fit' : 'as before'}`);
    await p3.close();
  }
  console.log('swiper drag then arrow: ok');
} finally { await browser.close(); }
