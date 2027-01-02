// Pick one of several (interact.mjs sets): tabs in a marked row of tabs (role tablist) are one set even when the
// tab that shows carries a class name the others lack. By class name alone the showing tab fell outside the set, so
// no press was undone by a press on it: the first tab pressed was left out as "opens over the page and does not
// close" and stayed showing, the others were recorded against it, and in the copy that tab did nothing (Salesboat's
// service tabs on a phone, Webflow working set, 2026-12-23). PRESERVE_OFF=tabListSets
// Usage: node test-acts-set-tablist.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:120px;background:#eee}
.menu{display:flex;gap:10px;padding:10px} .menu a{padding:12px 20px;background:#ccc;color:#000;text-decoration:none} .menu a.is-current{background:#f80}
.pane{display:none;height:300px;padding:20px} .pane.is-active{display:block}
#p0{background:#cde} #p1{background:#dec} #p2{background:#ecd} #p3{background:#dce} .rest{height:700px}
</style></head><body>
<div class="top">Top</div>
<div class="tabs"><div class="menu" role="tablist">
<a class="tab-link is-current" role="tab" href="#p0" aria-controls="p0">One</a><a class="tab-link" role="tab" href="#p1" aria-controls="p1">Two</a><a class="tab-link" role="tab" href="#p2" aria-controls="p2">Three</a><a class="tab-link" role="tab" href="#p3" aria-controls="p3">Four</a></div>
<div class="pane is-active" id="p0">Panel one</div><div class="pane" id="p1">Panel two</div><div class="pane" id="p2">Panel three</div><div class="pane" id="p3">Panel four</div></div>
<div class="rest"><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const links = [...document.querySelectorAll('.tab-link')], panes = [...document.querySelectorAll('.pane')];
links.forEach((a, i) => a.addEventListener('click', (e) => { e.preventDefault(); links.forEach((b, j) => b.classList.toggle('is-current', j === i)); panes.forEach((p, j) => p.classList.toggle('is-active', j === i)); }));
`;

const browser = await launch();
const record = async (off, opts) => {
  if (off) process.env.PRESERVE_OFF = off === true ? 'tabListSets' : off; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop', opts);
  return { rec, page, ctx };
};
try {
  const { rec, page } = await record(false);
  assert.equal(rec.kept, 3, 'the three tabs that do not show are kept: ' + JSON.stringify(rec));
  assert.ok(rec.states.every((s) => s.u.set != null && s.u.rest != null), 'each is one of a set: ' + JSON.stringify(rec.states));
  assert.equal(new Set(rec.states.map((s) => s.u.rest)).size, 1, 'one resting tab for all');
  assert.equal(await page.evaluate(() => document.querySelector('.pane.is-active').id), 'p0', 'the page is left as it was');

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html);
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('.pane')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.id).join(',') + '/' + [...document.querySelectorAll('.tab-link.is-current')].map((b) => b.textContent).join(','));
  assert.equal(await shown(), 'p0/One', 'at rest');
  for (const [i, want] of [[1, 'p1/Two'], [3, 'p3/Four'], [2, 'p2/Three'], [0, 'p0/One'], [1, 'p1/Two']]) { await copy.click(`.tab-link >> nth=${i}`); await sleep(80); assert.equal(await shown(), want, 'tab ' + (i + 1) + ' in the copy'); }

  const old = await record(true);
  assert.ok(old.rec.kept < 3 || !old.rec.states.every((s) => s.u.set != null), 'with the rule off the set is not whole (the test sees the difference): ' + JSON.stringify(old.rec));
  // A page with more controls than places: three of a kind are taken, and the rest of a set with them (B2B Lifelikes'
  // fourth product tab was never tried, 2027-01-02). Other platforms only.
  process.env.PRESERVE_PLATFORM = 'shopify';
  const few = await record(false, { maxCand: 3 }), cut = await record('setsWhole', { maxCand: 3 }); delete process.env.PRESERVE_PLATFORM;
  assert.equal(few.rec.kept, 3, 'all tabs of the row are kept: ' + JSON.stringify(few.rec)); assert.equal(cut.rec.kept, 2, 'the fourth was left out: ' + JSON.stringify(cut.rec));
  console.log('acts set tablist: ok', JSON.stringify(rec.skipped), 'off:', old.rec.kept, JSON.stringify(old.rec.skipped));
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
