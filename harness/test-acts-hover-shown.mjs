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
  // A country picker sits in a form, and forms are left alone; its list opens all the same (Steeltown Garage's as the
  // pointer comes onto it, others by a press, Shopify 2026-12-27). No choice in it is ever pressed, nor a form's own
  // button, so nothing is sent.
  const PICK = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}form{position:relative;display:inline-block;margin:30px}summary,button{width:200px;height:36px}.list{position:absolute;top:40px;left:0;width:260px;height:240px;background:#246}.list button{display:block}[hidden]{display:none}</style></head><body>
<form id="f1" action="/localization" method="post"><details id="d"><summary>Canada</summary><div class="list"><button name="country_code" value="US">United States</button></div></details></form>
<form id="f2" action="/en/localization" method="post"><button type="button" id="b" aria-expanded="false" aria-controls="l">English</button><div class="list" id="l" hidden><button name="locale_code" value="fr">Fran\u00e7ais</button></div></form>
<form id="f3" action="/contact" method="post"><button type="button" id="c" aria-expanded="false" aria-controls="m">More</button><div class="list" id="m" hidden>Fields</div></form><div style="height:900px"></div>
<script>window.sent=0;document.addEventListener('submit',function(e){e.preventDefault();window.sent++});
var d=document.getElementById('d');d.addEventListener('mouseenter',function(){d.open=true});d.addEventListener('mouseleave',function(){d.open=false});
[['b','l'],['c','m']].forEach(function(x){var b=document.getElementById(x[0]),l=document.getElementById(x[1]);b.addEventListener('click',function(){l.hidden=!l.hidden;b.setAttribute('aria-expanded',String(!l.hidden))})})</script></body></html>`;
  const pick = async (off) => {
    process.env.PRESERVE_OFF = off ? 'pickersOpen' : '';
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PICK }));
    await ctx.addInitScript(LISTEN_INIT); const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop'), sent = await page.evaluate(() => window.sent);
    const has = await page.evaluate(() => { const A = (id) => !!document.querySelector(`#${id}[data-pv-at],#${id} [data-pv-at]`); return { d: A('f1'), b: A('f2'), c: A('f3') }; });
    await ctx.close(); return { has, kinds: (rec.states || []).map((s) => s.k).sort().join(''), sent };
  };
  assert.deepEqual(await pick(false), { has: { d: true, b: true, c: false }, kinds: 'ch', sent: 0 }, 'both pickers open, the other form is left alone and nothing is sent');
  assert.deepEqual(await pick(true), { has: { d: false, b: false, c: false }, kinds: '', sent: 0 }, 'with the rule off neither is tried');
  console.log('acts hover shown: ok');
} finally { await browser.close(); }
