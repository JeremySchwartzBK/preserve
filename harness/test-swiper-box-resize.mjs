// A Swiper row is laid out again when its own box changes width, with or without a window resize: Woonhero's slides
// stayed 1017 wide in a 1024 box after the window went from 1440 to 1024 (held for "breaks on resize", Shopify
// round 3). Usage: node test-swiper-box-resize.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><style>body{margin:0}#box{width:800px}.swiper{position:relative;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;height:200px;margin-right:10px;background:#ccd}</style>
<div id="box"><div class="swiper swiper-initialized swiper-horizontal" data-pv-swiper='{"id":0,"effect":"slide","speed":0,"loop":false,"autoplay":0,"spv":2,"gap":10}'><div class="swiper-wrapper">${Array.from({ length: 6 }, (_, i) => `<div class="swiper-slide">${i}</div>`).join('')}</div></div></div>${SLIDER_SCRIPT}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.setContent(PAGE);
  const w = () => page.evaluate(() => Math.round(document.querySelector('.swiper-slide').getBoundingClientRect().width));
  await page.waitForTimeout(200);
  assert.equal(await w(), 395, 'two slides and a gap fill the 800 px box');
  await page.evaluate(() => { document.getElementById('box').style.width = '600px'; });
  await page.waitForTimeout(300);
  assert.equal(await w(), 295, 'the box made narrower with no window resize: the slides follow');
  console.log('swiper box resize: ok');
} finally { await browser.close(); }
process.exit(0);
