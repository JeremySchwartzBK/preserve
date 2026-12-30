// A component that only arranges the page's own content (a theme's menu list: a slot and a few rules in a shadow
// root) is kept, its shadow tree written on the element and attached again in the copy, instead of being swapped for a
// photo; a widget that draws everything inside its shadow root is still photographed (Cranks and Coffee's menu was a
// picture, Shopify working set, 2026-12-22). Usage: node test-capture-shadow-kept.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { shadowStills } = await import('./capture.mjs');
const { SHADOW_SCRIPT } = await import('./build.mjs');
const PAGE = `<!doctype html><body style="margin:0">
<menu-list id="m"><a href="/a" style="width:100px;height:20px;display:block">Apparel</a><a href="/b" style="width:100px;height:20px;display:block">Cycling</a></menu-list>
<search-box id="w" style="display:block;width:200px;height:40px"></search-box>
<colour-chip id="c" style="display:block;width:18px;height:18px;background:#fc0;box-shadow:0 0 0 1px #999"></colour-chip>
<pic-frame id="p"><span>caption</span></pic-frame>
<account-button id="a" style="display:flex;width:80px;height:44px"><b slot="avatar" style="width:40px;height:20px;display:block">Account</b></account-button>
<script>
customElements.define('colour-chip',class extends HTMLElement{});
class L extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<form>Sign in <input></form>'}}customElements.define('login-form',L);
class A extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<style>button{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;padding:0;background:none;font:inherit}dialog{display:block;visibility:hidden;position:fixed}</style><button><slot name="avatar"><svg width="9" height="9"></svg></slot></button><dialog><h2>Sign in</h2><login-form></login-form></dialog>'}}customElements.define('account-button',A);
class M extends HTMLElement{constructor(){super();const s=this.attachShadow({mode:'open'});s.innerHTML='<link rel="stylesheet" href="data:text/css,.row%7Bgap:10px%7D"><div part="list" class="row"><slot></slot></div>';const sh=new CSSStyleSheet();sh.replaceSync(':host{display:block}.row{display:flex}');s.adoptedStyleSheets=[sh]}}customElements.define('menu-list',M);
class W extends HTMLElement{constructor(){super();this.attachShadow({mode:'closed'}).innerHTML='<input placeholder="Search" style="width:190px;height:30px">'}}customElements.define('search-box',W);
class P extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="width:50px;height:50px"><slot></slot>'}}customElements.define('pic-frame',P);
</script></body>`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'shk-'));
const b = await launch();
try {
  const run = async () => { const page = await b.newPage({ viewport: { width: 800, height: 600 } }); await page.setContent(PAGE); await page.waitForTimeout(300); const info = {}; await shadowStills(page, out, 'desktop', info);
    return [page, info, await page.evaluate(() => ['m', 'w', 'p', 'a'].map((id) => { const e = document.getElementById(id); return [e.hasAttribute('data-pv-shadow'), e.hasAttribute('data-preserve-still')]; }))]; };
  const [page, info, marks] = await run();
  assert.deepEqual(marks, [[true, false], [false, true], [false, true], [true, false]], 'the account button keeps the page\'s own label; the menu is kept; the search box and the frame with a picture of its own are photographed');
  assert.deepEqual(info.shadowKept.desktop, ['menu-list', 'account-button']);
  // An empty element coloured by the page's own rules, with nothing sealed in it, stays; the sealed box beside it, a closed one, is still photographed.
  assert.equal(await page.evaluate(() => document.getElementById('c').hasAttribute('data-preserve-still')), false, 'the colour chip stays'); assert.equal(info.shadowBare.desktop, 1);
  process.env.PRESERVE_OFF = 'stillNotBare'; { const [q] = await run(); delete process.env.PRESERVE_OFF; assert.equal(await q.evaluate(() => document.getElementById('c').hasAttribute('data-preserve-still')), true, 'photographed with the rule off'); await q.close(); }
  // The copy: no component code, the saved tree attached by our script.
  const html = await page.evaluate(() => document.getElementById('m').outerHTML);
  const copy = await b.newPage({ viewport: { width: 800, height: 600 } });
  await copy.setContent(`<!doctype html><body style="margin:0">${html}${SHADOW_SCRIPT}</body>`);
  const xs = await copy.evaluate(() => [...document.querySelectorAll('#m a')].map((a) => Math.round(a.getBoundingClientRect().left) + ',' + Math.round(a.getBoundingClientRect().top)));
  assert.deepEqual(xs, ['0,0', '110,0'], 'the links sit side by side with the gap the component\'s linked style sheet gives them');
  // The account button (Shopify's <shopify-account>): the label where it stood, nothing of the shut sign-in window.
  const at = (q) => q.evaluate(() => { const r = document.querySelector('#a b').getBoundingClientRect(), h = document.getElementById('a').getBoundingClientRect(); return [r.left - h.left, r.top - h.top, r.width, r.height].map(Math.round).join(); });
  const acc = await page.evaluate(() => document.getElementById('a').outerHTML);
  await copy.setContent(`<!doctype html><body style="margin:0">${acc}${SHADOW_SCRIPT}</body>`);
  assert.equal(await at(copy), await at(page), 'the account label stands where it did');
  assert.equal(await copy.evaluate(() => document.getElementById('a').shadowRoot.querySelectorAll('dialog,login-form').length), 0);
  process.env.PRESERVE_OFF = 'shadowSlotted';
  const [, , was] = await run(); assert.deepEqual(was[3], [false, true], 'that rule off: photographed as before');
  process.env.PRESERVE_OFF = 'shadowKept';
  const [, , off] = await run(); delete process.env.PRESERVE_OFF;
  assert.deepEqual(off[0], [false, true], 'with the rule off the menu is photographed as before');
  // A strip its component's script moves for ever, by an animation on the slot itself (<marquee-text>, Aglaiaco, 2026-12-30).
  const STRIP = `<!doctype html><body style="margin:0;--flip:1"><marquee-text id="t" style="display:block;overflow:hidden;width:600px"><b style="display:block;width:400px;height:30px">Elle</b><b style="display:block;width:400px;height:30px">Vogue</b></marquee-text><script>
customElements.define('marquee-text',class extends HTMLElement{constructor(){super();const s=this.attachShadow({mode:'open'});s.innerHTML='<slot part="scroller"></slot><style>slot{display:inline-flex}</style>';s.querySelector('slot').animate({transform:['translateX(0)','translateX(calc(var(--flip) * -100%))']},{duration:4000,iterations:Infinity,easing:'linear'})}});</script></body>`;
  for (const off of ['', 'shadowMoves']) {
    process.env.PRESERVE_OFF = off; const q = await b.newPage({ viewport: { width: 800, height: 600 } }); await q.setContent(STRIP); await q.waitForTimeout(200); await shadowStills(q, out, 'desktop', {});
    const kept = await q.evaluate(() => document.getElementById('t').outerHTML); await q.close();
    const c = await b.newPage({ viewport: { width: 800, height: 600 } }); await c.setContent(`<!doctype html><body style="margin:0;--flip:1">${kept}${SHADOW_SCRIPT}</body>`);
    const x = () => c.evaluate(() => document.querySelector('#t b').getBoundingClientRect().left); const x0 = await x(); await c.waitForTimeout(1000); const d = await x() - x0; await c.close();
    assert.ok(off ? d === 0 : d < -60 && d > -400, `the strip glides on at its own pace ${off}: ${d}`);
  }
  delete process.env.PRESERVE_OFF;
  // A theme's drawer: box, dimmer and close button in the shadow tree, faded in by its script, shut and not drawn when
  // the page is saved (Mackage's phone menu, 2026-12-27). It is kept as it stood open, and its own button and dimmer close it.
  const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs'); const { ACT_SCRIPT } = await import('./build.mjs');
  const DRAWER = `<!doctype html><head><style>side-drawer:not([open]){display:none}side-drawer::part(base){position:fixed;inset:0;display:grid;z-index:9}side-drawer::part(dim){position:fixed;inset:0;background:rgba(0,0,0,.4)}side-drawer::part(box){position:relative;width:300px;height:100%;background:#fff}</style></head><body style="margin:0;height:1500px;background:#cde"><header><button id="b" aria-controls="d" style="width:60px;height:40px">Menu</button></header><main style="height:900px">Page</main>
<side-drawer id="d" class="drawer"><nav><a href="/a" style="display:block;height:40px">Shop</a><a href="/c" style="display:block;height:40px">About</a></nav></side-drawer><script>
class D extends HTMLElement{constructor(){super();const s=this.attachShadow({mode:'open'});s.innerHTML='<div part="base"><div part="dim"></div><div part="box"><button part="close-button" style="position:absolute;right:4px;top:4px;width:30px;height:30px"><span>Close</span></button><slot></slot></div></div>';s.querySelector('button').onclick=()=>this.shut();s.querySelector('[part=dim]').onclick=()=>this.shut()}
open(){this.setAttribute('open','');this.style.display='contents';this.shadowRoot.querySelector('[part=box]').style.opacity='1';document.documentElement.classList.add('lock')}shut(){this.removeAttribute('open');this.style.display='none';this.shadowRoot.querySelector('[part=box]').style.opacity='0';document.documentElement.classList.remove('lock')}}customElements.define('side-drawer',D);
document.getElementById('b').addEventListener('click',()=>d.hasAttribute('open')?d.shut():d.open());addEventListener('keydown',e=>{if(e.key==='Escape')d.shut()});
//# sourceURL=https://theme.example/x.js
</script></body>`;
  // The same drawer whose element never has a box of its own and is shut inside the sealed part (Mackage's sign-up
  // window stood at the top of the desktop copy, 2026-12-27).
  const BOXLESS = DRAWER.replace('side-drawer:not([open]){display:none}', 'side-drawer{display:contents}').replace('<div part="base">', '<div part="base" style="display:none!important">')
    .replace("this.style.display='contents'", "this.shadowRoot.querySelector('[part=base]').style.display=''").replace("this.style.display='none'", "this.shadowRoot.querySelector('[part=base]').style.setProperty('display','none','important')");
  assert.equal(BOXLESS.split("querySelector('[part=base]')").length, 3);
  const drawer = async (off, page = DRAWER, strip = (h) => h) => {
    if (off) process.env.PRESERVE_OFF = off;
    const ctx = await b.newContext({ viewport: { width: 800, height: 600 } }); await ctx.addInitScript(LISTEN_INIT);
    await ctx.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
    const p = await ctx.newPage(); await p.goto('http://shop.test/'); await p.waitForTimeout(300);
    const rec = await recordInteractions(p, 'desktop'); await shadowStills(p, out, 'desktop', {}); delete process.env.PRESERVE_OFF;
    const saved = await p.evaluate(() => { document.querySelectorAll('script:not([type])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
    assert.ok(saved.includes('preserve-acts-data'), 'the press is recorded ' + JSON.stringify(rec).slice(0, 300));
    const c = await b.newPage({ viewport: { width: 800, height: 600 } }); await c.setContent(strip(saved).replace('</body>', SHADOW_SCRIPT + ACT_SCRIPT + '</body>')); await c.waitForTimeout(200);
    const seen = () => c.evaluate(() => { const e = document.getElementById('d'), x = e.shadowRoot?.querySelector('[part=box]'); return getComputedStyle(e).display === 'none' ? 'shut' : x && x.getBoundingClientRect().height === innerHeight && getComputedStyle(x).opacity === '1' ? 'in its box' : 'no box'; });
    const got = [await seen()];
    await c.mouse.click(30, 20); await c.waitForTimeout(200); got.push(await seen()); if (off) return got;
    await c.mouse.click(280, 20); await c.waitForTimeout(200); got.push(await seen());
    await c.mouse.click(30, 20); await c.waitForTimeout(200); await c.mouse.click(700, 300); await c.waitForTimeout(200); got.push(await seen());
    return got;
  };
  assert.deepEqual(await drawer(), ['shut', 'in its box', 'shut', 'shut'], 'the drawer opens in its box, and its own close button and its dimmer shut it');
  assert.deepEqual(await drawer(null, BOXLESS), ['shut', 'in its box', 'shut', 'shut'], 'and so does one whose element has no box of its own');
  // And one that has come up by itself before any press, so that it is put aside as a pop-up while its own button is
  // pressed (Mackage's sign-up window again, 2026-12-28): shut in the copy, and its button opens it in its box.
  const TIMED = BOXLESS.replace('<div part="base" style="display:none!important">', '<div part="base">').replace('id="d" class="drawer">', 'id="d" class="drawer" role="dialog" aria-modal="true"><h2>Sign up</h2><form><input type="email"></form>').replace('<nav>', '<div>').replace('</nav>', '</div>').replace('z-index:9}', 'z-index:999}');
  assert.deepEqual(await drawer(null, TIMED), ['shut', 'in its box', 'shut', 'shut'], 'a window that also comes up by itself is shut until its button is pressed');
  await assert.rejects(drawer('ownWindowShut', TIMED), /the press is recorded/, 'that rule off: the press is not seen'); delete process.env.PRESERVE_OFF;
  // A small script of the owner's that the copy keeps may be what brings it up: it stays shut until its button is pressed.
  { const { OWN_SHUT_SCRIPT } = await import('./build.mjs');
    const run2 = async (guard, flag) => { const c = await b.newPage({ viewport: { width: 800, height: 600 } });
      await c.setContent(`<body><button id="o" aria-controls="w">sign up</button><div id="w" data-pv-ownshut style="display: none;">window</div>${flag ? `<script>window.${flag}=true</script>` : ''}${guard}<script>const w=document.getElementById('w');setTimeout(()=>{w.style.display='contents';w.setAttribute('open','')},150);document.getElementById('o').onclick=()=>{setTimeout(()=>w.style.display='block',50)};addEventListener('keydown',()=>w.style.display='none')</script></body>`);
      const st = () => c.evaluate(() => w.style.display + (w.hasAttribute('open') ? ' open' : '')); await c.waitForTimeout(400); const got = [await st()];
      await c.click('#o'); await c.waitForTimeout(200); got.push(await st()); await c.keyboard.press('Escape'); await c.waitForTimeout(100); got.push(await st()); await c.close(); return got; };
    assert.deepEqual(await run2(OWN_SHUT_SCRIPT), ['none', 'block', 'none'], 'the owner\'s timer does not open it; its button does');
    // The check's own looks are held the same; only the styles step, which sets each state itself, is let through.
    assert.equal((await run2(OWN_SHUT_SCRIPT, '__pvStill'))[0], 'none', 'nor while the check looks');
    assert.equal((await run2(OWN_SHUT_SCRIPT, '__pvReads'))[0], 'contents open', 'the styles step sets states itself');
    assert.equal((await run2(''))[0], 'contents open', 'without the script it comes up by itself'); }
  // The copy's stylesheet has nothing for the named pieces of a sealed part: the page's rules for them travel inside it
  // (Element Matcha's phone menu, 2026-12-28), variables, media rules and rules hung on [open] with them.
  const PARTS = DRAWER.replace('side-drawer::part(box){position:relative;width:300px;height:100%;background:#fff}', ':root{--w:300px}@media (min-width:100px){:where(.drawer,.modal)::part(box){position:relative;width:var(--w);height:50%;background:#fff}}.drawer[open]::part(box){height:100%}').replace('<style>', '<style data-pv-own="1">');
  const bare = async (off) => drawer(off, PARTS, (h) => h.replace(/<style data-pv-own="1">.*?<\/style>/s, '<style>side-drawer:not([open]){display:none}</style>'));
  assert.deepEqual(await bare(), ['shut', 'in its box', 'shut', 'shut'], 'the page\'s rules for its pieces are kept with it');
  assert.deepEqual(await bare('shadowParts'), ['shut', 'no box'], 'that rule off: no box');
  // A shorthand with a variable and one of its longhands set again: the rest of it is kept too (Mackage's product
  // window had no background, 2026-12-28).
  const bg = async (off) => { if (off) process.env.PRESERVE_OFF = off; const p = await b.newPage(); await p.setContent(DRAWER.replace('height:100%;background:#fff}', 'height:100%;background:rgb(var(--bg));background-image:var(--none)}').replace('<style>', '<style>:root{--bg:1 2 3;--none:none}')); await p.waitForTimeout(200); await p.evaluate(() => { const d = document.getElementById('d'); d.open(); d.style.cssText = 'display:block;height:60px'; });
    await shadowStills(p, out, 'desktop', {}); delete process.env.PRESERVE_OFF; const t = await p.evaluate(() => { const k = document.getElementById('d').getAttribute('data-pv-shadow'); return k ? atob(k) : ''; }); await p.close(); return /background-color: rgb\(1,? 2,? 3\)/.test(t); };
  assert.equal(await bg(), true, 'the background colour is kept'); assert.equal(await bg('shadowPartsWhole'), false, 'that rule off: lost');
  // A height the site keeps on the page's root by script stays by name: the copy leaves the bar of announcements out and
  // keeps its height there as nought (Mackage's menu veil began 45 px under its header, 2026-12-28).
  const root = async (off) => { if (off) process.env.PRESERVE_OFF = off; const p = await b.newPage(); await p.setContent(DRAWER.replace('side-drawer::part(dim){position:fixed;inset:0;', ':root{--gap:7px}side-drawer::part(dim){position:fixed;inset:0;top:calc(var(--bar) + var(--gap));')); await p.waitForTimeout(200); await p.evaluate(() => { document.documentElement.style.setProperty('--bar', '45px'); const d = document.getElementById('d'); d.open(); d.style.cssText = 'display:block;height:60px'; });
    await shadowStills(p, out, 'desktop', {}); delete process.env.PRESERVE_OFF; const t = await p.evaluate(() => { const k = document.getElementById('d').getAttribute('data-pv-shadow'); return k ? atob(k) : ''; }); await p.close(); return /calc\([^;]*7px\)/.test(t) && /var\(--bar, 45px\)/.test(t); };
  assert.equal(await root(), true, 'the height on the root is kept by name, the one from the stylesheet as it is'); assert.equal(await root('shadowPartsRoot'), false, 'that rule off: a fixed number');
  // A piece measured by a value the press writes on the element ("100% less --top") follows it (Mackage's phone menu,
  // 2026-12-28): at rest the value is not there, and the piece was saved the whole window tall.
  const LESS = PARTS.replace('.drawer[open]::part(box){height:100%}', '.drawer[open]::part(box){height:calc(200% - var(--top, 0px))}').replace("this.style.display='contents'", "this.style.display='contents';this.style.setProperty('--top','600px')");
  assert.ok(LESS.split('--top').length === 3, 'the page writes it');
  const less = (off) => drawer(off, LESS, (h) => h.replace(/<style data-pv-own="1">.*?<\/style>/s, '<style>side-drawer:not([open]){display:none}</style>'));
  assert.deepEqual((await less()).slice(0, 2), ['shut', 'in its box'], 'a value written by the press sizes the piece');
  assert.deepEqual((await less('shadowPartsLive')).slice(0, 2), ['shut', 'no box'], 'that rule off: twice as tall');
  assert.deepEqual(await drawer('shadowOpened'), ['shut', 'no box'], 'that rule off: the content opens with no box, as before');
  // A small sealed icon in a shut menu, Shopify's account button beside a cart (Dos Foxes' phone menu, 2026-12-30):
  // the room its sealed part leaves round it, and its own display, are kept, so the cart stands where it did.
  const ICON = `<!doctype html><body style="margin:0;height:1500px;background:#cde"><header><button id="b" aria-expanded="false" aria-controls="n" style="width:60px;height:40px">Menu</button></header><main style="height:900px">Page</main>
<div id="n" style="display:none;position:fixed;top:60px;left:0;width:400px;height:500px;background:#fff"><ul style="margin:0;padding:0;font-size:0"><li style="display:inline"><acct-icon id="i"><i slot="avatar" style="display:block;width:20px;height:20px;background:#000"></i></acct-icon></li><li style="display:inline"><a id="cart" href="/cart" style="display:inline-block;width:20px;height:20px;background:#c00"></a></li></ul><a href="/a" style="display:block;height:60px;font-size:20px">Shop</a></div><script>
class F extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<form><input></form>'}}customElements.define('acct-form',F);
class I extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<style>:host{display:inline-block}button{display:block;padding:0 8px;border:0;background:none}dialog{display:block;visibility:hidden;position:fixed}</style><button><slot name="avatar"></slot></button><dialog><acct-form></acct-form></dialog>'}}customElements.define('acct-icon',I);
document.getElementById('b').addEventListener('click',()=>{const o=n.style.display==='none';n.style.display=o?'block':'none';b.setAttribute('aria-expanded',String(o))});
//# sourceURL=https://theme.example/x.js
</script></body>`;
  const icon = async (off) => {
    if (off) process.env.PRESERVE_OFF = off;
    const ctx = await b.newContext({ viewport: { width: 800, height: 600 } }); await ctx.addInitScript(LISTEN_INIT);
    await ctx.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ICON }));
    const p = await ctx.newPage(); await p.goto('http://shop.test/'); await p.waitForTimeout(300);
    await recordInteractions(p, 'desktop'); await shadowStills(p, out, 'desktop', {}); delete process.env.PRESERVE_OFF;
    const saved = await p.evaluate(() => { document.querySelectorAll('script:not([type])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
    const c = await ctx.newPage(); await c.setContent(saved.replace('</body>', SHADOW_SCRIPT + ACT_SCRIPT + '</body>')); await c.waitForTimeout(200);
    await c.mouse.click(30, 20); await c.waitForTimeout(300);
    return c.evaluate(() => { const l = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top].map(Math.round).join(); }; return [l('#i i'), l('#cart')]; });
  };
  assert.deepEqual(await icon(), ['8,60', '36,60'], 'the icon keeps the room round it, the cart its place');
  assert.notDeepEqual(await icon('shadowSmall'), ['8,60', '36,60'], 'that rule off: they stand closer');
  console.log('capture shadow kept: ok');
} finally { await b.close(); fs.rmSync(out, { recursive: true, force: true }); }
