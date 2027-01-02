// A chat service's bubble is an overlay, on sites that aren't Squarespace (WePropel, a never-seen Webflow site,
// 2026-12-23): a small box pinned in a lower corner, above everything, with only the service's frame in it. It came up
// some seconds in, so the live pictures lacked it and the copy had it, over the slideshow's dots; the copy was held for
// dots that work. Marked like any other overlay: left out of the copy, hidden in the live pictures. A pinned film in a
// corner, the site's own pinned button, a frame in the middle of the window, a low layer and a Squarespace page are
// left alone. A feedback service's tab drawn inside an add-on's own element on a side of the window goes the same way
// (New York Cares' Usersnap tab, 2026-12-23). Usage: node test-chat-bubble.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = async (html, { off = false, width = 1440 } = {}) => {
  const p = await browser.newPage({ viewport: { width, height: 810 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style><main>${'<p>Story</p>'.repeat(60)}</main>${html}`);
  if (off) await p.evaluate(() => { window.__pvNoChat = 1; });
  await p.evaluate(markPromos);
  const ids = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id));
  await p.close();
  return ids;
};
const frame = (src = 'about:blank') => `<iframe src="${src}" style="width:100%;height:100%;border:0"></iframe>`;
const box = (id, css, inner) => `<div id="${id}" style="position:fixed;${css}">${inner}</div>`;
const corner = 'right:166px;bottom:96px;width:350px;height:197px;z-index:2147483000';

assert.deepEqual(await page(box('chat', corner, frame())), ['chat'], 'a bubble in the lower right corner');
assert.deepEqual(await page(box('chat', 'left:20px;bottom:20px;width:64px;height:64px;z-index:999999', frame())), ['chat'], 'a round launcher in the lower left corner');
assert.deepEqual(await page(box('chat', 'right:12px;bottom:12px;width:300px;height:160px;z-index:2147483000', frame()), { width: 390 }), ['chat'], 'the bubble on a phone');
assert.deepEqual(await page(`<iframe id="chat" src="about:blank" style="position:fixed;right:20px;bottom:20px;width:80px;height:80px;border:0;z-index:2147483647"></iframe>`), ['chat'], 'a frame pinned by itself');
assert.deepEqual(await page(box('chat', corner, frame()), { off: true }), [], 'with the switch off it stays');
assert.deepEqual(await page(box('film', corner, frame('https://player.vimeo.com/video/1'))), [], 'a film pinned in the corner is the site\'s');
assert.deepEqual(await page(box('cta', corner, `<a href="/book">Book a call</a>${frame()}`)), [], 'a pinned box with a link of the page\'s own');
assert.deepEqual(await page(box('mid', 'left:545px;bottom:96px;width:350px;height:197px;z-index:2147483000', frame())), [], 'a frame in the middle of the window');
assert.deepEqual(await page(box('bar', 'left:0;right:0;bottom:0;height:90px;z-index:2147483000', frame())), [], 'a strip across the whole bottom');
assert.deepEqual(await page(box('top', 'right:20px;top:20px;width:350px;height:197px;z-index:2147483000', frame())), [], 'a frame in an upper corner');
assert.deepEqual(await page(box('low', 'right:166px;bottom:96px;width:350px;height:197px;z-index:20', frame())), [], 'a low layer');
assert.deepEqual(await page(box('big', 'right:0;bottom:0;width:900px;height:600px;z-index:2147483000', frame())), [], 'a box over a fifth of the window');
assert.deepEqual(await page(`<div class="sqs-layout"></div>${box('chat', corner, frame())}`), [], 'a Squarespace page is left as it was');
// Pinned at a point with no size of its own, the launcher and its message hanging off it (Bambuser on Mackage).
const point = (x) => `<div id="chat" style="position:fixed;${x};bottom:12px;width:0;height:0;z-index:2147483646"><div style="position:absolute;right:0;bottom:0;width:62px;height:62px">${frame()}</div><div style="position:absolute;right:0;bottom:78px;width:292px;height:165px">${frame()}</div></div>`;
assert.deepEqual(await page(point('right:12px'), { width: 390 }), ['chat'], 'a chat hanging off a pinned point, on a phone');
assert.deepEqual(await page(point('right:12px')), ['chat'], '…and on a desktop');
assert.deepEqual(await page(point('left:800px')), [], '…but not in the middle of the window');
const tab = (tag, css) => `<${tag} id="tab"></${tag}><script>document.getElementById('tab').attachShadow({mode:'open'}).innerHTML='<button style="position:fixed;${css}">Feedback</button>'</script>`;
assert.deepEqual(await page(tab('us-button', 'right:0;top:282px;width:38px;height:100px'), { width: 390 }), ['tab'], "a feedback service's tab on the side of the window");
assert.deepEqual(await page(tab('us-button', 'right:0;top:282px;width:38px;height:100px'), { width: 390, off: true }), [], 'the tab stays with the switch off');
// Usersnap also keeps an empty pinned holder beside its tab, nothing by nothing (New York Cares, round 6, 2026-12-24).
const tab2 = (css) => `<us-button id="tab"></us-button><script>document.getElementById('tab').attachShadow({mode:'open'}).innerHTML='<div style="position:fixed;left:0;top:0;width:0;height:0"></div><button style="position:fixed;${css}">Feedback</button>'</script>`;
assert.deepEqual(await page(tab2('right:0;top:282px;width:38px;height:100px'), { width: 390 }), ['tab'], 'a feedback tab beside an empty pinned holder is still the tab');
assert.deepEqual(await page(tab('site-banner', 'left:0;right:0;top:0;height:300px'), { width: 390 }), [], "a big pinned part of the site's own element");
assert.deepEqual(await page(tab('site-pill', 'left:150px;top:100px;width:90px;height:40px'), { width: 390 }), [], 'a small pinned part high in the middle');
const glia = (label, css = 'right:10px;bottom:10px;width:60px;height:60px', z = 2147483647, extra = '') => `<div style="position:absolute;z-index:${z}"><div id="tab" style="position:fixed;${css}"><div role="button" tabindex="0" aria-label="${label}" aria-haspopup="dialog"><svg width="20" height="20"></svg><div>${label}</div>${extra}</div></div></div>`;
assert.deepEqual(await page(glia("Let's talk!"), { width: 390 }), ['tab'], "a chat service's launcher drawn in the page (B1 Bank's Glia tab)");
assert.deepEqual(await page(glia("Let's talk!"), { width: 390, off: true }), [], 'the launcher stays with the switch off');
assert.deepEqual(await page(glia('Menu'), { width: 390 }), [], 'a pinned control named for something else');
assert.deepEqual(await page(glia("Let's talk!", 'right:10px;bottom:10px;width:60px;height:60px', 5), { width: 390 }), [], 'one in a low layer');
assert.deepEqual(await page(glia('Chat with us', 'right:10px;bottom:10px;width:60px;height:60px', 2147483647, '<a href="/contact">Contact</a>'), { width: 390 }), [], 'one with a link of the page\'s own');
assert.deepEqual(await page(glia("Let's talk!", 'left:150px;top:300px;width:90px;height:60px'), { width: 390 }), [], 'one in the middle of the window');
// The window the same service opens later goes with its bubble, whatever its size (Guests on Earth, 2026-12-29); a frame of
// the site's own that comes up over the page does not.
const later = async (off) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.setContent(`<!doctype html><body style="margin:0"><main style="height:3000px"><a href="/a">Shop</a></main><div id="service"><div><iframe id="bubble" src="about:blank" style="position:fixed;right:20px;bottom:20px;width:70px;height:64px;border:0;z-index:2147483636"></iframe></div></div><div id="site"></div></body>`);
  if (off) await p.evaluate(() => { window.__pvNoChatWin = 1; });
  await p.evaluate(markPromos);
  await p.evaluate(() => { const add = (to, id) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = 'position:fixed;left:20px;top:230px;width:350px;height:420px;border:0;z-index:2147483636'; to.appendChild(f); }; add(document.querySelector('#service > div'), 'window'); add(document.getElementById('site'), 'tour'); });
  await p.evaluate(markPromos);
  const ids = await p.evaluate(() => ['bubble', 'window', 'tour'].map((i) => !!document.getElementById(i).closest('[data-preserve-promo]'))); await p.close(); return ids;
};
assert.deepEqual((await later()).slice(0, 2), [true, true], "the service's window is set aside with its bubble");
assert.deepEqual(await later(true), [true, false, false], 'with the rule off it stays, like any other frame');
assert.equal((await later())[2], false, "a frame outside the service's own place stays");
// What that window did to the page goes with it: everything beside it marked hidden and closed to the pointer
// (promoHides). Not while a window of the site's own is open, and what stood hidden before stays so.
const hides = async ({ off, own, inert, name = '__pvNoPromoHides' } = {}) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const m = inert ? 'aria-hidden="true" inert' : 'aria-hidden="true" data-focus-on-hidden="true"';
  await p.setContent(`<!doctype html><style>[data-focus-on-hidden]{pointer-events:none!important}</style><body style="margin:0"><header ${m}><button id="menu">Menu</button></header><div id="drawer" ${m} style="position:fixed;left:-400px;top:0;width:300px;height:600px">Drawer</div><main style="height:3000px" ${m}><a href="/a">Shop</a></main>${own ? '<div role="dialog" style="position:fixed;left:40px;top:80px;width:300px;height:300px;background:#fff">Pick a size</div>' : ''}<div id="service"><iframe id="bubble" src="about:blank" style="position:fixed;right:20px;bottom:20px;width:70px;height:64px;border:0;z-index:2147483636"></iframe></div></body>`);
  if (off) await p.evaluate((name) => { window[name] = 1; }, name);
  await p.evaluate(markPromos);
  const r = await p.evaluate(() => [document.getElementById('menu').closest('[inert]') ? 'none' : getComputedStyle(document.getElementById('menu')).pointerEvents, document.querySelector('header').getAttribute('aria-hidden'), document.getElementById('drawer').getAttribute('aria-hidden')]); await p.close(); return r;
};
assert.deepEqual(await hides(), ['auto', null, 'true'], 'the page answers the pointer again');
assert.deepEqual(await hides({ own: true }), ['none', 'true', 'true'], "the site's own window keeps the page behind it shut");
assert.deepEqual(await hides({ off: true }), ['none', 'true', 'true'], 'with the rule off it stays shut');
// The same where the window says it with the browser's own "inert" (Almada Label's cookie window, 2026-12-30).
assert.deepEqual(await hides({ inert: true }), ['auto', null, 'true'], 'inert parts answer again');
assert.deepEqual(await hides({ inert: true, own: true }), ['none', 'true', 'true'], "not behind the site's own window");
assert.deepEqual(await hides({ inert: true, off: true, name: '__pvNoPromoInert' }), ['none', 'true', 'true'], 'with the rule off they stay shut');
await browser.close();
console.log('chat bubble: ok');
