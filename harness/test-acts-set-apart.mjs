// Tabs that do not sit side by side in the markup (interact.mjs sets): each tab is a link within the page that names
// nothing, inside its own panel, tinted under the pointer by the page's styles, and a press on one slides its panel
// over the page; only a press on another tab puts it back. The hover tint must not stop the press from being tried
// ("opens on hover already"), and the tabs are found to be one set by their shared class name. A doctor's practice
// site's four side tabs did nothing in the copy (spot check 2, 2026-12-16, gap row 232). Made-up page.
// Usage: node test-acts-set-apart.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const panel = (i, name) => `<section class="item${i ? '' : ' on'}" id="panel-${i}"><div class="tabw" style="left:${i * 70}px"><a href="#t${i}" class="tab" data-i="${i}">${name}</a></div><div class="body" style="background:hsl(${i * 80},60%,75%)">Words of panel ${name}, enough of them to fill the panel out a little.</div></section>`;
const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif}.top{height:80px;background:#eee}
.tabs{position:relative;height:500px;overflow:hidden}.item{position:static}.item .body{position:absolute;left:300px;right:0;top:0;bottom:0;padding:30px;background:#cde;display:none}
.item.on .body{display:block}.tabw{position:absolute;top:0;bottom:0;width:70px;background:#06d;z-index:2}.tab{display:block;height:100%;color:#fff}.tab.hot{background:#04a}
.rest{height:700px}</style></head><body>
<div class="top">Top</div>
<div class="tabs" id="tabs">${['One', 'Two', 'Three', 'Four'].map((n, i) => panel(i, n)).join('')}</div>
<div class="rest"><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `for (const a of document.querySelectorAll('.tab')) { a.addEventListener('mouseenter', () => a.classList.add('hot')); a.addEventListener('mouseleave', () => a.classList.remove('hot')); }
for (const a of document.querySelectorAll('.tab')) a.addEventListener('click', (e) => { e.preventDefault(); document.querySelectorAll('.item').forEach((s) => s.classList.toggle('on', s.contains(a))); });`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  const presses = rec.states.filter((s) => s.k === 'c');
  assert.equal(presses.length, 3, 'the three tabs that are not showing each get a press: ' + JSON.stringify({ ...rec, states: rec.states.map((s) => [s.k, s.u]) }));
  assert.ok(presses.every((s) => s.u.set != null && s.u.rest != null), 'each is one of a set: ' + JSON.stringify(presses.map((s) => s.u)));
  assert.equal(await page.evaluate(() => document.querySelector('.item.on').id), 'panel-0', 'the page is left as it was');

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html);
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('.item .body')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.parentElement.id).join(','));
  assert.equal(await shown(), 'panel-0', 'at rest');
  await copy.click('a[data-i="2"]'); await sleep(80); assert.equal(await shown(), 'panel-2', 'the third tab shows its panel');
  await copy.click('a[data-i="1"]'); await sleep(80); assert.equal(await shown(), 'panel-1', 'the second puts the third away');
  await copy.click('a[data-i="0"]'); await sleep(80); assert.equal(await shown(), 'panel-0', 'the first brings the page back');
  console.log('ok', JSON.stringify(rec.skipped));
} finally { await browser.close(); }
process.exit(0);
