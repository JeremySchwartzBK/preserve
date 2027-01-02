// Two hover menus that share one panel, drawn by an app framework that sets "hidden" on the panel only after the
// first menu has closed (flora.ai's header, 2026-12-14). The panel had no "hidden" when the first menu opened, so
// that state never showed it again in the copy: the second menu opened, the first did not. Each state now carries
// what the holders of its added parts looked like while it was open. The app also keeps every group it drew in the
// panel, faded out by animations the saved page does not hold: those must not show with the next menu in the copy.
// Usage: node test-acts-shared-panel-hidden.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><html><body style="margin:0;font:16px sans-serif"><style>
header{height:60px;position:relative}header:not([data-menu]) #panel{display:none}#panel[hidden]{display:none}
#panel{position:absolute;top:60px;left:0;width:600px;background:#333;color:#fff}.grp{height:220px;position:absolute;top:0;left:0;width:600px;background:#333}button{margin:10px;width:120px;height:40px}</style>
<header id="hd"><button id="one" aria-expanded="false">Product</button><button id="two" aria-expanded="false">Resources</button><div id="panel"></div></header>
<main style="height:1400px"><p>Page content with enough words to count as the page itself here and there.</p></main>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `document.querySelectorAll('header, header *').forEach(function(e){ e.__reactFiber$t = {}; });
var hd = document.getElementById('hd'), panel = document.getElementById('panel'), grp = null, timer = 0;
function openMenu(b, label){ clearTimeout(timer); [].forEach.call(panel.children, function(g){ g.animate([{ opacity: 0 }], { duration: 1, fill: 'forwards' }); }); panel.hidden = false; panel.setAttribute('style', b.id === 'one' ? 'left: 0px' : 'left: 150px'); b.setAttribute('aria-expanded', 'true'); hd.setAttribute('data-menu', 'true');
  grp = document.createElement('div'); grp.className = 'grp'; grp.__reactFiber$t = {}; grp.textContent = label + ' panel with links, pictures and words'; panel.appendChild(grp); }
function closeMenu(b){ b.setAttribute('aria-expanded', 'false'); hd.removeAttribute('data-menu'); grp = null;
  timer = setTimeout(function(){ panel.hidden = true; }, 250); }
[['one', 'Product'], ['two', 'Resources']].forEach(function(x){ var b = document.getElementById(x[0]);
  b.addEventListener('mouseenter', function(){ openMenu(b, x[1]); }); b.addEventListener('mouseleave', function(){ closeMenu(b); }); });
`;
const browser = await launch();
// Two header menus sharing one panel, each putting its own list in place of the last, where one list is in the panel
// before anything is pressed (Primitive Skate, Shopify, 2027-01-02): each menu shows its own list and only that one,
// whether the panel is shut by display or by its height (and a mark the
// page sets on a list only while it draws it makes no other kind of list of it), and whether the page keeps its lists or draws them anew.
// Rules for other platforms: run in a process of its own (the platform is read once, on import).
if (process.env.PV_TEST_LISTS) {
  try {
    // (The last: a theme that lays each list out in spaced columns whenever it is shown, by how wide it finds it, and
    // puts it in the page while still measuring it. Put back half drawn after our presses, it came out as one narrow
    // column ever after: Primitive Skate, 2027-01-02.)
    for (const [tall, cached, laid] of [[0, 1], [1, 0], [1, 1, 1]]) {
      const shut = tall ? '#p{height:0;overflow:hidden;position:absolute;top:50px;left:0;width:700px;background:#dde}#p.open{height:auto}' : '#p{display:none;position:absolute;top:50px;left:0;width:700px;background:#dde}#p.open{display:block}';
      const site = `<!doctype html><html><head><style>body{margin:0;height:3000px}li{display:inline-block;width:120px;height:50px}${shut}${laid ? '.measuring{display:inline-block;font-size:0}.col{float:left}.content{overflow:hidden}' : ''}</style></head><body><header><ul style="margin:0;padding:0"><li class="has-sub-menu" id="shop"><a href="/all">Shop</a></li><li class="has-sub-menu" id="coll"><a href="/c">Collections</a></li></ul><div id="p"></div></header><p style="margin-top:300px">Page</p><script src="https://theme.test/m.js"></script></body></html>`;
      const js = `var p=document.getElementById('p'),C={};function make(k){if(${cached}&&C[k])return C[k];var d=document.createElement('div');d.className='content${laid ? '' : ' measuring'}';setTimeout(function(){d.classList.remove('measuring')},40);d.dataset.k=k;d.innerHTML=[1,2,3,4,5,6].map(function(i){return '<a href="/'+k+i+'">A link of '+k+' '+i+'</a><br>'}).join('');return C[k]=d}
['shop','coll'].forEach(function(k){var m=document.getElementById(k);m.addEventListener('mouseenter',function(){p.replaceChildren(make(k));p.className='open'});m.addEventListener('mouseleave',function(){p.className=''})});p.replaceChildren(make('shop'));`.replace(/$/, () => (laid ? `
function size(d){var as=[].slice.call(d.querySelectorAll('a')),n=d.offsetWidth>=600?3:1;d.replaceChildren();for(var i=0;i<n;i++){var c=document.createElement('div');c.className='col';d.appendChild(c);as.slice(i*6/n,(i+1)*6/n).forEach(function(a){a.style.display='block';c.appendChild(a)});if(i)c.style.marginLeft='80px'}}
['shop','coll'].forEach(function(k){document.getElementById(k).addEventListener('mouseenter',function(){var d=make(k);size(d);d.remove();setTimeout(function(){d.classList.add('measuring');p.appendChild(d);d.classList.remove('measuring')},0)})});` : ''));
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
      await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: site }));
      await ctx.route('https://theme.test/m.js', (r) => r.fulfill({ contentType: 'text/javascript', body: js }));
      await ctx.addInitScript(LISTEN_INIT);
      const page = await ctx.newPage(); await page.goto('https://site.test/'); await page.waitForTimeout(400);
      await recordInteractions(page, 'desktop');
      const html = await page.evaluate(() => { document.querySelectorAll('script[src]').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
      await ctx.close();
      const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
      await copy.setContent(html.replace('</body>', ACT_SCRIPT + '</body>'));
      for (const [x, want] of [[60, 'shop'], [180, 'coll'], [60, 'shop']]) {
        await copy.mouse.move(600, 600); await copy.waitForTimeout(300); await copy.mouse.move(x, 25, { steps: 4 }); await copy.waitForTimeout(400);
        assert.deepEqual(await copy.evaluate(() => [...document.querySelectorAll('.content')].filter((e) => e.getBoundingClientRect().height > 1 && e.parentElement.getBoundingClientRect().height > 1).map((e) => e.dataset.k)), [want], `the ${want} menu shows its own list alone (shut by ${tall ? 'height' : 'display'})`);
      }
      if (laid) for (const x of [60, 180]) {
        await copy.mouse.move(600, 600); await copy.waitForTimeout(300); await copy.mouse.move(x, 25, { steps: 4 }); await copy.waitForTimeout(400);
        const cols = await copy.evaluate(() => [...document.querySelectorAll('.col')].filter((e) => e.getBoundingClientRect().height > 1 && e.closest('#p').getBoundingClientRect().height > 1).map((e) => [e.children.length, getComputedStyle(e).marginLeft]));
        assert.deepEqual(cols, [[2, '0px'], [2, '80px'], [2, '80px']], `the menu at ${x} keeps its three spaced columns: ${JSON.stringify(cols)}`);
      }
      await copy.close();
    }
  } finally { await browser.close(); }
  process.exit(0);
}
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await ctx.route('https://app.test/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: APP }));
  await page.goto('https://site.test/');
  await page.waitForTimeout(500);
  // An earlier step that moves the pointer across the page (the pointer-field recorder) opens both menus first: the
  // app keeps each group it drew, faded out by an animation that is not part of the saved page.
  for (const sel of ['#one', '#two']) { await page.hover(sel); await page.waitForTimeout(200); await page.mouse.move(450, 650); await page.waitForTimeout(400); }
  const r = await recordInteractions(page, 'desktop');
  assert.equal(r.states.filter((s) => s.k === 'h').length, 2, 'both menus kept: ' + JSON.stringify(r).slice(0, 300));
  // The copy: the saved page with our act player instead of the app.
  const saved = await page.evaluate(() => { document.querySelectorAll('script[src]').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  const copy = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await copy.setContent(saved.replace('</body>', ACT_SCRIPT + '</body>'));
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('.grp')].filter((g) => g.getBoundingClientRect().height > 100).map((g) => g.textContent.split(' ')[0] + '@' + Math.round(document.getElementById('panel').getBoundingClientRect().left)));
  for (const [sel, want] of [['#one', 'Product@0'], ['#two', 'Resources@150'], ['#one', 'Product@0']]) {
    await copy.mouse.move(450, 650); await copy.waitForTimeout(300);
    await copy.hover(sel); await copy.waitForTimeout(400);
    assert.deepEqual(await shown(), [want], `hovering ${sel} shows the ${want} panel`);
  }
  const lists = spawnSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, PV_TEST_LISTS: '1', PRESERVE_PLATFORM: 'shopify' }, encoding: 'utf8' });
  assert.equal(lists.status, 0, 'menus whose list was in the panel before: ' + lists.stderr.slice(-600));
  console.log('acts shared panel hidden: ok');
} finally { await browser.close(); }
