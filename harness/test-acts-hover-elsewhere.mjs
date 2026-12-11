// A hover's doing is undone when the pointer leaves; what a set of tabs on its own timer changed two sections away
// while the pointer rested on a product card is not the hover's. On Lachenaie hovering a card was recorded as
// switching the tab and hiding a text panel elsewhere, and did so in the copy (Shopify round 3). A real hover effect
// on the card itself is still recorded, without the tabs. Usage: node test-acts-hover-elsewhere.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'shopify';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

// The tabs move on a moment after the pointer enters a card (standing in for their timer landing on the hover).
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.card{width:300px;height:300px;background:#ccd;display:inline-block;margin:20px}.card.is-hover{background:#246}.card:hover .pic{background:#e33}.pic{width:300px;height:200px;background:#9a9}
.tab{display:inline-block;padding:4px 10px}.tab[aria-current="true"]{font-weight:bold}.panel[hidden]{display:none}</style></head><body>
<div class="shopify-section" id="shopify-section-cards"><div class="card" id="real"><div class="pic"></div>Real</div><div class="card" id="plain"><div class="pic"></div>Plain</div></div>
<div style="height:60px"></div>
<div class="shopify-section" id="shopify-section-tabs"><button class="tab" aria-current="true">One</button><button class="tab" aria-current="false">Two</button><button class="tab" aria-current="false">Three</button>
<div class="panel">First</div><div class="panel" hidden>Second</div><div class="panel" hidden>Third</div></div>
<script>
var i = 0, tabs = [].slice.call(document.querySelectorAll('.tab')), panels = [].slice.call(document.querySelectorAll('.panel'));
function next() { i = (i + 1) % 3; tabs.forEach(function (t, j) { t.setAttribute('aria-current', j === i ? 'true' : 'false'); }); panels.forEach(function (p, j) { if (j === i) p.removeAttribute('hidden'); else p.setAttribute('hidden', ''); }); }
var real = document.getElementById('real'), plain = document.getElementById('plain');
real.addEventListener('mouseenter', function () { real.classList.add('is-hover'); setTimeout(next, 100); });
real.addEventListener('mouseleave', function () { real.classList.remove('is-hover'); });
plain.addEventListener('mouseenter', function () { setTimeout(next, 100); });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const got = await page.evaluate(() => ({ real: document.getElementById('real').hasAttribute('data-pv-at'), plain: document.getElementById('plain').hasAttribute('data-pv-at'), tabs: document.querySelectorAll('#shopify-section-tabs [data-pv-at]').length }));
  assert.ok(got.real, 'the card with a hover effect of its own is recorded: ' + JSON.stringify(rec));
  assert.equal(got.tabs, 0, 'the tabs that moved on by themselves are in no recorded state: ' + JSON.stringify(rec));
  assert.equal(rec.kept, 1, 'the card with no effect of its own is not kept: ' + JSON.stringify(rec));
  console.log('acts hover elsewhere: ok');
} finally { await browser.close(); }
process.exit(0);
