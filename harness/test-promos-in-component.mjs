// A pop-up whose pinned layer is drawn inside a component, with its words and fields handed in from the page, is
// marked as a promotion: no element of the page itself is pinned, so nothing found it. A theme's own sign-up window
// built this way opened five seconds in; the live pictures had it over the first screen and the copy, which keeps
// only the page's own elements, showed its form as a band across the top of the page (Mackage, Shopify round 4,
// 2026-12-22). The same window with a long list inside it (every country, for the phone field) is still a pop-up,
// and a cookie notice drawn wholly inside a component (Axeptio's on the same store) is marked too. A page section
// that is a component with nothing pinned inside, and a component whose pinned box is a chat button, are not.
// Usage: node test-promos-in-component.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const marked = async (body, script) => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style><header style="height:60px">Shop <button>Menu</button></header><main><h1>New season</h1>${'<p>Four products and a story.</p>'.repeat(40)}</main>${body}<script>${script}</script>`);
  await p.evaluate(markPromos);
  const ids = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id));
  await p.close(); return ids;
};
const WINDOW = `for (const m of document.querySelectorAll('x-modal')) { const r = m.attachShadow({ mode: 'open' }); r.innerHTML = '<div style="position:fixed;inset:0;z-index:999"><div style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div><div style="position:relative;z-index:999;margin:5% 10%;background:#fff;height:80%"><button aria-label="Close">×</button><slot></slot></div></div>'; }`;
const FORM = '<h2>Sign-up</h2><p>Subscribe for the latest in private shopping.</p><form><input type="email" name="email"><button>Subscribe</button></form>';
assert.deepEqual(await marked(`<div class="section"><x-modal id="signup" role="dialog" aria-modal="true" style="display:contents"><div class="content">${FORM}</div></x-modal></div>`, WINDOW), ['signup'], 'a sign-up window pinned inside its component');
// The phone field's list of countries: more than a quarter of the page's elements, all inside the window.
assert.deepEqual(await marked(`<div hidden>${'<span>More of the page</span>'.repeat(150)}</div><x-modal id="signup" role="dialog" aria-modal="true" style="display:contents"><div class="content">${FORM}<ul hidden>${'<li><span>Country</span></li>'.repeat(60)}</ul></div></x-modal>`, WINDOW), ['signup'], 'the same window holding a long list');
// A section of the page that is a component: nothing pinned inside it.
assert.deepEqual(await marked(`<x-modal id="part"><div>${FORM}</div></x-modal>`, `document.querySelector('x-modal').attachShadow({ mode: 'open' }).innerHTML = '<div style="padding:40px"><slot></slot></div>';`), [], 'a section drawn by a component');
// A cookie notice drawn wholly inside a component whose element in the page is an empty, unpinned box.
const NOTICE = (words) => `document.querySelector('#mount').attachShadow({ mode: 'open' }).innerHTML = '<div style="position:fixed;left:0;bottom:0;z-index:9999"><div style="position:absolute;left:20px;bottom:20px;width:360px;height:380px;background:#fff">${words}</div></div>';`;
assert.deepEqual(await marked('<div id="holder" style="position:relative;z-index:2147483647"><div id="mount"></div></div>', NOTICE('<b>Cookies Notice</b><p>We use cookies to enhance your experience.</p><button>Customize my choices</button><button>Ok got it</button>')), ['mount'], 'a cookie notice inside a component');
assert.deepEqual(await marked('<div id="mount"></div>', NOTICE('<button>Chat with us</button>')), [], 'a chat button inside a component');
await browser.close();
console.log('ok: pop-ups and cookie notices pinned inside a component are marked');
