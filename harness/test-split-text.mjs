// Text the site's own code splits into lines when the page opens: the copy keeps that code, and run a second time on
// its own output it wrapped every line box in a second one, which then took the look meant for the first (Greater
// Studio's headings, Webflow round 2, 2026-12-10). The capture notes the text as sent (capture.mjs noteSplitText), the
// build starts the copy from it where code of the site's is kept (build.mjs splitText).
// Usage: node test-split-text.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { noteSplitText } from './capture.mjs';
import { splitText } from './build.mjs';

const code = `<script>document.querySelectorAll('[data-split]').forEach(function (el) { var kids = [].slice.call(el.childNodes); el.textContent = '';
  kids.forEach(function (k) { var s = document.createElement('span'); s.className = 'line'; var d = document.createElement('div'); d.appendChild(k); s.appendChild(d); el.appendChild(s); }); });</script>`;
const once = `<script>var o = document.querySelector('.once'); o.innerHTML = '<span class="w">Only</span> <span class="w">once</span>';</script>`;
const body = `<style>.line{display:block}</style><h1 data-split class="head">Your search <span class="dot">ends</span></h1><div data-split class="rich"><p>Greater keeps your site on-brand.</p></div>`
  + `<p class="plain">Left alone</p><p class="once">Only once</p><div data-split class="card"><a href="/x">A link is left as it is</a></div><p class="count">12</p>`;
const sent = `<!doctype html><html><body>${body}${code}${once}</body></html>`;
const b = await launch();
try {
  const page = await b.newPage();
  await page.setContent(sent); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(noteSplitText, sent), 3, 'the heading, the rich text and the text split once are noted; the link box and untouched text are not');
  const saved = await page.evaluate(() => document.documentElement.outerHTML);
  assert.match(saved, /class="rich" data-pv-split0="&lt;p&gt;Greater keeps your site on-brand.&lt;\/p&gt;"/);
  // The copy keeps the splitting code: it starts from the text as sent, and is split once, as on the live page.
  let $ = cheerio.load(saved.replace(once, ''));
  assert.equal(splitText($), 3);
  assert.equal($('.rich').html(), '<p>Greater keeps your site on-brand.</p>');
  await page.setContent($.html()); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.rich .line').length), 1, 'one line box, not one inside another');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.head .line .line').length), 0);
  assert.equal(await page.evaluate(() => document.querySelector('.rich > .line > div > p').textContent), 'Greater keeps your site on-brand.');
  assert.equal(await page.evaluate(() => document.querySelector('.once').textContent), 'Only once', 'a text the kept code no longer splits stays as sent');
  // A copy that keeps no code of the site's shows the saved text as it is.
  $ = cheerio.load(saved.replace(/<script>[\s\S]*?<\/script>/g, ''));
  assert.equal(splitText($), 0); assert.equal($('.rich .line').length, 1); assert.equal($('[data-pv-split0],[data-pv-split]').length, 0);
  console.log('split text: ok');
} finally { await b.close(); }
process.exit(0);
