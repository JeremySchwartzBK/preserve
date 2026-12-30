// The control check (controls.mjs) on made-up pages: a row with arrows and dots and a buy button on the "live" page,
// and copies that lose each in turn. Also: the page the check serves carries the viewer's own preview-note script
// (gate.mjs serve), and the add-on inventory names what a page loads.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls, compareControls, liveGapsOver } from './controls.mjs';
import { inventory } from './inventory.mjs';

let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failed++; };

const row = ({ arrows = true, dead = false, dots = true, stroke = 2, strips = false } = {}) => `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} section{padding:40px 0} .wrap{position:relative;width:900px;height:300px;margin:0 auto;overflow:hidden;background:#fff}
.track{display:flex;transition:transform .6s ease} .slide{flex:0 0 900px;height:300px;transition:flex-basis .6s}
.track.moving .slide{${strips ? 'flex-basis:120px;margin-right:180px' : ''}}
.arrow{position:absolute;top:130px;width:44px;height:44px;border:0;border-radius:50%;background:#333;cursor:pointer}
.arrow svg{width:36px;height:18px} .arrow path{stroke:#fff;stroke-width:${stroke}px;fill:none}
.prev{left:10px} .next{right:10px} .dots{text-align:center} .dot{display:inline-block;width:12px;height:12px;margin:4px;border-radius:50%;background:#999;border:0}
.add-to-cart{display:block;margin:40px auto;width:300px;height:48px}
</style></head><body><section data-section-id="s1"><div class="wrap" id="block-row"><div class="track">
<div class="slide" style="background:#c33"></div><div class="slide" style="background:#3c3"></div><div class="slide" style="background:#33c"></div></div>
${arrows ? `<button class="arrow prev" aria-label="Previous"><svg viewBox="0 0 44 18"><path d="M10 17 2 9 10 1"/></svg></button><button class="arrow next" aria-label="Next"><svg viewBox="0 0 44 18"><path d="M34 1 42 9 34 17"/></svg></button>` : ''}
</div>${dots ? '<div class="dots"><button class="dot" aria-label="Go to slide 1"></button><button class="dot" aria-label="Go to slide 2"></button><button class="dot" aria-label="Go to slide 3"></button></div>' : ''}</section>
<section data-section-id="s2"><div id="block-buy" class="sqs-block"><button class="ps-add-to-cart-button">Add to cart</button></div></section>
<script>var i=0,t=document.querySelector('.track');function go(n){i=(n+3)%3;t.classList.add('moving');t.style.transform='translateX('+(-900*i)+'px)';setTimeout(function(){t.classList.remove('moving')},600)}
${dead ? '' : "document.querySelectorAll('.next').forEach(function(b){b.onclick=function(){go(i+1)}});document.querySelectorAll('.prev').forEach(function(b){b.onclick=function(){go(i-1)}});document.querySelectorAll('.dot').forEach(function(b,k){b.onclick=function(){go(k)}});"}</script>
<script id="preserve-replica">(function(){})();</script></body></html>`;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'controls-'));
const linked = row().replace('<section data-section-id="s2">', '<section data-section-id="s3"><div style="width:900px;height:200px;margin:0 auto"><a id="more" href="/services" style="display:inline-flex">Learn More<span class="text-link-arrow-wrap" style="display:inline-block;width:24px;height:24px;transition:transform .3s"></span></a><a id="card" href="/article" style="display:block;position:relative;width:300px;height:120px;background:#ddd"><img class="last-article-arrow" alt="" style="position:absolute;right:10px;top:10px;width:40px;height:40px;background:#333" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="></a></div></section><section data-section-id="s2">').replace('</script>', ";document.getElementById('more').addEventListener('click',function(){this.lastChild.style.transform='translateX(40px)';this.parentNode.style.background='#fc0'});</script>");
const pages = { linked, live: row(), dead: row({ dead: true }), nodots: row({ dots: false }), thin: row({ stroke: 1 }), strips: row({ strips: true }), night: row().replace('background:#3c3', 'flex-basis:1800px;background-image:linear-gradient(#000,#000)').replace('-900*i', '-[0,900,2700][i]').replace('background:#c33', 'background:repeating-linear-gradient(20deg,#c33 0 30px,#fc6 60px)').replace('background:#33c', 'background:repeating-linear-gradient(20deg,#33c 0 30px,#6cf 60px)').replace('transform .6s ease', 'transform 1.2s linear') };
for (const [k, html] of Object.entries(pages)) { fs.mkdirSync(path.join(root, k), { recursive: true }); fs.writeFileSync(path.join(root, k, 'desktop.html'), html); }
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const served = await (await fetch(`${base}/live/desktop`)).text();
  ok('the check serves a page with the viewer’s preview-note script', /interactive replica of a real website/.test(served) && /ps-add-to-cart-button/.test(served));
  const live = await probeControls(b, `${base}/live/desktop`, 'desktop');
  ok('arrows, dots and the buy button are found', Object.values(live.controls).some((c) => c.kind === 'next') && (live.counts['page|s1|dot'] || 0) === 3 && Object.values(live.controls).some((c) => c.kind === 'buy'));
  ok('pressing an arrow moves the row on the live page', Object.values(live.controls).some((c) => (c.kind === 'next' || c.kind === 'prev') && c.reacted >= 0.04));
  const same = compareControls(live, await probeControls(b, `${base}/live/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('a faithful copy raises nothing', Object.values(same).every((l) => !l.length));
  const dead = compareControls(live, await probeControls(b, `${base}/dead/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('arrows that do nothing are caught', dead['control-does-nothing'].length > 0);
  const nodots = compareControls(live, await probeControls(b, `${base}/nodots/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('missing slide dots are caught', nodots['control-missing'].some((x) => /dot/.test(x.detail)));
  const thin = compareControls(live, await probeControls(b, `${base}/thin/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('arrows drawn with a thinner line are caught', thin['control-looks-different'].some((x) => /line/.test(x.detail)));
  const strips = compareControls(live, await probeControls(b, `${base}/strips/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('a row whose slides shrink to strips while moving is caught', strips['control-moves-differently'].length > 0);
  // The comparison alone, on made-up readings: a live row that itself shows bare background mid-move.
  // A slide whose picture is black to its edges glides through: no gap (Burnside, 2026-12-30). A row that shrinks still is one.
  { process.env.PRESERVE_PLATFORM = 'shopify'; const most = async (name) => Math.max(...Object.values((await probeControls(b, `${base}/${name}/desktop`, 'desktop', { isCopy: true })).controls).map((c) => c.gap ?? 0));
    ok('a black picture gliding through is no gap', await most('night') < 0.12); ok('slides that shrink to strips still are', await most('strips') >= 0.12);
    process.env.PRESERVE_OFF = 'gapOwnGround'; ok('that rule off: read as one', await most('night') >= 0.12); delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM; }
  { const mk = (gap) => ({ controls: { 'f|p|next|0': { kind: 'next', label: 'Next', at: { blockId: 'p' }, style: {}, idle: 0, reacted: 0.5, gap } }, counts: {} });
    ok('40% against 28% live is the instant of the photo, not a fault', !compareControls(mk(0.28), mk(0.4), 'desktop')['control-moves-differently'].length);
    ok('60% against 28% live is still caught', compareControls(mk(0.28), mk(0.6), 'desktop')['control-moves-differently'].length > 0);
    ok('25% against none live is still caught', compareControls(mk(0), mk(0.25), 'desktop')['control-moves-differently'].length > 0); }
  // Two looks at the live page: the larger of its two readings is what the copy is held to.
  { const mk = (gap) => ({ controls: { 'f|p|prev|0': { kind: 'prev', label: 'Previous', at: { blockId: 'p' }, style: {}, idle: 0, reacted: 0.5, gap } }, counts: {} });
    ok('34% in the copy against 0% live on this look is caught on its own', compareControls(mk(0), mk(0.34), 'desktop')['control-moves-differently'].length > 0);
    ok('and is not, once the live page read 34% on the other look', !compareControls(liveGapsOver(mk(0.34), mk(0)), mk(0.34), 'desktop')['control-moves-differently'].length);
    ok('a live page that read 0% both times still holds the copy', compareControls(liveGapsOver(mk(0), mk(0)), mk(0.34), 'desktop')['control-moves-differently'].length > 0); }
  const lk = await probeControls(b, `${base}/linked/desktop`, 'desktop');
  ok('an arrow drawn inside a link to another page, beside its words or as a picture on a card, is not a control', !Object.keys(lk.counts).some((k) => /^page\|s3\|/.test(k)) && (lk.counts['page|s1|dot'] || 0) === 3);
  ok('the buy button shows the preview note in the copy', !same['buy-button-no-note'].length);
} finally { await b.close(); srv.close(); }

const inv = inventory(`<html><head><script src="https://cdn.jsdelivr.net/gh/x/kicker.js"></script><script src="https://static.elfsight.com/platform.js"></script>
<script src="https://cdn.example-widgets.io/w.js"></script></head><body><script>SKSectionSlider('section[data-section-id=a]')</script></body></html>`);
ok('add-ons named: SquareKicker and Elfsight', inv.addons.includes('SquareKicker') && inv.addons.includes('Elfsight'));
ok('an add-on we don’t know is reported by its host', inv.addons.includes('unknown cdn.example-widgets.io'));

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
