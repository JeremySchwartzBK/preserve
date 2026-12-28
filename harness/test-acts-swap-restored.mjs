// A press that swaps part of the page for something else (a colour swatch that rebuilds a product card's pictures)
// leaves the page whole: the pictures it took out go back where they sat, the ones it brought are taken out again,
// and the press is not recorded. Spence's phone copy kept the new pictures hidden and had lost the old ones, so its
// product cards were empty boxes (first Shopify round, 2026-12-09). Usage: node test-acts-swap-restored.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.track{display:flex;width:300px;height:300px;overflow:hidden}.track img{flex:0 0 300px;height:300px}
.red{background:#c33}.blue{background:#36c}button{width:44px;height:44px;margin:8px}.gap{height:900px}</style></head><body>
<div class="card"><div class="track" id="track"><div class="slide"><img class="red" id="r1" src="${PNG}"></div><div class="slide"><img class="red" id="r2" src="${PNG}"></div></div>
<button id="swatch-blue" aria-label="Blue"></button></div><div class="gap"></div>
<script src="https://plugin.test/card.js"></script></body></html>`;
const PLUGIN = `document.getElementById('swatch-blue').addEventListener('click', function () {
  var t = document.getElementById('track'); t.replaceChildren();
  for (var i = 0; i < 3; i++) { var d = document.createElement('div'); d.className = 'slide'; var m = new Image(); m.className = 'blue'; m.src = ${JSON.stringify(PNG)}; d.appendChild(m); t.appendChild(d); }
});`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/card.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  await page.evaluate(PUT_BACK_TAPS);
  const now = await page.evaluate(() => ({ ids: [...document.querySelectorAll('#track > .slide > img')].map((i) => i.id || i.className), hidden: document.querySelectorAll('#track [data-pv-hide]').length, shown: [...document.querySelectorAll('#track img')].filter((i) => i.getBoundingClientRect().width > 0).length }));
  assert.deepEqual(now.ids, ['r1', 'r2'], 'the card has its own pictures back, in order: ' + JSON.stringify(rec));
  assert.equal(now.hidden, 0, 'none of the swapped-in pictures is left in the page');
  assert.equal(now.shown, 2);
  assert.equal(rec.kept, 0, 'the press is not recorded');
  assert.equal(rec.skipped['replaces part of the page'], 1);
  // A press that writes a price line anew whole: the line goes back whole, word and price in their order, the price it
  // had, and the word is not kept as something the press adds (Glacier, Shopify, 2026-12-28; other platforms).
  const LINE = `<!doctype html><body style="margin:0;font:16px sans-serif"><span id="tag"><small>From</small> $12.99</span><i id="pic" style="display:block;width:200px;height:200px;background:#c33"></i>
<button id="b" class="sw" aria-label="Blue" style="width:44px;height:44px"></button><button id="g" class="sw" aria-label="Green" style="width:44px;height:44px"></button><div style="height:900px"></div><script src="https://plugin.test/line.js"></script></body>`;
  await ctx.route('https://line.test/**', (r) => r.fulfill({ contentType: 'text/html', body: LINE }));
  let whole = true;
  await ctx.route('https://plugin.test/line.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `for (const b of document.querySelectorAll('.sw')) b.addEventListener('click', () => { const t = document.getElementById('tag'), v = b.id === 'b' ? '12.99' : '15.99'; if (${whole}) t.innerHTML = '<small>From</small> $' + v; else { t.textContent = ''; const m = document.createElement('small'); m.textContent = 'From'; t.append(m); t.append(' $' + v); } document.getElementById('pic').style.background = b.id === 'b' ? 'blue' : 'green'; b.classList.add('on'); });` }));
  process.env.PRESERVE_PLATFORM = 'shopify';
  const line = async (off) => { process.env.PRESERVE_OFF = off; const p = await ctx.newPage(); await p.goto('https://line.test/'); await sleep(300); const rec = await recordInteractions(p, 'mobile'); assert.ok(rec.tried >= 2, JSON.stringify(rec));
    const out = await p.evaluate(() => [document.getElementById('tag').textContent.trim(), document.querySelectorAll('#tag small').length]); await p.close(); return out; };
  assert.deepEqual(await line(''), ['From $12.99', 1], 'the line as it stood');
  whole = false; assert.deepEqual(await line(''), ['From $12.99', 1], 'emptied first, then filled');
  assert.notDeepEqual(await line('textsBack'), ['From $12.99', 1], 'that rule off: mixed up, as before');
  console.log('acts swap restored: ok');
} finally { await browser.close(); }
process.exit(0);
