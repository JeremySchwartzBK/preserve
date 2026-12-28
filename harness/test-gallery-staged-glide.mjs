// A slideshow whose code slides its row by writing the row's transform frame by frame (Flickity's own motion) and
// marks the arriving slide in stages. The record holds the row's place before and after, so the copy jumped where the
// live slideshow glides for most of a second (Primitive Skate's hero: "shows gaps while it moves", Shopify working
// set, 2026-12-24). On other platforms the copy glides the row over the stages' time.
// Made-up page. Usage: node test-gallery-staged-glide.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');
const { roundTrips } = await import('./controls.mjs');
const html = `<!doctype html><style>.gal{position:relative;width:600px;height:300px;overflow:hidden}.row{position:absolute;inset:0}.slide{position:absolute;top:0;width:600px;height:300px}</style>
<body style="margin:0"><section id="shopify-section-a" class="shopify-section" style="height:400px"><div class="gal hero flickity-enabled"><div class="row flickity-slider" style="left: 0px; transform: translateX(0%);">
${[0, 1, 2, 3].map((j) => `<div class="slide${j ? '' : ' is-selected'}" style="left:${j * 600}px;background:${['#a33', '#3a3', '#33a', '#aa3'][j]}"${j ? ' aria-hidden="true"' : ''}>${j}</div>`).join('')}
</div></div></section>
<script id="owner">(function(){var row=document.querySelector('.row'),it=[].slice.call(document.querySelectorAll('.slide')),cur=0;
setInterval(function(){var a=cur,b=cur=(cur+1)%it.length,t0=performance.now();it[a].classList.remove('is-selected');it[b].classList.add('is-selected');it[b].setAttribute('aria-hidden','false');
(function f(now){var p=Math.min(1,(now-t0)/600);row.style.transform='translateX('+(-(a+(b-a)*p)*100)+'%)';if(p<1)requestAnimationFrame(f);else{it[a].setAttribute('aria-hidden','true');it[b].removeAttribute('aria-hidden')}})(t0)},1800)})();</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  await recordGalleries(page, { watchMs: 8000, maxSteps: 12, maxMs: 40000 });
  const cfg = await page.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g ? JSON.parse(g.getAttribute('data-pv-gal')) : null; });
  assert.ok(cfg && cfg.tr && cfg.sf, 'the slideshow is recorded with its stages: ' + JSON.stringify(cfg).slice(0, 300));
  const saved0 = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const mids = async (off, saved = saved0) => {
    const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
    await copy.setContent('<!doctype html>' + saved.replace('</body>', (off ? '<script>window.' + (off === true ? '__pvNoGlide' : off) + '=1</scr' + 'ipt>' : '') + GALLERY_SCRIPT + '</body>'));
    // Five seconds of the copy: where the row stands at each moment. A place between two slides is a glide.
    let mid = 0, ghost = 0, most = 0, least = 600; const at = new Set();
    for (let k = 0; k < 170; k++) { await copy.waitForTimeout(50); const x = await copy.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.row')).transform).m41); const r = ((-x % 600) + 600) % 600; if (r > 30 && r < 570) mid++; else at.add(Math.round(-x / 600));
      const n = await copy.evaluate(() => document.querySelectorAll('[data-pv-ghost]').length); if (n) ghost++; most = Math.max(most, n); 
      // How much of the window onto the slideshow some slide fills at this moment.
      least = Math.min(least, await copy.evaluate(() => { const g = document.querySelector('.gal').getBoundingClientRect(); let w = 0; for (const e of document.querySelectorAll('.slide')) { const r = e.getBoundingClientRect(); w += Math.max(0, Math.min(r.right, g.right) - Math.max(r.left, g.left)); } return Math.round(w); })); }
    await copy.close(); return { mid, at: at.size, ghost, most, least };
  };
  const on = await mids(false), off = await mids(true);
  assert.ok(on.at >= 2, 'the copy changes slides: ' + JSON.stringify(on));
  assert.ok(on.mid >= 3, 'and the row is seen between slides on its way: ' + JSON.stringify(on));
  assert.equal(off.mid, 0, 'switched off, it jumps: ' + JSON.stringify(off));
  // Going round from the last slide to the first, the row's place changes by three slides: it goes the short way, with
  // a stand-in of the row as it was gliding out, and the stand-in is gone afterwards (Primitive Skate's hero stood
  // blank while its row crossed every slide).
  assert.ok(on.ghost >= 1 && on.most === 1, 'the round trip glides the short way behind a stand-in: ' + JSON.stringify(on));
  const noWrap = await mids('__pvNoWrapGlide');
  assert.equal(noWrap.ghost, 0, 'switched off, no stand-in: ' + JSON.stringify(noWrap));
  // The same where the theme leaves the row in the page's flow, only its slides placed by hand (Primitive Skate's second
  // hero): the stand-in lies exactly over the row, so the window stays full.
  const flow = saved0.replace('.row{position:absolute;inset:0}', '.row{height:300px}');
  assert.notEqual(flow, saved0, 'the row was put in the flow for this part');
  const [fl, flOff] = await Promise.all([mids(false, flow), mids('__pvNoFlowWrap', flow)]);
  assert.ok(fl.ghost >= 1 && fl.most === 1 && fl.least >= 560, 'a row in the flow goes the short way too: ' + JSON.stringify(fl));
  assert.equal(flOff.ghost, 0, 'switched off, no stand-in: ' + JSON.stringify(flOff));
  // Without recorded stages for a direction the player glides by where each part stood before and stands after. The
  // row and its slides are both parts: the slides carry the move and the row that holds them is left alone, so the
  // window onto the slideshow is never empty (Primitive Skate's hero going back from its first slide).
  const bare = saved0.replace(/data-pv-gal="([^"]*)"/, (m, v) => { const c = JSON.parse(v.replace(/&quot;/g, '"')); delete c.tr; return 'data-pv-gal="' + JSON.stringify(c).replace(/"/g, '&quot;') + '"'; });
  assert.notEqual(bare, saved0, 'the stages were taken out for this part');
  // On its last slide Flickity sets the first one down after it, so going round, the slide that was showing has its new
  // place on the far side: it goes out the way the others go, and the window stays full (Grundig's hero ran its first
  // slide in beside a blank, 2026-12-28).
  const round = bare.replace(/data-pv-gal="([^"]*)"/, (m, v) => { const c = JSON.parse(v.replace(/&quot;/g, '"')); let n = 0; c.steps = c.steps.slice(0, 3); if (Array.isArray(c.dt)) c.dt = c.dt.slice(0, 3);
    for (const st of c.steps) if (st.some((x) => /translateX\(-200%\)/.test(x[1] || ''))) for (const x of st) if (/(^|[; ])left: ?0px/.test(x[1] || '') && /slide/.test(x[0]) && !/slider/.test(x[0])) { x[1] = x[1].replace(/left: ?0px/, 'left: 1800px'); n++; }
    assert.equal(n, 1, 'the first slide is set down after the last: ' + JSON.stringify(c.steps).slice(0, 700)); return 'data-pv-gal="' + JSON.stringify(c).replace(/"/g, '&quot;') + '"'; });
  const [rd, rdOff] = await Promise.all([mids(false, round), mids('__pvNoWrapOut', round)]);
  assert.ok(rd.at >= 3 && rd.least >= 560, 'the slide going out stays beside the one coming in: ' + JSON.stringify(rd));
  assert.ok(rdOff.least < 300, 'switched off, a blank runs in with it: ' + JSON.stringify(rdOff));
  // The check goes all the way round on the copy and finds that blank (controls.mjs roundTrips).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-round-')), at = (n, off) => { const f = path.join(dir, n + '.html'); fs.writeFileSync(f, '<!doctype html>' + round.replace('</body>', (off ? '<script>window.__pvNoWrapOut=1</scr' + 'ipt>' : '') + GALLERY_SCRIPT + '</body>')); return 'file://' + f; };
  const [good, blank] = await Promise.all([roundTrips(browser, at('good'), 'desktop'), roundTrips(browser, at('blank', true), 'desktop')]);
  assert.equal(good.length, 0, 'a slideshow that goes round full is left alone: ' + JSON.stringify(good));
  assert.equal(blank.length, 1, 'one that goes round beside a blank is found: ' + JSON.stringify(blank));
  // Held for the width check's photos, a self-playing slideshow stays on its first slide; a visitor's plays (Rawls).
  const plays = async (held) => {
    const p = await browser.newPage({ viewport: { width: 1200, height: 600 } }); if (held) await p.addInitScript(() => { window.__pvGalHeld = true; });
    await p.goto('file://' + (() => { const f = path.join(dir, 'auto' + (held ? 1 : 0) + '.html'); fs.writeFileSync(f, '<!doctype html>' + round.replace(/data-pv-gal="([^"]*)"/, (m, v) => { const c = JSON.parse(v.replace(/&quot;/g, '"')); c.auto = 400; delete c.dt; return 'data-pv-gal="' + JSON.stringify(c).replace(/"/g, '&quot;') + '"'; }).replace('</body>', GALLERY_SCRIPT + '</body>')); return f; })());
    const look = () => p.evaluate(() => [...document.querySelectorAll('[data-pv-gi]')].map((e) => e.style.transform + e.className).join('|'));
    const a = await look(), seen = new Set([a]); for (let k = 0; k < 8; k++) { await p.waitForTimeout(250); seen.add(await look()); } await p.close(); return seen.size;
  };
  const [free, stay] = await Promise.all([plays(false), plays(true)]);
  assert.ok(free > 1, 'it plays by itself: ' + free); assert.equal(stay, 1, 'held, it stays where it is: ' + stay);
  const plain = await mids(false, bare), plainOff = await mids('__pvNoKidsCarry', bare);
  assert.ok(plain.at >= 2 && plain.least >= 560, 'slides fill the window all the way through: ' + JSON.stringify(plain));
  assert.ok(plainOff.least < 400, 'switched off, the window stands part empty: ' + JSON.stringify(plainOff));
  console.log('gallery staged glide: ok');
} finally { await browser.close(); }
