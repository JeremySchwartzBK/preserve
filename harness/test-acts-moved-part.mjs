// A part a press moves to another place in the page (interact.mjs "moved" + build.mjs ACT_SCRIPT "re"): Webflow lifts
// an open phone menu out of the header bar into a layer under it, and puts it back on closing. Played back in the
// bar, the menu came out as narrow as its slot there (Sofia Larios, 2026-12-22). In the copy the press moves the
// menu into the layer, where it is as wide as the window, and the second press puts it back where it was.
// With PRESERVE_OFF=pressMoves no move is kept.
// Usage: node test-acts-moved-part.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

let SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .bar{position:relative;display:flex;height:60px;background:#eee}
.slot{width:120px;margin-left:auto} .menu{display:none;background:#fff;border:1px solid #000} .menu.open{display:block}
.layer{display:none;position:absolute;left:0;right:0;top:60px} .btn{width:44px;height:44px;background:#333}
main{height:1400px;background:#cde}
</style></head><body>
<div class="bar" id="bar"><div class="btn" id="btn" role="button" aria-label="menu" tabindex="0"></div><div class="slot" id="slot"><nav class="menu" id="menu"><a href="/a">One</a> <a href="/b">Two</a> <a href="/c">Three</a></nav></div>
<div class="layer" id="layer"></div></div>
<main>Page</main>
<script src="https://plugin.test/p.js"></script></body></html>`;
let PLUGIN = `
const menu = document.getElementById('menu'), layer = document.getElementById('layer'), slot = document.getElementById('slot');
document.getElementById('btn').addEventListener('click', () => {
  if (menu.classList.contains('open')) { menu.classList.remove('open'); layer.style.display = ''; slot.appendChild(menu); }
  else { layer.appendChild(menu); layer.style.display = 'block'; menu.classList.add('open'); }
});
`;
const browser = await launch();
try {
  const run = async () => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 800 }, hasTouch: true });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.goto('https://site.test/');
    const rec = await recordInteractions(page, 'mobile');
    const html = (await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
    const copy = await (await browser.newContext({ viewport: { width: 400, height: 800 } })).newPage();
    await copy.setContent(html);
    return { rec, copy, html };
  };
  const look = (copy) => copy.evaluate(() => { const m = document.getElementById('menu'), r = m.getBoundingClientRect(); return { in: m.parentElement.id, w: Math.round(r.width), top: Math.round(r.top) }; });
  const { rec, copy, html } = await run();
  assert.equal(rec.kept, 1, 'the menu press is kept: ' + JSON.stringify(rec));
  assert.ok(/"re":\[\[/.test(html), 'with where the menu went');
  assert.deepEqual(await look(copy), { in: 'slot', w: 0, top: 0 }, 'closed at rest, in the bar');
  await copy.click('#btn'); await sleep(300);
  let l = await look(copy);
  assert.equal(l.in, 'layer', 'the press lifts the menu into the layer: ' + JSON.stringify(l)); assert.ok(l.w >= 390 && l.top === 60, 'as wide as the window, under the bar: ' + JSON.stringify(l));
  await copy.click('#btn'); await sleep(300);
  assert.equal((await look(copy)).in, 'slot', 'the second press puts it back');

  // One drawer shared by two buttons: closing it with the second one's content overwrites the menu's own place, and the
  // menu is gone from the page by the time it is saved (Tenn Travel, 2026-12-27; other platforms).
  const plug = PLUGIN, body = SITE;
  SITE = SITE.replace('<div class="slot"', '<div class="btn" id="btn2" role="button" aria-label="cart" tabindex="0"></div><div class="slot"').replace('<main>', '<div id="cart" style="display:none;height:300px;background:#fc9">Your cart is empty, have a look around</div><main>');
  PLUGIN += `menu.__init = 1; const cart = document.getElementById('cart'); let on = 0; document.getElementById('btn2').addEventListener('click', () => { on = !on;
    if (on) { const c = cart.cloneNode(true); c.id = 'cart2'; c.style.display = 'block'; layer.replaceChildren(c); layer.style.display = 'block'; } else { layer.style.display = ''; slot.replaceChildren(...layer.childNodes); } });`;
  process.env.PRESERVE_PLATFORM = 'shopify';
  const shared = await run(); await shared.copy.click('#btn'); await sleep(300);
  l = await look(shared.copy); assert.equal(l.in, 'layer', 'the menu is still there to open: ' + JSON.stringify([l, shared.rec])); assert.ok(l.w >= 390);
  process.env.PRESERVE_OFF = 'movedBackHome';
  assert.ok(!/id="menu"/.test((await run()).html), 'switched off, the menu is lost');
  delete process.env.PRESERVE_OFF; PLUGIN = plug; SITE = body;

  // A menu lifted out of its header onto the page itself, where the header has a shift on it and would hold the menu,
  // pinned to the window, inside its own 60 px (Element Matcha, 2026-12-28; other platforms).
  SITE = SITE.replace('.bar{', '.menu.open{position:fixed;inset:60px 0 0} .bar{transform:translateY(0);').replace('<div class="layer" id="layer"></div>', '');
  PLUGIN = PLUGIN.replace("document.getElementById('layer')", 'document.body').replace("layer.style.display = '';", '').replace("layer.style.display = 'block';", '');
  const tall = async () => { const { copy: c } = await run(); await c.click('#btn'); await sleep(300); return c.evaluate(() => [document.getElementById('menu').parentElement.tagName, Math.round(document.getElementById('menu').getBoundingClientRect().height) >= 700]); };
  assert.deepEqual(await tall(), ['BODY', true], 'lifted onto the page, as tall as the window');
  process.env.PRESERVE_OFF = 'movesToPage'; assert.deepEqual(await tall(), ['DIV', false], 'that rule off: held in the header');
  delete process.env.PRESERVE_PLATFORM; PLUGIN = plug; SITE = body;

  process.env.PRESERVE_OFF = 'pressMoves';
  const off = await run();
  assert.ok(!/"re":\[\[/.test(off.html), 'switched off, no move is kept');
  console.log('ok: a part a press moves elsewhere is moved in the copy too');
} finally { await browser.close(); }
