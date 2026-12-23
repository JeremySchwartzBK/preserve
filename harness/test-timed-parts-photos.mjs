// A round in which the site's code also changes a picture's file (timed-parts.mjs). AEO Conf's first screen (Webflow,
// 2026-12-22) fades between four photos through two pictures: every 5 s the code gives the hidden picture the next
// photo (src and alt) and moves "is-active" to it. By classes alone the round was two stops long, so the copy went
// between two photos; and the press recorder, trying a control while a photo changed, kept the change as that
// press's doing ("this picture gets that alt text and is hidden"), which then held in the copy for good.
// 1. The recorder finds the whole round (four stops), each picture's photos and which one it has at each stop.
// 2. The build puts each picture on the saved stop's photo, whatever it showed when the page was saved, and knows
//    the site's code as the round's driver by the attribute it finds its pictures with (left in, it went on changing
//    them under our player).
// 3. The copy goes round all four photos in the site's order, with their alt texts.
// 4. A press tried while the round goes on is kept for what it opens, and says nothing about the round's pictures.
// Usage: node test-timed-parts-photos.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch, sleep } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP, TPARTS_SCRIPT } from './timed-parts.mjs';
import { settleTimedParts, drivesTimedParts } from './build.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const DRIVER = `(function(){var images=[{src:"/photo-0.gif",alt:"Zero"},{src:"/photo-1.gif",alt:"One"},{src:"/photo-2.gif",alt:"Two"},{src:"/photo-3.gif",alt:"Three"}];
var slides=document.querySelectorAll("[data-hero-carousel-image]"),a=0,next=1;
function set(s,i){s.src=i.src;s.alt=i.alt}
set(slides[0],images[0]);set(slides[1],images[1]);slides[0].classList.add("is-active");slides[1].classList.remove("is-active");
function tick(){var cur=slides[a],nx=slides[1-a];set(nx,images[next]);requestAnimationFrame(function(){nx.classList.add("is-active");cur.classList.remove("is-active")});a=1-a;next=(next+1)%images.length}
setInterval(tick,3000);window.__tick=tick})();`;
const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif}.hero{position:relative;height:300px}
.slot{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .2s}.slot.is-active{opacity:1}
.btn{position:relative;z-index:2;display:inline-block;margin:320px 20px 0;padding:10px 20px;background:#76c;color:#fff}
.panel{position:fixed;right:0;top:0;width:320px;height:100%;background:#fff;border-left:2px solid #000;transform:translateX(100%);transition:transform .3s}
.panel.open{transform:none}.x{position:absolute;right:8px;top:8px;width:30px;height:30px}
</style></head><body>
<div class="hero" data-hero-carousel><img class="slot is-active" data-hero-carousel-image src="/photo-0.gif" alt="Zero"><img class="slot" data-hero-carousel-image src="/photo-1.gif" alt="One"></div>
<a class="btn" id="join" href="#">Join Us</a>
<div class="panel" id="panel"><a class="x" id="x" href="#" aria-label="Close">x</a><h2>Join today</h2><p>Tell us about you.</p></div>
<script id="driver">${DRIVER}</script>
<script src="https://plugin.test/p.js"></script></body></html>`;
// (The timer happens to come round just as a control is pressed: the test makes sure that it does.)
const PLUGIN = `document.addEventListener('pointerdown',()=>setTimeout(window.__tick,120),true);const panel=document.getElementById('panel');document.addEventListener('click',(e)=>{const a=e.target.closest('a[href="#"]');if(!a)return;e.preventDefault();
if(a.id==='x')panel.classList.remove('open');else if(a.classList.contains('btn'))panel.classList.add('open')});`;

const browser = await launch();
try {
  const open = async (body) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => (/\.gif$/.test(new URL(r.request().url()).pathname) ? r.fulfill({ contentType: 'image/gif', body: GIF }) : r.fulfill({ contentType: 'text/html', body })));
    await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.goto('https://site.test/');
    return page;
  };

  // 1. The recorder.
  const page = await open(SITE);
  await page.evaluate(timedPartsArm, TP_SKIP); await sleep(3200);
  const got = await timedParts(page, { quietMs: 3000, maxMs: 40000 });
  assert.equal(got.found, 1, JSON.stringify(got));
  assert.equal(got.stops, 4, 'four photos, four stops (the classes alone come round in two): ' + JSON.stringify(got));
  assert.equal(got.pictures, 2, JSON.stringify(got));
  const marks = await page.evaluate(() => [...document.querySelectorAll('.slot')].map((e) => ({ tp: JSON.parse(e.getAttribute('data-pv-tp')), src: [0, 1, 2, 3].map((j) => e.getAttribute('data-pv-tpsrc-' + j)) })));
  const shown = (k) => { const on = marks.filter((m) => m.tp.s[k].includes('is-active')); assert.equal(on.length, 1, 'one picture is on at stop ' + k); return [on[0].src[on[0].tp.p[k]], on[0].tp.al[k]]; };
  const order = [0, 1, 2, 3].map(shown);
  assert.equal(new Set(order.map((x) => x[0])).size, 4, 'each stop shows another photo: ' + JSON.stringify(order));
  const names = ['Zero', 'One', 'Two', 'Three'], first = names.indexOf(order[0][1]);
  order.forEach(([u, alt], k) => { const j = (first + k) % 4; assert.equal(alt, names[j], 'in the site\'s order'); assert.equal(u, `https://site.test/photo-${j}.gif`, 'each photo with its own alt text'); });
  for (const m of marks) assert.equal(m.src.filter(Boolean).length, 2, 'a picture carries the two photos it shows, each once: ' + JSON.stringify(m.src));

  // 4. A press tried while the round goes on (the site's code is still running here).
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.kept, 1, 'the press that slides the panel in is kept: ' + JSON.stringify(rec).slice(0, 400));
  const acts = await page.evaluate(() => document.getElementById('preserve-acts-data')?.textContent || '');
  assert.ok(acts.length > 10 && !/photo-\d\.gif|"alt"|Zero|Three/.test(acts), 'and says nothing about the round\'s pictures: ' + acts.slice(0, 400));
  assert.ok(!await page.evaluate(() => document.querySelector('.slot[data-pv-at]')), 'which are no part of any press');

  // 2. The build: saved while showing other photos than the saved stop's.
  const html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML); await page.context().close();
  const $ = cheerio.load(html), cur = JSON.parse($('html').attr('data-pv-tparts')).cur;
  assert.ok(drivesTimedParts($, DRIVER), 'the code that goes round is known as the driver by the attribute it finds its pictures with');
  assert.ok(!drivesTimedParts($, 'document.querySelector("[data-hero-carousel]").classList.add("is-active")'), 'code that names another part is not');
  assert.ok(drivesTimedParts($, 'var el=document.getElementById("x");el.src="/img/photo-2.gif";document.querySelectorAll("[data-hero-carousel-image]")'), 'nor need it name a class: one of the photos will do');
  $('.slot').attr('src', 'https://site.test/other.gif').attr('alt', 'Other').attr('data-preserve-current', 'https://site.test/other.gif').removeClass('is-active');
  assert.equal(settleTimedParts($), 2);
  $('.slot').each((i, e) => { const tp = JSON.parse($(e).attr('data-pv-tp')); assert.equal($(e).attr('src'), marks[i].src[tp.p[cur]], 'the saved stop\'s photo'); assert.equal($(e).attr('alt'), tp.al[cur]); assert.equal($(e).attr('data-preserve-current'), undefined); });
  assert.equal($('.slot.is-active').length, 1);
  const $2 = cheerio.load(html); $2('.slot').eq(0).wrap('<div data-pv-gal="{}"></div>'); assert.equal(settleTimedParts($2), 0);
  assert.ok(!$2.html().includes('data-pv-tpsrc-'), 'a round left to another player leaves no photo addresses behind');

  // 3. The copy, without the site's code, goes round all four.
  $('#driver').remove(); $('script[src]').remove(); $('body').append(TPARTS_SCRIPT.replace(/c\.dt\[cur\]\|\|c\.dt\[0\]\|\|5000/, '600'));
  const copy = await open($.html());
  const now = () => copy.evaluate(() => { const on = document.querySelectorAll('.slot.is-active'); return on.length === 1 ? on[0].getAttribute('alt') + ' ' + new URL(on[0].src).pathname : 'on: ' + on.length; });
  const seen = [await now()];
  for (let i = 0; i < 4; i++) { await sleep(600); seen.push(await now()); }
  const want = [0, 1, 2, 3, 4].map((k) => { const j = (names.indexOf(order[cur][1]) + k) % 4; return `${names[j]} /photo-${j}.gif`; });
  assert.deepEqual(seen, want, 'the saved stop\'s photo, then the next three, then the first again');
  await copy.context().close();
} finally { await browser.close(); }
console.log('ok: a round that changes pictures\' files goes round every photo in the copy');
process.exit(0);
