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
<pic-frame id="p"><span>caption</span></pic-frame>
<account-button id="a" style="display:flex;width:80px;height:44px"><b slot="avatar" style="width:40px;height:20px;display:block">Account</b></account-button>
<script>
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
  console.log('capture shadow kept: ok');
} finally { await b.close(); fs.rmSync(out, { recursive: true, force: true }); }
