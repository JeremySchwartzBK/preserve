// Tabs written as a list of buttons, each with its own listener, the one that is "on" carrying a class name the others
// lack: Workgroup Store's brand tabs (ul > li > button, "…__button--active"). Tried one by one on a phone, the first
// changed nothing and each of the others changed a quarter of the window with nothing found to put it back, so all
// were left out as "opens over the page and does not close" and no tab worked in the copy (Shopify held-back stores,
// 2026-12-22). Buttons of one kind in one list with one "on" member are a set, on sites that are not Squarespace.
// Usage: node test-acts-set-on-member.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:120px;background:#eee}
.tabs ul{display:flex;gap:10px;padding:10px;margin:0;list-style:none} .tabs button{padding:12px 20px;border:0;background:#ccc} .tabs button.tab--active{background:#f80}
.tabs article{display:none;height:260px;padding:20px} .tabs article.active{display:block}
#p0{background:#cde} #p1{background:#dec} #p2{background:#ecd} .rest{height:700px}
</style></head><body>
<div class="top">Top</div>
<div class="tabs" id="tabs"><ul><li><button type="button" class="tab js-tab tab--active" data-i="0">One</button></li><li><button type="button" class="tab js-tab " data-i="1">Two</button></li><li><button type="button" class="tab js-tab " data-i="2">Three</button></li></ul>
<article id="p0" class="active">Panel one</article><article id="p1">Panel two</article><article id="p2">Panel three</article></div>
<div class="rest"><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const box = document.getElementById('tabs');
box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => pick(+b.dataset.i)));
function pick(i) { box.querySelectorAll('button').forEach((b, j) => b.classList.toggle('tab--active', j === i)); box.querySelectorAll('article').forEach((a, j) => a.classList.toggle('active', j === i)); box.style.setProperty('--at', i); }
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
  assert.equal(rec.candidates, 3, 'the three buttons are tried: ' + JSON.stringify(rec));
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
  console.log('acts set on member: ok', JSON.stringify(rec.skipped));
} finally { await browser.close(); }
