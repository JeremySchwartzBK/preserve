// A headline whose last word changes every few seconds, run by code the owner pasted into the site's "header code"
// box (in the page's head, waiting for the page to be read). Copies dropped all code in the head, so the word never
// changed. Kept, it showed two more faults: our stylesheet was measured while that code kept moving the word, and
// only the word shown when the page was saved had a rule for being the one shown. Made-up pages.
// Usage: node test-owner-head-code-rotating-word.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { ownerScriptKind, ownerWrap } from './build.mjs';
import { ownCss } from './own-css.mjs';

// 1. Which code in the head is looked at.
const head = (code) => { const $ = cheerio.load(`<html><head><script id="s">${code}</script></head><body><p>x</p></body></html>`); return ownerScriptKind($, $('#s')[0], new Set()); };
assert.equal(head(`jQuery(document).ready(function($){$('.w').addClass('on')})`), 'jquery', 'head code that waits for the page with jQuery is kept');
assert.equal(head(`document.addEventListener('DOMContentLoaded',function(){document.body.classList.add('on')})`), 'plain', 'head code that waits for the page is kept');
assert.equal(head(`document.documentElement.classList.add('js')`), null, 'head code that runs at once is left out, as before');
const wasOff = process.env.PRESERVE_OFF;
process.env.PRESERVE_OFF = 'headOwnerCode';
assert.equal(head(`jQuery(document).ready(function($){$('.w').addClass('on')})`), null, 'switched off: no head code is kept');
if (wasOff === undefined) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = wasOff;

// 2. The owner's timers go through names the measuring page can answer; elsewhere they are the browser's own.
const wrapped = ownerWrap(`window.ran=[];setTimeout(function(){ran.push('short')},20);setTimeout(function(){ran.push('long')},1000);setInterval(function(){ran.push('tick')},1100);`);
assert.ok(!/__pvOwnerTimeout/.test(ownerWrap(`document.title='x'`)), 'code with no timers is wrapped as before');
const browser = await launch();
try {
  const run = async (init) => { const p = await browser.newPage(); if (init) await p.addInitScript(init); await p.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body><script>${wrapped}</script></body>` })); await p.goto('https://copy.test/'); await p.waitForTimeout(1500); const r = await p.evaluate(() => window.ran); await p.close(); return r; };
  assert.deepEqual(await run(null), ['short', 'long', 'tick'], 'in a copy every timer runs');
  assert.deepEqual(await run(() => { window.__pvOwnerTimeout = (f, ms, ...a) => (+ms >= 1000 ? 0 : setTimeout(f, ms, ...a)); window.__pvOwnerInterval = (f, ms, ...a) => (+ms >= 1000 ? 0 : setInterval(f, ms, ...a)); }), ['short'], 'where the page answers those names, the long ones can be left unrun');

  // 3. The whole way: the built page through our stylesheet step, then loaded as the copy.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvrw-'));
  fs.mkdirSync(path.join(stage, 'a'));
  const words = ['warm', 'safe', 'open', 'kind'];
  const code = `var w=document.querySelectorAll('#h b'),at=1;function next(){w[at].classList.remove('is-visible');w[at].classList.add('is-hidden');at=(at+1)%w.length;w[at].classList.remove('is-hidden');w[at].classList.add('is-visible');setTimeout(next,1200)}setTimeout(next,1200);`;
  const doc = `<!doctype html><html><head><style>body{margin:0;font:30px sans-serif}#h{position:relative;display:inline-block;width:200px;height:40px}
#h b{position:absolute;left:0;top:0;opacity:0}#h b.is-visible{position:relative;opacity:1}</style></head><body>
<h2>Clients say it is <span id="h">${words.map((x, i) => `<b class="${i === 1 ? 'is-visible' : 'is-hidden'}">${x}</b>`).join('')}</span></h2>
<script data-pv-owner="0">${ownerWrap(code)}</script></body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), doc);
  const r = await ownCss(stage);
  for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const p = await browser.newPage();
  await p.goto('file://' + path.join(stage, 'desktop.html'));
  const seen = [];
  for (let i = 0; i < 9; i++) {
    await p.waitForTimeout(450);
    const s = await p.evaluate(() => [...document.querySelectorAll('#h b')].map((e) => ({ w: e.textContent, on: e.classList.contains('is-visible'), shown: getComputedStyle(e).opacity === '1', pos: getComputedStyle(e).position })));
    const shown = s.filter((x) => x.shown), on = s.filter((x) => x.on);
    assert.equal(on.length, 1, `the owner's code keeps one word marked: ${JSON.stringify(s)}`);
    assert.deepEqual(shown.map((x) => x.w), on.map((x) => x.w), `the marked word is the one shown, and the only one: ${JSON.stringify(s)}`);
    assert.equal(on[0].pos, 'relative', 'and it takes its place in the line');
    seen.push(on[0].w);
  }
  assert.equal(seen[0], 'safe', `the copy opens on the word it was saved on: ${seen.join(' ')}`);
  assert.ok(new Set(seen).size >= 3, `the word keeps changing: ${seen.join(' ')}`);
  await p.close();
} finally { await browser.close(); }
console.log('ok: a headline word changed by code from the header box keeps changing in the copy');
process.exit(0);
