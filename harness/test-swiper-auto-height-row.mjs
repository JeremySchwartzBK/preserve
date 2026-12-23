// A Swiper row whose height follows its slides: with several columns shown at once the row is as tall as the
// tallest of them, and it follows when one changes size after the row was laid out. Mini Mad Things' four columns
// of picture and text were saved 89 px tall (the pictures had not loaded when the height was last written) and
// stayed so in the copy, the pictures cut to a strip: "a picture is 315×89 px, 315×315 on the live page" (Shopify
// working set, 2026-12-23). Usage: node test-swiper-auto-height-row.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><style>body{margin:0}#box{width:800px}.swiper{position:relative;overflow:hidden}.swiper-wrapper{display:flex;align-items:flex-start}.swiper-slide{flex:0 0 auto;margin-right:10px;background:#ccd}.pic{height:0}</style>
<div id="box"><div class="swiper swiper-initialized swiper-horizontal swiper-autoheight" data-pv-swiper='{"id":0,"effect":"slide","speed":0,"loop":false,"autoplay":0,"autoHeight":true,"spv":4,"gap":10}'><div class="swiper-wrapper" style="height: 89px">${[89, 60, 240, 70, 300, 50].map((h, i) => `<div class="swiper-slide"><div class="pic"></div><div style="height:${h}px">${i}</div></div>`).join('')}</div></div></div>
<p id="after">after</p>${SLIDER_SCRIPT}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.setContent(PAGE);
  const h = () => page.evaluate(() => Math.round(document.querySelector('.swiper-wrapper').getBoundingClientRect().height));
  await page.waitForTimeout(300);
  assert.equal(await h(), 240, 'the row is as tall as the tallest of the four columns it shows, not the first');
  // A picture arrives in the first column after the row was laid out.
  await page.evaluate(() => { document.querySelector('.pic').style.height = '315px'; });
  await page.waitForTimeout(400);
  assert.equal(await h(), 404, 'and it follows a column that grows afterwards');
  assert.equal(await page.evaluate(() => Math.round(document.getElementById('after').getBoundingClientRect().top)), 404 + 16, 'what comes after the row sits below it');
  console.log('swiper auto height row: ok');
} finally { await browser.close(); }
process.exit(0);
