// Tabs written as a list of buttons where the one that is "on" carries one class name and each of the others carries
// another ("button--primary" on the tab that shows, "button--secondary" on the rest): Hikeep's product tabs. On a
// phone two of the three were left out as "opens over the page and does not close", twenty seconds went on each, and
// the buttons after them were never reached (Shopify working set, 2026-12-23). Three or more such buttons in one
// list are a set, on sites that are not Squarespace. Usage: node test-acts-set-swap-member.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep, PROFILES } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:120px;background:#eee}
.tabs ul{display:flex;gap:10px;padding:10px;margin:0;list-style:none} .tabs button{padding:12px 20px;border:0;background:#ccc} .tabs button.tab--on{background:#f80}
.tabs article{display:none;height:260px;padding:20px} .tabs article.active{display:block}
#p0{background:#cde} #p1{background:#dec} #p2{background:#ecd} .rest{height:700px}
</style></head><body>
<div class="top">Top</div>
<div class="tabs" id="tabs"><ul><li><button type="button" class="tab js-tab tab--on" data-i="0">One</button></li><li><button type="button" class="tab js-tab tab--off" data-i="1">Two</button></li><li><button type="button" class="tab js-tab tab--off" data-i="2">Three</button></li></ul>
<article id="p0" class="active">Panel one</article><article id="p1">Panel two</article><article id="p2">Panel three</article></div>
<div class="rest"><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const box = document.getElementById('tabs');
box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => pick(+b.dataset.i)));
function pick(i) { box.querySelectorAll('button').forEach((b, j) => { b.classList.toggle('tab--on', j === i); b.classList.toggle('tab--off', j !== i); }); box.querySelectorAll('article').forEach((a, j) => a.classList.toggle('active', j === i)); box.style.setProperty('--at', i); }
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

  // A row of panels of which one always stands open: pointing at another opens that one and shuts the first, and it
  // stays so when the pointer leaves; on a phone a tap does the same (Sharge's "Why SHARGE?", 2026-12-27). PRESERVE_OFF=pointedRows
  const ROW = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:1200px;font:16px sans-serif}#r{padding-top:300px}#r div{height:50px;margin:10px 20px;background:#eee}#r div[aria-current=true]{height:150px;background:#9cf}</style></head><body>
<div id="r"><div aria-current="true">A</div><div>B</div><div>C</div><div>D</div></div>
<script src="https://plugin.test/r.js"></script></body></html>`;
  const ROWJS = `const P=[...document.querySelectorAll('#r div')],on=(k)=>P.forEach((p,i)=>{if(i===k)p.setAttribute('aria-current','true');else p.removeAttribute('aria-current')});
P.forEach((p,i)=>{p.addEventListener('mouseenter',()=>{if(innerWidth>600)on(i)});p.addEventListener('click',()=>{if(innerWidth<=600)on(i)})});`;
  for (const [prof, off] of [['desktop'], ['mobile'], ['desktop', 'pointedRows']]) {
    const cx = await browser.newContext({ ...PROFILES[prof].context });
    await cx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ROW }));
    await cx.route('https://plugin.test/r.js', (r) => r.fulfill({ contentType: 'text/javascript', body: ROWJS }));
    await cx.addInitScript(LISTEN_INIT);
    const pg = await cx.newPage(); await pg.goto('https://site.test/'); await sleep(200);
    if (off) process.env.PRESERVE_OFF = off;
    const got = await recordInteractions(pg, prof); delete process.env.PRESERVE_OFF;
    if (off) { assert.ok(got.kept < 3 && got.states.every((x) => x.u.set == null), 'rule off: the panels are not a set, as before: ' + JSON.stringify(got)); await cx.close(); continue; }
    assert.equal(got.kept, 3, prof + ': the three shut panels are kept: ' + JSON.stringify(got));
    const body = (await pg.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script src="https:\/\/plugin\.test\/r\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
    await cx.close();
    const cy = await browser.newContext({ ...PROFILES[prof].context }), cp = await cy.newPage(); await cp.setContent(body);
    const open = () => cp.evaluate(() => [...document.querySelectorAll('#r div')].filter((e) => e.getBoundingClientRect().height > 100).map((e) => e.textContent).join(''));
    const at = (t) => (prof === 'desktop' ? cp.hover(`#r div:text-is("${t}")`) : cp.tap(`#r div:text-is("${t}")`));
    assert.equal(await open(), 'A', prof + ': at rest');
    for (const t of ['B', 'D', 'C', 'A', 'D']) { await at(t); await sleep(250); assert.equal(await open(), t, `${prof}: ${t} opens and the others are shut`); if (prof === 'desktop') { await cp.mouse.move(600, 100); await sleep(300); assert.equal(await open(), t, t + ' stays open once the pointer has left'); } }
    await cy.close();
  }
  console.log('acts set swap member: ok', JSON.stringify(rec.skipped));
} finally { await browser.close(); }
