// Owner code that uses jQuery runs from our own "page is read" listener (build.mjs ownerLate). Code that waits for
// that same signal itself never ran: a listener added while the signal is being given out is not called. A made-up
// snippet of each shape runs in the copy, once, in order, and other listeners are left alone.
// Usage: node test-owner-late-ready.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import * as cheerio from 'cheerio';
import { ownerLate, ownerScriptKind } from './build.mjs';

const CODE = `window.log=[];log.push('top');
document.addEventListener('DOMContentLoaded',function(e){log.push('ready:'+e.type+':'+(this===document));window.timer=setInterval(function(){window.ticks=(window.ticks||0)+1},50)});
document.addEventListener('DOMContentLoaded',{handleEvent:function(){log.push('object')}});
window.addEventListener('load',function(){log.push('load')});
document.addEventListener('click',function(){log.push('click')});
if(document.readyState!=='loading')log.push('state:'+document.readyState);`;

const browser = await launch();
try {
  const page = await browser.newPage();
  await page.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body><p>Page</p><script>${ownerLate(CODE)}</script><script>document.addEventListener('DOMContentLoaded',function(){window.later=1})</script></body>` }));
  await page.goto('https://copy.test/'); await sleep(400);
  const log = await page.evaluate(() => window.log);
  assert.deepEqual(log.filter((x) => x !== 'load'), ['top', 'state:interactive', 'ready:DOMContentLoaded:true', 'object'], 'the code runs, then the listeners it added for the page being read, in order');
  assert.ok(log.includes('load'), 'a listener for the page having loaded still runs');
  assert.ok(await page.evaluate(() => window.ticks > 2), 'a timer started from such a listener keeps going');
  assert.equal(await page.evaluate(() => window.later), 1, 'another script\'s listener still runs as before');
  await page.click('p');
  assert.equal(await page.evaluate(() => window.log.filter((x) => x === 'click').length), 1, 'other listeners are added as usual');
  assert.equal(await page.evaluate(() => { let n = 0; document.addEventListener('DOMContentLoaded', () => n++); document.dispatchEvent(new Event('DOMContentLoaded')); return n; }), 1, 'the page\'s own way of adding listeners is back afterwards');
  // A snippet that fails does not leave the page without its way of adding listeners.
  const bad = await browser.newPage();
  await bad.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body><script>${ownerLate('document.addEventListener("DOMContentLoaded",function(){window.ran=1});nothing.here()')}</script></body>` }));
  await bad.goto('https://copy.test/'); await sleep(200);
  assert.equal(await bad.evaluate(() => window.ran), 1, 'what the snippet added before it failed still runs');
  assert.equal(await bad.evaluate(() => { let n = 0; document.addEventListener('x', () => n++); document.dispatchEvent(new Event('x')); return n; }), 1, 'and listeners can be added afterwards');
  // One driver for one part: code that switches a class on the root round and round, when the capture recorded that
  // round and our player replays it, is not run as well (the two took turns: two of the names at once, then none).
  const cyc = `$(function(){$('body').addClass('one');setInterval(function(){if($('body').hasClass('one')){$('body').removeClass('one').addClass('two')}else{$('body').removeClass('two').addClass('one')}},6000)})`;
  const other = `$(function(){$('.more').text('Learn more')})`;
  const pageOf = (attr) => cheerio.load(`<html><body${attr}><script id="a">${cyc}</script><script id="b">${other}</script></body></html>`);
  let $ = pageOf(` class="one" data-pv-tcyc='${JSON.stringify({ id: 0, v: ['one', 'two'], seq: [['one'], ['two']], dt: [6000, 6000] })}'`);
  assert.equal(ownerScriptKind($, $('#a')[0], new Set()), null, 'code that drives a recorded round is left to our player');
  assert.equal(ownerScriptKind($, $('#b')[0], new Set()), 'jquery', 'other code on that page is kept');
  $ = pageOf(' class="one"');
  assert.equal(ownerScriptKind($, $('#a')[0], new Set()), 'jquery', 'and the same code is kept where no round was recorded');
  console.log('ok: owner code that waits for the page to be read runs in the copy');
} finally { await browser.close(); }
