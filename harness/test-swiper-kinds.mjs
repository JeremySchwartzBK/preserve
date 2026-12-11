// The Swiper stand-in swaps our stylesheet's class names between the slide on show and the others only among slides
// of one kind, and a "3 / 7" counter follows the slide on show. Lachenaie's phone row opens on a card of another kind
// (the collection's picture, then product cards): its class went to each product card as it came on show, the card's
// picture box fell to nothing, and the counter stayed at 1 (Shopify round 3). Usage: node test-swiper-kinds.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const row = (first, id) => `<div class="holder"><div class="swiper swiper-initialized swiper-horizontal" id="${id}" data-pv-swiper='{"id":${id === 'a' ? 0 : 1},"effect":"slide","speed":0,"loop":false,"autoplay":0,"spv":1,"gap":10}'><div class="swiper-wrapper">
${first}${Array.from({ length: 4 }, (_, i) => `<div class="product swiper-slide z2">${i}</div>`).join('')}</div></div>
<div class="swiper-button-next" data-pv-swiper-next="${id === 'a' ? 0 : 1}">next</div><div class="swiper-pagination swiper-pagination-fraction"><span class="swiper-pagination-current">1</span> / <span class="swiper-pagination-total">5</span></div></div>`;
const PAGE = `<!doctype html><style>body{margin:0}.holder{width:400px}.swiper{position:relative;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;margin-right:10px}
.z1{height:120px;background:#fcc}.z2{height:200px;background:#ccd}.z3{height:240px;background:#cfc}</style>
${row('<div class="featured swiper-slide swiper-slide-active z1">F</div>', 'a')}
${row('<div class="product swiper-slide swiper-slide-active z3">P</div>', 'b')}${SLIDER_SCRIPT}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  await page.setContent(PAGE); await page.waitForTimeout(200);
  const cls = (id) => page.evaluate((id) => [...document.querySelectorAll('#' + id + ' .swiper-slide')].slice(0, 3).map((e) => e.className.replace('swiper-slide-', '').replace(/swiper-slide|next|prev/g, '').replace(/\s+/g, ' ').trim()), id);
  const count = (id) => page.evaluate((id) => document.querySelector('#' + id).parentElement.querySelector('.swiper-pagination-current').textContent, id);
  await page.click('[data-pv-swiper-next="0"]'); await page.waitForTimeout(200);
  assert.deepEqual(await cls('a'), ['featured z1', 'product z2 active', 'product z2'], 'a card of another kind keeps its own class, and so do the product cards');
  assert.equal(await count('a'), '2', 'the counter follows');
  await page.click('[data-pv-swiper-next="1"]'); await page.waitForTimeout(200);
  assert.deepEqual(await cls('b'), ['product z2', 'product z3 active', 'product z2'], 'among slides of one kind the look of the one on show still moves with it');
  console.log('swiper kinds: ok');
} finally { await browser.close(); }
process.exit(0);
