// Pick one of several (interact.mjs sets + build.mjs ACT_SCRIPT): a row of tabs whose holder takes the clicks for its
// buttons. Each button is pressed (not the holder's middle), the press is found to be undone by a press on the tab
// that showed before, and in the copy a press on a tab shows its panel and puts the others away. Highgear's services
// tabs (a Will Myers plugin) did nothing in the copy (2026-12-15).
// Usage: node test-acts-set.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:120px;background:#eee}
.tabs nav{display:flex;gap:10px;padding:10px} .tabs button{padding:12px 20px;border:0;background:#ccc} .tabs button.active{background:#f80}
.tabs article{display:none;height:260px;padding:20px} .tabs article.active{display:block}
#p0{background:#cde} #p1{background:#dec} #p2{background:#ecd} .rest{height:700px}
</style></head><body>
<div class="top">Top</div>
<div class="tabs" id="tabs"><nav><button type="button" class="active" data-i="0">One</button><button type="button" data-i="1">Two</button><button type="button" data-i="2">Three</button></nav>
<article id="p0" class="active">Panel one</article><article id="p1">Panel two</article><article id="p2">Panel three</article></div>
<div class="rest"><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const box = document.getElementById('tabs');
box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; pick(+b.dataset.i); });
for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => {});
function pick(i) { box.querySelectorAll('button').forEach((b, j) => b.classList.toggle('active', j === i)); box.querySelectorAll('article').forEach((a, j) => a.classList.toggle('active', j === i)); box.style.setProperty('--at', i); }
`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.candidates, 3, 'the three buttons are tried, not their holder: ' + JSON.stringify(rec));
  assert.equal(rec.kept, 2, JSON.stringify(rec));
  assert.ok(rec.states.every((s) => s.u.set != null && s.u.rest != null), 'each is one of a set: ' + JSON.stringify(rec.states));
  assert.equal(await page.evaluate(() => document.querySelector('article.active').id), 'p0', 'the page is left as it was');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-preserve-grp]').length), 0, 'no working marks left');

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html);
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('article')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.id).join(',') + '/' + [...document.querySelectorAll('.tabs button')].filter((b) => getComputedStyle(b).backgroundColor === 'rgb(255, 136, 0)').map((b) => b.textContent).join(','));
  assert.equal(await shown(), 'p0/One', 'at rest');
  await copy.click('button[data-i="1"]'); await sleep(80); assert.equal(await shown(), 'p1/Two', 'the second tab shows its panel');
  await copy.click('button[data-i="1"]'); await sleep(80); assert.equal(await shown(), 'p1/Two', 'a second press leaves it showing');
  await copy.click('button[data-i="2"]'); await sleep(80); assert.equal(await shown(), 'p2/Three', 'the third puts the second away');
  await copy.keyboard.press('Escape'); await copy.mouse.click(600, 700); await sleep(80); assert.equal(await shown(), 'p2/Three', 'Escape or a press elsewhere changes nothing');
  await copy.click('button[data-i="0"]'); await sleep(80); assert.equal(await shown(), 'p0/One', 'the first tab brings the page back to how it was saved');
  await copy.click('button[data-i="2"]'); await sleep(80); assert.equal(await shown(), 'p2/Three');
  console.log('acts set: ok', JSON.stringify(rec.skipped));
} finally { await browser.close(); }
