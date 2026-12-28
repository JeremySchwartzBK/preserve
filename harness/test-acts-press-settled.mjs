// A play button that steps aside for a moment as its film starts still opens its window in the copy. Judge.me's
// review cards start their film when the pointer arrives; pressed in the same instant, the click fell to the box
// behind the button and the window was never recorded (Little Big Bikes, 2026-12-26).
// Made-up page: two cards; one's button is away for 100 ms once the pointer arrives, the other's the first time it is pressed.
// Usage: node test-acts-press-settled.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep, PROFILES } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const live = `<!doctype html><style>body{margin:0;height:1200px}.card{position:absolute;top:200px;width:240px;height:240px;background:#8ac}
.card button{position:absolute;left:90px;top:90px;width:60px;height:60px}.win{position:fixed;inset:60px 200px;background:#fff;border:200px solid #234}</style>
<div class="card" id="a" style="left:100px"></div><div class="card" id="b" style="left:500px"></div>
<script>window.opened=[];
function draw(c){c.innerHTML='';var b=document.createElement('button');b.className='play play-'+c.id;b.setAttribute('aria-label','Play');b.textContent='Play';
b.addEventListener('click',function(){var w=document.createElement('div');w.className='win';w.innerHTML='<button aria-label="Close" class="close">x</button><h2>Review '+c.id+'</h2>';w.querySelector('.close').onclick=function(){w.remove()};document.body.appendChild(w);opened.push(c.id)});c.appendChild(b)}
function away(c,ms){var k=c.firstChild;k.style.visibility='hidden';setTimeout(function(){k.style.visibility=''},ms)}
var a=document.getElementById('a'),b=document.getElementById('b');draw(a);draw(b);
a.addEventListener('mousedown',function(){if(performance.now()-a.t<100)away(a,100)});a.addEventListener('mouseenter',function(){a.t=performance.now()});
b.addEventListener('mousedown',function(){if(!b.late){b.late=1;away(b,300)}});</script>`;
// The second page: a window that closes on Escape or its own button, and the first time is back a moment later (Judge.me's
// on a busy machine), over the other card.
const back = `<!doctype html><style>body{margin:0;height:1200px}.play{position:absolute;top:300px;width:60px;height:60px}.win{display:none;position:fixed;inset:0;background:#234;color:#fff}.win.on{display:block}</style>
<button class="play play-a" aria-label="Play" style="left:190px">Play</button><button class="play play-b" aria-label="Play" style="left:590px">Play</button><div class="win"><button aria-label="Close" class="close">x</button><h2></h2></div>
<script>var w=document.querySelector('.win'),n=0;function shut(){if(!w.classList.contains('on'))return;w.classList.remove('on');if(!n++)setTimeout(function(){w.classList.add('on')},MS)}
['a','b'].forEach(function(k){document.querySelector('.play-'+k).onclick=function(){w.querySelector('h2').textContent='Review '+k;w.classList.add('on')}});
w.querySelector('.close').onclick=shut;addEventListener('keydown',function(e){if(e.key==='Escape')shut()});</script>`.replace('MS', '1500');
// The third: the window is a small modal one inside a component's own tree (Shopify's account window, Tote Label, 2026-12-27).
const inside = back.replace(/<div class="win">.*<\/div>/, '<x-acc></x-acc>').replace(/<script>[^]*/, `<script>var h=document.querySelector('x-acc'),n=0;h.attachShadow({mode:'open'}).innerHTML='<dialog style="width:320px;height:240px"><h2>Your account</h2></dialog>';
var d=h.shadowRoot.querySelector('dialog');['a','b'].forEach(function(k){document.querySelector('.play-'+k).onclick=function(){h.dataset.on=k;document.body.style.background=k==='a'?'#fdd':'#dfd';d.showModal()}});
d.addEventListener('close',function(){document.body.style.background='';delete h.dataset.on;if(!n++)setTimeout(function(){d.showModal()},1500)});</script>`);
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(/back/.test(q.url) ? back : /inside/.test(q.url) ? inside : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const run = async (off, at = '') => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.goto(`http://127.0.0.1:${srv.address().port}/${at}`, { waitUntil: 'load' }); await sleep(300);
    const r = await recordInteractions(page, 'desktop'); await ctx.close(); delete process.env.PRESERVE_OFF;
    return { kept: r.states.filter((s) => s.k === 'c' && s.added).map((s) => (/play-(\w)/.exec(s.what) || [])[1]).sort().join(), skipped: r.skipped, own: r.ownWindows || 0, clicks: r.states.filter((s) => s.k === 'c').reduce((n, s) => n + s.triggers, 0), n: r.states.length, what: r.states.map((s) => s.what) };
  };
  const on = await run(), off = await run('pressSettled');
  assert.equal(on.kept, 'a,b', 'both cards open their window: ' + JSON.stringify(on));
  assert.notEqual(off.kept, 'a,b', 'the rule off: one is lost, as before: ' + JSON.stringify(off));
  const w1 = await run('', 'back'), w0 = await run('coveredOwnWindow', 'back');
  assert.ok(w1.own >= 1 && w1.clicks === 2, 'a window that came back is closed again, and the card under it is tried: ' + JSON.stringify(w1));
  assert.ok(w0.clicks < 2, 'without the rule the other card is lost: ' + JSON.stringify(w0));
  const i1 = await run('', 'inside'), i0 = await run('ownWindowInside', 'inside');
  assert.ok(i1.own >= 1 && i1.clicks === 2, 'so is a small modal one inside a component: ' + JSON.stringify(i1));
  assert.ok(i0.clicks < 2, 'without the rule the other button is lost: ' + JSON.stringify(i0));
  console.log('acts press settled: ok');
} finally { await browser.close(); srv.close(); }
