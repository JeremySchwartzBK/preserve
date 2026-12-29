// A header the window only takes hold of once the page has left the top: it lies in the page's flow at the top, a
// class the first scroll adds makes it sticky, and from then on it slides away going down and comes back going up.
// The recorder looked for held parts at the top alone, so it was never watched and the copy's header stayed over the
// page all the way down (Lobie, a copy the check passed; Shopify working set 2026-12-23). The first step up also
// gives it a background it keeps from then on, so the look after going down again is not the first one.
// Usage: node test-scroll-direction-held-later.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollDirection } = await import('./capture.mjs');
const { DIR_SCRIPT, dirRestLooks } = await import('./build.mjs');
const cheerio = await import('cheerio');
{ // saved with the pinned names still on (Mycurestore, 2026-12-28): they come off, the names it had at rest go back
  const $ = cheerio.load(`<div class="bar is-stuck" data-pv-dir='${JSON.stringify({ dn: {}, up: {}, hold: { on: ['is-stuck'], off: ['at-top'] } })}'></div><div class="other is-stuck" data-pv-dir='{"dn":{},"up":{}}'></div>`);
  assert.equal(dirRestLooks($), 1); assert.equal($('.bar').attr('class'), 'bar at-top'); assert.equal($('.other').attr('class'), 'other is-stuck');
}
const html = `<!doctype html><style>body{margin:0}.tall{height:5000px;background:linear-gradient(#fff,#ccd)}
#sec{position:relative;height:80px;z-index:3;transition:transform .3s ease}#sec.stuck{position:sticky;top:0}#sec.away{transform:translateY(-100%)}#sec.seen{background:#fec}
#sec span{display:inline-block;width:100px;height:30px}</style>
<div id="sec"><header><span>Site name</span></header></div><div class="tall"></div>
<script>var y0=0;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var down=y>y0;y0=y;sec.classList.toggle('stuck',y>80);sec.classList.toggle('away',down&&y>80);if(!down&&y>80)sec.classList.add('seen');if(y<=80)sec.classList.remove('seen')});</script>`;
const browser = await launch();
try {
  for (const off of [0, 1]) {
    if (off) process.env.PRESERVE_OFF = 'dirHeldLater';
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(html); await sleep(300);
    const r = await scrollDirection(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-dir]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-dir'))]));
    if (off) { assert.equal(r.kept, 0, 'rule off: nothing is held at the top, nothing is watched'); continue; }
    assert.equal(got.length, 1, 'the header section is the part that turns: ' + JSON.stringify(r));
    assert.equal(got[0][0], 'sec');
    const d = got[0][1];
    assert.ok(d.dn.k.every((k) => Object.keys(k).every((p) => p === 'offset' || p === 'transform')), 'only the slide is played, not the background it keeps: ' + JSON.stringify(d.dn.k[0]));
    assert.ok(/-80\)/.test(d.dn.k[d.dn.k.length - 1].transform) && /none|, 0\)$/.test(d.up.k[d.up.k.length - 1].transform), 'away going down, back going up');
    assert.equal(await page.evaluate(() => scrollY), 0, 'the page is left at the top');
  }
  delete process.env.PRESERVE_OFF;
  // The pinning and the class names that come with it are part of the record, and the copy, saved at the top with none of
  // the site's code, brings the header back on the way up (Tote Label, Lobie; 2026-12-28).
  const dark = '#sec.stuck{color:#111;background:#fec}#sec.clear{color:#fff}';
  const base = html.replace('</style>', dark + '</style>').replace('<div id="sec">', '<div id="sec" class="clear">').replace("sec.classList.toggle('stuck',y>80);", "sec.classList.toggle('stuck',y>80);sec.classList.toggle('clear',y<=80);");
  // One pinned only while the page goes up, and let go once it has slid out again (Mycurestore).
  const flip = `<!doctype html><style>body{margin:0}.tall{height:5000px}#sec{height:80px;z-index:3}#sec.up{position:sticky;top:0}@keyframes i{from{transform:translateY(-100%)}}@keyframes o{to{transform:translateY(-100%)}}#sec.up{animation:i .2s}#sec.up.out{animation:o .2s forwards}</style>
<div id="sec"><header>Site name</header></div><div class="tall"></div>
<script>var y0=0;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;var down=y>y0;y0=y;if(y<=0){sec.className='';return}if(!down&&y>80){sec.className='up'}else if(down&&sec.className==='up'){sec.className='up out';setTimeout(function(){if(sec.className==='up out')sec.className=''},200)}});</script>`;
  for (const [name, src, isFlip] of [['pinned from below the header on', base, false], ['pinned only on the way up', flip, true]]) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.setContent(src); await sleep(300);
    const r = await scrollDirection(page); assert.equal(r.kept, 1, name + ': kept ' + JSON.stringify(r));
    const h = await page.evaluate(() => JSON.parse(document.getElementById('sec').getAttribute('data-pv-dir')).hold);
    assert.ok(h && h.top === '0px' && !!h.flip === isFlip && h.on.includes(isFlip ? 'up' : 'stuck'), name + ': the pinning is noted ' + JSON.stringify(h));
    if (!isFlip) assert.ok(h.off.includes('clear'), 'and the class name it loses');
    const saved = await page.evaluate((c) => { document.querySelectorAll('script').forEach((x) => x.remove()); document.getElementById('sec').className = c; return document.documentElement.outerHTML; }, isFlip ? '' : 'clear');
    const v = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await v.setContent('<!doctype html>' + saved.replace('</body>', DIR_SCRIPT + '</body>')); await v.mouse.move(600, 400);
    const at = () => v.evaluate(() => { const e = document.getElementById('sec'), b = e.getBoundingClientRect(); return [Math.round(b.bottom), getComputedStyle(e).color, e.className]; });
    const wheel = async (n, d) => { for (let i = 0; i < n; i++) { await v.mouse.wheel(0, d); await sleep(50); } await sleep(900); };
    const start = await at();
    await wheel(8, 100); assert.ok((await at())[0] <= 0, name + ': gone going down ' + (await at()));
    await wheel(3, -100); const up = await at(); assert.equal(up[0], 80, name + ': back going up ' + up);
    if (!isFlip) assert.equal(up[1], 'rgb(17, 17, 17)', 'in the look it has further down');
    await wheel(3, 100); assert.ok((await at())[0] <= 0, name + ': gone again');
    await wheel(12, -100); assert.deepEqual(await at(), start, name + ': at the top as it was saved');
    await page.close(); await v.close();
  }
  // A class name that comes with the depth alone (another part of the copy's own player) puts the header away; a step up
  // brings it back and it stays, until the page goes down or is at its top (Hadrian, 2026-12-28).
  const m = (from, to) => ({ k: [{ offset: 0, transform: `matrix(1, 0, 0, 1, 0, ${from})` }, { offset: 1, transform: `matrix(1, 0, 0, 1, 0, ${to})` }], d: 200 });
  const deep = `<!doctype html><style>body{margin:0}.tall{height:5000px}#h{position:fixed;top:0;left:0;right:0;height:80px}#h.gone{transform:translateY(-100%)}</style><div id="h" data-pv-dir='${JSON.stringify({ dn: m(0, -80), up: m(-80, 0), y: 5 })}'>Site name</div><div class="tall"></div><script>addEventListener('scroll',function(){h.classList.toggle('gone',scrollY>5)})</script>`;
  for (const off of [false, true]) {
    const v = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await v.setContent(deep.replace('<style>', (off ? '<script>window.__pvNoUpKept=1</script>' : '') + '<style>') + DIR_SCRIPT);
    const to = async (...ys) => { for (const y of ys) { await v.evaluate((y) => scrollTo(0, y), y); await sleep(60); } await sleep(700); return v.evaluate(() => Math.round(document.getElementById('h').getBoundingClientRect().bottom)); };
    const seen = [await to(300, 600, 900), await to(800, 700), await to(900), await to(800, 700), await to(0), await to(400)];
    assert.deepEqual(seen, off ? [0, 0, 0, 0, 80, 0] : [0, 80, 0, 80, 80, 0], (off ? 'rule off: ' : '') + 'down, up, down, up, top, down');
    await v.close();
  }
  // Left hidden at the top by an earlier step: that is not how it stands at rest (Contourkin's phone header, 2026-12-28).
  for (const off of ['', 'dirRestAway']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.setContent(base.replace('class="clear"', 'class="clear away"').replace('transition:transform .3s ease', 'transition:transform .3s ease;margin-top:0')); await sleep(400);
    assert.equal((await scrollDirection(page)).kept, 1);
    const h = await page.evaluate(() => JSON.parse(document.getElementById('sec').getAttribute('data-pv-dir')).hold);
    assert.equal(h.off.includes('away'), !!off, (off || 'rule on') + ': the names it has at the top ' + JSON.stringify(h)); assert.ok(h.off.includes('clear'));
    await page.close();
  }
  // The same with its slide out only just begun as the recorder starts: still in the window, not at rest all the same.
  for (const off of ['', 'dirRestAway']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.setContent(base.replace('transition:transform .3s ease', 'transition:transform .3s ease 1s')); await sleep(400);
    await page.evaluate(() => { const s = document.getElementById('sec'); s.classList.add('away'); setTimeout(() => { s.style.transitionDelay = '0s'; }, 900); });
    const got = await scrollDirection(page); assert.equal(got.kept, 1);
    const h = await page.evaluate(() => JSON.parse(document.getElementById('sec').getAttribute('data-pv-dir')).hold);
    assert.equal(h.off.includes('away'), !!off, (off || 'rule on') + ', slide just begun: ' + JSON.stringify(h)); assert.ok(h.off.includes('clear'));
    await page.close();
  }
  delete process.env.PRESERVE_OFF;
  console.log('scroll direction, held later: ok');
} finally { await browser.close(); }
process.exit(0);
