// A play button on a slide of a recorded slideshow, where the slide holds no film of its own, opens a film in a window
// over the page: it is a press of its own. Little Big Bikes' review cards (Judge.me) each carry one; the row of cards
// was recorded as a slideshow, the buttons were never tried, and they did nothing in the copy (Shopify working set,
// 2026-12-24). A play button on a slide that holds its own film is left alone as before.
// Usage: node test-acts-play-in-slide.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = 'shopify';
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.row{display:flex;gap:10px;height:220px}.card{position:relative;width:300px;height:200px;background:#ddd}
button{margin:10px;padding:10px}.win{display:none;position:fixed;inset:0;background:#123;z-index:9;color:#fff}</style></head>
<body><div class="row" data-pv-gal='{"auto":3000}'>
<div class="card" data-pv-gi="0"><button class="opens" aria-label="Play">&#9654;</button></div>
<div class="card" data-pv-gi="1"><video muted playsinline style="width:200px;height:100px"></video><button class="own" aria-label="Play">&#9654;</button></div>
<div class="card" data-pv-gi="2"><button class="other" aria-label="More">+</button></div></div>
<div class="win"><button class="shut" aria-label="Close">x</button><p>Film window</p></div><div style="height:900px"></div>
<script>document.querySelector('.opens').addEventListener('click',function(){document.querySelector('.win').style.display='block'});
document.querySelector('.shut').addEventListener('click',function(){document.querySelector('.win').style.display='none'});
document.querySelector('.own').addEventListener('click',function(){this.classList.toggle('x')});
document.querySelector('.other').addEventListener('click',function(){this.classList.toggle('x')});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off, body = SITE, noAside = false, without = '') => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body }));
    await ctx.route('https://iframe.mediadelivery.net/**', (r) => r.fulfill({ contentType: 'text/html', body: 'film' }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    if (off) await page.evaluate(() => { window.__pvNoPlayInSlide = 1; });
    if (noAside || without) process.env.PRESERVE_OFF = without || 'pressSlideAside';
    const rec = await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    assert.equal(await page.evaluate(() => document.querySelectorAll('#pv-slide-in,[data-preserve-slide-in]').length), 0, 'nothing of ours is left on the row');
    const what = (rec.states || []).map((s) => s.what); await ctx.close(); return what;
  };
  const on = await run(false);
  assert.ok(on.some((w) => /opens/.test(w)), 'the play button that opens a film window is kept: ' + JSON.stringify(on));
  assert.ok(!on.some((w) => /own|other/.test(w)), 'the slide\'s other controls are left alone: ' + JSON.stringify(on));
  const off = await run(true);
  assert.ok(!off.some((w) => /opens/.test(w)), 'switched off, it is not tried: ' + JSON.stringify(off));
  // The slide with the button stands off to the left of the row's opening when its turn comes (Little Big Bikes, 2026-12-27).
  const aside = SITE.replace(`<div class="row" data-pv-gal='{"auto":3000}'>`, `<div data-pv-gal='{"auto":3000}'><div style="overflow:hidden;width:900px"><div class="row" style="width:930px;transform:translateX(-620px)">`).replace('<div class="win">', '</div></div><div class="win">');
  const brought = await run(false, aside), left = await run(false, aside, true);
  assert.ok(brought.some((w) => /opens/.test(w)), 'brought into view and kept: ' + JSON.stringify(brought));
  assert.ok(!left.some((w) => /opens/.test(w)), 'without the rule it is passed over: ' + JSON.stringify(left));
  // Off to the right, in an opening the site keeps from being scrolled: scrolled by us, it goes back as the press lands.
  const right = SITE.replace(`<div class="row" data-pv-gal='{"auto":3000}'>`, `<div data-pv-gal='{"auto":3000}'><div class="view" style="overflow:hidden;width:320px"><div class="row" style="width:930px;flex-direction:row-reverse">`).replace('<div class="win">', '</div></div><div class="win">')
    .replace('<script>', `<script>addEventListener('pointerdown',function(){document.querySelector('.view').scrollLeft=0},true);`);
  const inView = await run(false, right), slid = await run(false, right, true);
  assert.ok(inView.some((w) => /opens/.test(w)), 'the opening is left where it stands and the slide brought in: ' + JSON.stringify(inView));
  assert.ok(!slid.some((w) => /opens/.test(w)), 'without the rule the slide goes from under the press: ' + JSON.stringify(slid));
  // A row that snaps to its cards and has moved on by one: the first card's button is at the card's far side, and scrolling
  // just far enough to show it is undone by the snap (Puntaloca's "Quick shop", 2027-01-01).
  const snap = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.row{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;height:220px}.card{position:relative;flex:0 0 450px;height:200px;scroll-snap-align:start;background:#ddd}.opens{position:absolute;right:10px;bottom:10px;width:40px;height:40px}.win{display:none;position:fixed;inset:0;background:#123;z-index:9}</style></head><body>
<div class="row"><div class="card"><button class="opens" aria-haspopup="true">+</button></div><div class="card"></div><div class="card"></div><div class="card"></div></div><div class="win"><button class="shut" aria-label="Close">x</button></div><div style="height:900px"></div>
<script>var w=document.querySelector('.win');document.querySelector('.opens').addEventListener('click',function(){w.style.display='block'});document.querySelector('.shut').addEventListener('click',function(){w.style.display='none'});document.querySelector('.row').scrollLeft=450</script></body></html>`;
  const [back, gone] = [await run(false, snap), await run(false, snap, false, 'pressRowAside')];
  assert.ok(back.some((w) => /opens/.test(w)), 'its card is lined up and the press kept: ' + JSON.stringify(back));
  assert.ok(!gone.some((w) => /opens/.test(w)), 'without the rule it is passed over: ' + JSON.stringify(gone));
  // The film window covers its button and is a dialog over a dimmed page with the film's frame in it: it is the press's
  // own, not a late pop-up. Hidden as one, the site took it for still open and the other films opened nothing (Little
  // Big Bikes, 2026-12-27).
  const films = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.row{display:flex;gap:10px;height:220px}.card{width:300px;height:200px;background:#ddd}button{margin:10px;padding:10px}
.modal{position:fixed;inset:0;z-index:99999}.dim{position:absolute;inset:0;background:rgba(0,0,0,.7)}.in{position:absolute;left:30%;top:20%;width:40%;height:60%;background:#234}</style></head><body><div style="height:200px"></div>
<div class="row" data-pv-gal='{"auto":3000}'>${[0, 1, 2].map((i) => `<div class="card" data-pv-gi="${i}"><button class="film${i}" aria-label="Play">&#9654;</button></div>`).join('')}</div><div style="height:900px"></div>
<script>var m=null;function shut(){if(m){m.remove();m=null}}addEventListener('keydown',function(e){if(e.key==='Escape')shut()});
[0,1,2].forEach(function(i){document.querySelector('.film'+i).addEventListener('click',function(){if(m)return;m=document.createElement('div');m.className='modal';
m.innerHTML='<div class="dim"></div><div class="in" role="dialog" aria-modal="true"><iframe src="https://iframe.mediadelivery.net/embed/1/a'+i+'"></iframe><button aria-label="Close">x</button></div>';m.querySelector('.dim').onclick=shut;document.body.appendChild(m)})});</script></body></html>`;
  const all = await run(false, films), first = await run(false, films, false, 'ownLayerJustOpened');
  assert.equal(all.filter((w) => /film\d/.test(w)).length, 3, 'every film window is kept: ' + JSON.stringify(all));
  assert.equal(first.filter((w) => /film\d/.test(w)).length, 1, 'without the rule only the first is: ' + JSON.stringify(first));
  console.log('acts play in slide: ok');
} finally { await browser.close(); }
