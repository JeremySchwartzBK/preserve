// A dropped overlay that the page's own styles wait for (":not(:has(.bar))") leaves an empty, undrawn shell, so the
// band those styles draw "until the bar is here" does not appear in the copy (build.mjs dropOverlays); any other
// dropped overlay is taken out whole, as before.
// Usage: node test-build-overlay-shell.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { dropOverlays, waitedFor } from './build.mjs';

const page = (css) => `<!doctype html><html class="room-kept"><head><style>${css}</style></head><body><div id="b1" class="widget the-bar" data-x="1"><a href="/order">Order <b>now</b></a></div><div class="pop-up"><p>Join</p></div><main><h1>Dinner</h1></main></body></html>`;
{ const $ = cheerio.load(page('.room-kept body:not(:has(.drop-zone, .the-bar))::before{content:"x";display:block;padding:1em}'));
  assert.equal(dropOverlays($, '.the-bar,.pop-up'), 1);
  const bar = $('.the-bar');
  assert.equal(bar.length, 1, 'the bar the styles wait for leaves a shell');
  assert.equal(bar.html(), '', 'with nothing in it');
  assert.match(bar.attr('style'), /display:none/, 'that is never drawn');
  assert.equal(bar.attr('data-x'), undefined);
  assert.equal(bar.attr('id'), 'b1');
  assert.equal($('.pop-up').length, 0, 'an overlay no style waits for is taken out whole');
  assert.equal($('main h1').text(), 'Dinner'); }
{ const $ = cheerio.load(page('.the-bar{color:red} body:not(.x)::before{content:none}'));
  assert.equal(dropOverlays($, '.the-bar,.pop-up'), 0);
  assert.equal($('.the-bar,.pop-up').length, 0, 'with no such rule both are taken out whole'); }
{ const $ = cheerio.load(page('.the-bar{color:red}'));
  assert.equal(dropOverlays($, '.the-bar,.pop-up', waitedFor('html:not(:has(#b1)) main{margin-top:3em}')), 1, 'a rule in a stylesheet file counts too');
  assert.equal($('#b1').length, 1); }
// A stylesheet that travels inside a dropped part is the whole page's (Rawls' header margins, Shopify 2026-12-27): it stays
// where the part stood, in order; off Squarespace only.
{ const html = '<body><i id="a"></i><div class="the-bar"><link rel="stylesheet" href="/bar.css"><style>header{padding:0 20px}</style><p>Sale</p><noscript><link rel="stylesheet" href="/no.css"></noscript></div><header>Shop</header></body>';
  const run = (platform, off) => { process.env.PRESERVE_PLATFORM = platform; process.env.PRESERVE_OFF = off; const $ = cheerio.load(html); dropOverlays($, '.the-bar'); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF; return $('body').children().map((_, e) => e.tagName).get().join(' '); };
  assert.equal(run('shopify', ''), 'i link style header', 'its stylesheets stay, in their order and place');
  { process.env.PRESERVE_PLATFORM = 'shopify'; const $ = cheerio.load(html); dropOverlays($, '.the-bar'); delete process.env.PRESERVE_PLATFORM;
    assert.match($('body>style').attr('style'), /display:none!important/, 'a kept style block is never drawn, whatever rule its new place answers'); }
  assert.equal(run('shopify', 'droppedStylesKept'), 'i header', 'rule off: gone with it');
  assert.equal(run('', ''), 'i header', 'Squarespace pages are as before'); }
console.log('build overlay shell: ok');
