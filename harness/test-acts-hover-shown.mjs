// A control that is see-through, and takes no pointer, until the part it sits in is pointed at is a control all the
// same. Yellowbox's product cards each carry two small arrows (links to "#") that flip the card to its second photo;
// they show when the card is hovered. The recorder passed them over (not seen, "covered", and inside a card that is
// itself a press), and they did nothing in the copy (Shopify round 5, 2026-12-26). One the site's stylesheet never
// shows is still left alone.
// Usage: node test-acts-hover-shown.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = 'shopify';
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.card{position:relative;width:300px;height:300px;margin:40px;background:#ddd}
.pic{position:absolute;inset:0;background:#246}.pic.two{background:#c33;display:none}.card.flip .pic.one{display:none}.card.flip .pic.two{display:block}
.arrow,.ghost{position:absolute;top:135px;width:30px;height:30px;background:#fff;opacity:0;pointer-events:none;z-index:2}.arrow{right:10px}.ghost{left:10px}
.card:hover .arrow{opacity:1;pointer-events:auto}</style></head>
<body><div class="card"><div class="pic one"></div><div class="pic two"></div><a class="arrow" href="#"></a><a class="ghost" href="#"></a></div><div style="height:900px"></div>
<script>document.addEventListener('click',function(e){var a=e.target.closest('.arrow,.ghost');if(a){e.preventDefault();a.closest('.card').classList.toggle('flip')}});
document.querySelector('.card').addEventListener('click',function(){});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    process.env.PRESERVE_OFF = off ? 'pressHoverShown' : '';
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    const what = (rec.states || []).map((s) => s.k + ' ' + s.what);
    const flipped = await page.evaluate(() => document.querySelector('.card').classList.contains('flip'));
    await ctx.close(); return { what, flipped, skipped: rec.skipped };
  };
  const on = await run(false);
  assert.ok(on.what.some((w) => /^c a\.arrow/.test(w)), 'the arrow shown under the card\'s hover is pressed and kept: ' + JSON.stringify(on));
  assert.ok(!on.what.some((w) => /ghost/.test(w)), 'a see-through link no rule ever shows is left alone: ' + JSON.stringify(on));
  assert.equal(on.flipped, false, 'the page is left as it was');
  const off = await run(true);
  assert.ok(!off.what.some((w) => /arrow/.test(w)), 'switched off, it is not tried: ' + JSON.stringify(off));
  console.log('acts hover shown: ok');
} finally { await browser.close(); }
