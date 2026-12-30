// A figure the site's own code counts up and writes with separators ("8000" in the page as sent, "8.000" once counted):
// the copy keeps that code, and on the finished text it read "8.000" as 8 and left "8,0" (Curia Consulting, Webflow
// round 2, 2026-12-10). The capture notes the number as sent (capture.mjs noteCountedNumbers), the build starts the
// copy from it where code of the site's is kept (build.mjs countedNumbers), and a number nothing touches gets the
// text the capture saw once it has been in view a while.
// Usage: node test-counted-numbers.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { noteCountedNumbers } from './capture.mjs';
import { countedNumbers } from './build.mjs';

const code = `<script>document.querySelectorAll('.count').forEach(function (el) { var to = parseFloat(el.textContent.replace(',', '.')), t0 = Date.now();
  (function f() { var k = Math.min(1, (Date.now() - t0) / 300); el.textContent = (to * k).toLocaleString('de-DE', { maximumFractionDigits: to % 1 ? 1 : 0 }); if (k < 1) setTimeout(f, 30); })(); });</script>`;
const body = `<p class="count">8000</p><p class="count">250</p><p class="year">2024</p><p class="count">30000</p><p class="plain">12</p>`;
const sent = `<!doctype html><html><body>${body}${code}<script>document.querySelector('.year').textContent = '2026';</script></body></html>`;
const b = await launch();
try {
  const page = await b.newPage();
  await page.setContent(sent); await page.waitForTimeout(700);
  assert.equal(await page.evaluate(noteCountedNumbers, sent), 3, 'the two rewritten figures and the year are noted');
  const saved = await page.evaluate(() => document.documentElement.outerHTML);
  assert.match(saved, /data-pv-num0="8000"[^>]*>8\.000</, 'the figure as sent is noted on the counted one');
  // The copy keeps the counting code: it starts from the number as sent and counts to the same text as the live page.
  let $ = cheerio.load(saved.replace(/<script>document\.querySelector\('\.year'\)[^<]*<\/script>/, ''));
  assert.equal(countedNumbers($), 3);
  assert.equal($('.count').first().text(), '8000'); assert.equal($('.count').first().attr('data-pv-num'), '8.000');
  await page.setContent($.html()); await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.count')].map((e) => e.textContent)), ['8.000', '250', '30.000'], 'counted again as on the live page, not "8,0"');
  // Code that no longer writes the year: once in view four seconds, it gets the text the capture saw.
  assert.equal(await page.evaluate(() => document.querySelector('.year').textContent), '2024');
  await page.waitForTimeout(4200);
  assert.equal(await page.evaluate(() => document.querySelector('.year').textContent), '2026', 'an untouched number falls back to the saved text');
  // A copy that keeps no code of the site's shows the saved text as it is.
  $ = cheerio.load(saved.replace(/<script>[\s\S]*?<\/script>/g, ''));
  assert.equal(countedNumbers($), 0); assert.equal($('.count').first().text(), '8.000'); assert.equal($('[data-pv-num0],[data-pv-num]').length, 0);
  // A number none of the kept scripts names stands at its saved text from the start (Ivankyo's tree counter, 2026-12-30);
  // the ones they do name are still counted. PRESERVE_OFF=numbersNamed
  for (const off of ['', 'numbersNamed']) {
    process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = off;
    $ = cheerio.load(saved.replace(/<script>document\.querySelector\('\.year'\)[^<]*<\/script>/, '')); countedNumbers($); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF;
    assert.deepEqual([$('.year').text(), $('.count').first().text()], [off ? '2024' : '2026', '8000'], off);
  }
  console.log('counted numbers: ok');
} finally { await b.close(); }
process.exit(0);
