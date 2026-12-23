// Owner code that marks a part once it has set it up (data-…-ready="1") and leaves at once when it finds the mark.
// The page is saved with the mark on, so in the copy the code never set the part up: a carousel whose arrows and
// drag did nothing. The saved marks the kept code itself names are taken off, and the code puts them back.
// Made-up page.
// Usage: node test-owner-init-guard.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { initGuards, dropInitGuards, ownerWrap } from './build.mjs';

const CODE = `(function(){var el=document.querySelector('.strip');if(!el||el.getAttribute('data-strip-ready')==='1')return;
el.setAttribute('data-strip-ready','1');el.setAttribute('data-state','rest');
document.querySelector('.next').addEventListener('click',function(){el.setAttribute('data-state','moved');el.style.transform='translateX(-100px)'})})();`;
assert.deepEqual(initGuards(CODE), ['data-strip-ready'], 'the mark the code writes and looks for is found; a state it only writes is not');
assert.deepEqual(initGuards(`document.querySelectorAll('.acc:not([data-acc-init])').forEach(function(e){e.dataset.accInit='1'})`), ['data-acc-init'], 'written through dataset, looked for in a selector');
assert.deepEqual(initGuards(`if(box.dataset.sliderBound)return;box.dataset.sliderBound='yes'`), ['data-slider-bound'], 'read and written through dataset');
assert.deepEqual(initGuards(`el.setAttribute('data-state','open');if(el.getAttribute('data-state')==='open')go()`), [], 'a state the code reads back is not a set-up mark');
assert.deepEqual(initGuards(`el.setAttribute('data-x-ready','1')`), [], 'a mark the code never looks for is left alone');

const saved = `<!doctype html><html><body><div class="strip" data-strip-ready="1" data-state="rest" style="width:400px;height:50px;background:#ccc"></div><div class="other" data-strip-ready="1"></div><button class="next">next</button><script id="o">${CODE}</script></body></html>`;
const build = (off) => {
  if (off) process.env.PRESERVE_OFF = 'ownerInitGuards'; else delete process.env.PRESERVE_OFF;
  const $ = cheerio.load(saved); const n = dropInitGuards($, $('#o').html());
  $('#o').html(ownerWrap($('#o').html())); delete process.env.PRESERVE_OFF;
  return { html: $.html(), n };
};
const browser = await launch();
try {
  const run = async (html) => { const p = await browser.newPage(); await p.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('https://copy.test/'); await p.click('.next'); const r = await p.evaluate(() => { const e = document.querySelector('.strip'); return [e.getAttribute('data-state'), e.getAttribute('data-strip-ready'), getComputedStyle(e).transform !== 'none']; }); await p.close(); return r; };
  const on = build(false);
  assert.equal(on.n, 2, 'every saved mark of that name is taken off');
  assert.ok(/data-state="rest"/.test(on.html), 'other attributes stay');
  assert.deepEqual(await run(on.html), ['moved', '1', true], 'the code sets the part up in the copy, marks it again, and its arrow works');
  const off = build(true);
  assert.equal(off.n, 0, 'switched off: the marks stay');
  assert.deepEqual(await run(off.html), ['rest', '1', false], 'and the arrow does nothing, as before');
} finally { await browser.close(); }
console.log('ok: owner code that marks a part as set up sets it up again in the copy');
process.exit(0);
