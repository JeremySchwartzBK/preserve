// Webflow starts every interaction made in its Interactions panel from one listener on the page, so the parts that
// start them listen for nothing themselves, and the recorder never tried them unless the pointer sweep happened on
// one: merchantxporter.com's four rows that fold open under the pointer stood shut in the copy (Webflow working set,
// 2026-12-23). Webflow's own list of interactions names the parts (by id or by class) and the window widths each runs
// at; the recorder adds them to the parts it tries (interact.mjs, why "ix2"). PRESERVE_OFF=ix2Triggers
// Usage: node test-acts-ix2-triggers.mjs   (needs Playwright's Chromium)
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

// Three rows named by class that open under the pointer, a box named by id that opens on a press, and a row whose
// interaction runs on phones only. All of it runs from listeners on the document, as Webflow's does.
const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:500px;background:#eee}
.fold{width:900px;height:70px;margin:12px 40px;background:#dde;overflow:hidden} .fold.open{background:#447;color:#fff}
.press{width:300px;height:80px;margin:12px 40px;background:#ded} .more{display:none;width:900px;height:200px;margin:0 40px;background:#6a6} .more.open{display:block}
.phone{width:900px;height:70px;margin:12px 40px;background:#edd} .phone.open{background:#744}
</style></head><body><div class="top">Top</div>
<div class="fold">Solution one</div><div class="fold">Solution two</div><div class="fold">Solution three</div>
<div class="press" data-w-id="aa11|bb22">Read more</div><div class="more">More words</div>
<div class="phone">Phones only</div><div style="height:600px"></div>
<script>
var EV = { e1: { eventTypeId: 'MOUSE_OVER', mediaQueries: ['main', 'medium'], target: { selector: '.fold', appliesTo: 'CLASS' }, targets: [{ selector: '.fold', appliesTo: 'CLASS' }] },
  e2: { eventTypeId: 'MOUSE_OUT', mediaQueries: ['main', 'medium'], target: { selector: '.fold', appliesTo: 'CLASS' }, targets: [{ selector: '.fold', appliesTo: 'CLASS' }] },
  e3: { eventTypeId: 'MOUSE_CLICK', mediaQueries: ['main', 'medium', 'small', 'tiny'], target: { id: 'aa11|bb22', appliesTo: 'ELEMENT' }, targets: [{ id: 'aa11|bb22', appliesTo: 'ELEMENT' }] },
  e4: { eventTypeId: 'MOUSE_OVER', mediaQueries: ['small', 'tiny'], target: { selector: '.phone', appliesTo: 'CLASS' }, targets: [{ selector: '.phone', appliesTo: 'CLASS' }] },
  e5: { eventTypeId: 'SCROLL_INTO_VIEW', mediaQueries: ['main'], target: { selector: '.top', appliesTo: 'CLASS' }, targets: [{ selector: '.top', appliesTo: 'CLASS' }] } };
window.Webflow = { require: function (n) { if (n !== 'ix2') throw new Error('no ' + n); return { store: { getState: function () { return { ixData: { events: EV } }; } } }; } };
document.addEventListener('mouseover', function (e) { var f = e.target.closest(innerWidth < 768 ? '.fold,.phone' : '.fold'); if (f) f.classList.add('open'); });
document.addEventListener('mouseout', function (e) { var f = e.target.closest('.fold,.phone'); if (f) f.classList.remove('open'); });
document.addEventListener('click', function (e) { if (e.target.closest('.press')) document.querySelector('.more').classList.toggle('open'); });
</script></body></html>`;

const browser = await launch();
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'ix2Triggers'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  const left = await page.evaluate(() => document.querySelectorAll('.open').length);
  await ctx.close(); return { rec, left };
};
try {
  const { rec, left } = await record(false);
  const what = rec.states.map((s) => s.k + ' ' + s.what);
  const fold = rec.states.filter((x) => x.k === 'h' && x.what === 'div.fold');
  assert.equal(fold.reduce((n, x) => n + x.triggers, 0), 3, 'the three rows named by class are kept as hovers: ' + JSON.stringify(rec));
  assert.equal(what.filter((w) => w === 'c div.press').length, 1, 'the box named by id is kept as a press: ' + JSON.stringify(what));
  assert.ok(!what.some((w) => /phone/.test(w)), 'an interaction for phone widths is not tried at this width: ' + JSON.stringify(what));
  assert.equal(left, 0, 'the page is left as it was');
  const old = await record(true);
  const was = old.rec.states.map((s) => s.k + ' ' + s.what);
  assert.ok(!was.includes('c div.press') && old.rec.states.filter((x) => x.k === 'h' && x.what === 'div.fold').reduce((n, x) => n + x.triggers, 0) < 3, 'with the rule off they are not all found (the test sees the difference): ' + JSON.stringify(was));
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
console.log('ok: parts named in Webflow\'s interaction list are tried');
process.exit(0);
