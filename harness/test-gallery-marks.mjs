// A mark the gallery's own code moves beside it follows the copy's steps and is saved where the first slide has it: a
// progress bar under a carousel was left part way along, where our own recording and swipe tests stopped (Lantern's
// case slider, gap row 152). Capture reads the inline style of parts outside the gallery in its block at every step
// (capture.mjs, data-pv-gal-mark, cfg.mark); our player sets it with each step (build.mjs GALLERY_SCRIPT).
// On other platforms the class names that go round a row beside it are followed too: which press logo is lit as the
// quotes change (Girlfriend, a Shopify store, 2026-12-29).
// Usage: node test-gallery-marks.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0;font:20px sans-serif"><div style="height:200px"></div>
<div class="case-slider"><div class="slick-slider slick-initialized" style="position:relative;width:600px">
<button class="slick-arrow slick-prev" aria-label="Slide Previous">&lt;</button>
<div class="slick-list" style="overflow:hidden;height:200px"><div class="slick-track" style="width:2400px;transform:translate3d(0px,0px,0px)">
${[0, 1, 2, 3].map((j) => `<div class="slick-slide${j ? '' : ' slick-active slick-current'}" data-index="${j}" style="float:left;width:600px;height:200px;background:hsl(${j * 80},60%,60%)">Case ${j + 1}</div>`).join('')}
</div></div><button class="slick-arrow slick-next" aria-label="Slide Next">&gt;</button></div>
<div class="progress" role="progressbar" style="height:6px;background:#ddd;position:relative;width:600px"><span class="bar" style="position:absolute;height:6px;background:#123;width:25%;left:0%"></span></div>
</div><script id="owner">
var i = 0, t = document.querySelector('.slick-track'), items = t.children, bar = document.querySelector('.bar');
function go(n) { items[i].classList.remove('slick-active', 'slick-current'); i = Math.max(0, Math.min(items.length - 1, n)); items[i].classList.add('slick-active', 'slick-current');
  t.style.transform = 'translate3d(' + (-600 * i) + 'px,0px,0px)'; bar.style.left = (25 * i) + '%'; }
document.querySelector('.slick-next').onclick = function () { go(i + 1); };
document.querySelector('.slick-prev').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
  assert.ok(Array.isArray(out) && out.some((r) => r.steps >= 4), 'the carousel is recorded: ' + JSON.stringify(out));
  // Left on a later slide, as our tests can leave it, then put home as the capture does before saving the page.
  await page.click('.slick-next'); await page.click('.slick-next');
  await page.evaluate(() => { for (const h of Object.values(window.__pvHome || {})) h(); });
  assert.equal(await page.evaluate(() => document.querySelector('.bar').style.left), '0%', 'the progress mark is saved at the start');
  const cfg = await page.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')));
  assert.ok(cfg.mark && cfg.mark.length === 1 && cfg.mark[0].length >= 4, 'the mark is read at every step: ' + JSON.stringify(cfg.mark));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.body.outerHTML; });
  // The copy: the saved page with our player and without the owner's code.
  const copy = await browser.newPage({ viewport: { width: 800, height: 600 } });
  // What the build adds to a mark's style after the steps were read (a thumbnail box made the frame of its picture:
  // data-pv-gal-keep) stays on through the steps; taken off by the first step, every thumbnail picture of a strip
  // filled the whole strip (Mary Jane's Court, 2026-12-15).
  const kept = saved.replace(/(<span class="bar")/, '$1 data-pv-gal-keep="z-index:3"');
  assert.ok(kept !== saved, 'the mark is found in the saved page');
  await copy.setContent(`<!doctype html><html>${kept.replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await copy.waitForTimeout(300);
  const left = () => copy.evaluate(() => document.querySelector('.bar').style.left);
  const a0 = await left();
  await copy.click('.slick-next'); await copy.waitForTimeout(900); const a = await left();
  await copy.click('.slick-next'); await copy.waitForTimeout(900); const b = await left();
  await copy.click('.slick-prev'); await copy.waitForTimeout(900); const c = await left();
  assert.deepEqual([a0, a, b, c], ['0%', '25%', '50%', '25%'], 'the copy moves the progress mark with its arrows');
  assert.equal(await copy.evaluate(() => document.querySelector('.bar').style.zIndex), '3', 'and what the build added to the mark stays on');
  // A row beside it, one of whose parts is the current one: names lit in turn, one of them taken for an entrance before.
  process.env.PRESERVE_PLATFORM = 'shopify';
  const NAMES = html.replace('</div><script id="owner">', '<style>.nm b{opacity:.5}.nm .on b{opacity:1}</style><div class="nm">' + [0, 1, 2, 3].map((j) => `<span class="n${j ? '' : ' on'}"><b${j === 1 ? ' data-pv-reveal="{}"' : ''}>Paper ${j}</b></span>`).join('') + '</div></div><script id="owner">')
    .replace("bar.style.left = (25 * i) + '%';", "bar.style.left = (25 * i) + '%'; document.querySelectorAll('.nm .n').forEach(function (e, k) { e.classList.toggle('on', k === i) });");
  const lit = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'markTurns'; else delete process.env.PRESERVE_OFF;
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } }); await p.setContent(NAMES); await p.waitForTimeout(300);
    await recordGalleries(p, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
    const sv = await p.evaluate(() => { for (const h of Object.values(window.__pvHome || {})) h(); document.getElementById('owner').remove(); return [document.querySelectorAll('.nm [data-pv-reveal]').length, document.body.outerHTML]; });
    const q = await browser.newPage({ viewport: { width: 800, height: 600 } }); await q.setContent(`<!doctype html><html>${sv[1].replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await q.waitForTimeout(300);
    const on = () => q.evaluate(() => [...document.querySelectorAll('.nm .n')].map((e) => +e.classList.contains('on')).join('')), o = [sv[0], await on()];
    for (const b of ['next', 'next', 'prev']) { await q.click('.slick-' + b); await q.waitForTimeout(900); o.push(await on()); }
    await p.close(); await q.close(); return o;
  };
  assert.deepEqual(await lit(), [0, '1000', '0100', '0010', '0100'], 'the name lit goes with the slide, and none is an entrance');
  assert.deepEqual((await lit(true)).slice(0, 3), [1, '1000', '1000'], 'the rule off: the first name stays lit');
  // Words that rise with their slide at each turn, two of them saved as entrances of the page: none is left in a
  // slideshow that plays by itself, but what the slide shown at the start moves in a way of its own keeps its entrance.
  const RV = (y) => ` data-pv-reveal='{"a":[{"k":[{"opacity":"0","transform":"translateY(${y})"},{"opacity":"1"}],"d":400}],"f":0.9,"st":900}'`;
  const FADE = `<!doctype html><body style="margin:0"><div class="quotes flickity-enabled is-fade" style="position:relative;height:300px"><div class="flickity-viewport"><div class="flickity-slider">${[0, 1, 2, 3].map((j) => `<div class="slide" style="position:absolute;left:0;top:0;width:800px;height:300px;opacity:${j ? 0 : 1}"><p${j < 2 ? RV('70%') : ''}>Quote ${j}</p><b${RV(9 + j + 'px')}>Own ${j}</b></div>`).join('')}</div></div></div>
<script>var S=[].slice.call(document.querySelectorAll('.slide')),k=0;setInterval(function(){k=(k+1)%4;S.forEach(function(e,j){e.style.opacity=j===k?1:0})},2500)</script></body>`;
  const kept2 = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } }); await p.setContent(FADE);
    const r = await recordGalleries(p, { watchMs: 6000, maxSteps: 8, maxMs: 20000 });
    const v = await p.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.textContent)); await p.close(); return [r.some((x) => x.auto > 0), v];
  };
  const k1 = await kept2(); assert.ok(k1[0] === true && k1[1].length === 1 && /^Own/.test(k1[1][0]), 'words that rise at each turn are no entrance: ' + JSON.stringify(k1));
  assert.deepEqual(await kept2('turnEntrances'), [true, ['Quote 0', 'Own 0', 'Quote 1', 'Own 1', 'Own 2', 'Own 3']], 'the rule off: they are kept');
  console.log('gallery marks: ok');
} finally { await browser.close(); }
