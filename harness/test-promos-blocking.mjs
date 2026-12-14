// A pop-up that opened by itself and takes every tap is marked as a promotion whatever it is called, so the capture
// can press what is under it and the copy leaves it out (Alia's scratch card over Besame Cosmetics' phone page, first
// Shopify round 2026-12-09: see-through outer box, backdrop inside, so the dimmed-layer test missed it). A cookie
// notice from an app we have no name for is marked too. A pinned hero the page scrolls over, a page built inside one
// pinned box, a pinned bar that only mentions cookies for sale, and a see-through layer taps pass through are not.
// Usage: node test-promos-blocking.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos, OVERLAY_HIDE_CSS } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const marked = async (body) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style><header style="height:60px">Shop <button>Menu</button></header><main><h1>New season</h1>${'<p>Four products and a story.</p>'.repeat(40)}</main>${body}`);
  await p.evaluate(markPromos);
  const ids = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id));
  await p.close(); return ids;
};
assert.deepEqual(await marked(`<div id="app" style="position:fixed;inset:0;z-index:2147483647"><div style="position:absolute;inset:0;background:rgba(0,0,0,.6)"></div><div style="position:absolute;inset:10% 5%;background:#fff"><h2>Try your luck</h2><button>Scratch</button><button aria-label="Close">×</button></div></div>`), ['app'], 'a layer that takes every tap');
assert.deepEqual(await marked(`<div id="frame" style="position:fixed;inset:0;z-index:9999"><iframe style="width:100%;height:100%;border:0" srcdoc="<button>Join</button>"></iframe></div>`), ['frame'], 'one whose insides are a frame');
assert.deepEqual(await marked(`<div id="hero" style="position:fixed;inset:0;z-index:0;background:#234"><a href="/shop">Shop now</a></div>`), [], 'a pinned hero under the page');
assert.deepEqual(await marked(`<div id="ghost" style="position:fixed;inset:0;z-index:9999;pointer-events:none"><button style="pointer-events:auto;position:absolute;right:10px;bottom:10px">Chat</button></div>`), [], 'a see-through layer taps pass through');
assert.deepEqual(await marked(`<div id="cookies" style="position:fixed;left:0;right:0;bottom:0;height:240px;background:#f6efeb">We use cookies, pixels and other technologies to personalize your experience. <button>Accept</button><button>Decline</button></div>`), ['cookies'], 'a cookie notice');
// The same notice in another language (tailg.at's own German box, 2026-12-11: kept in the copy on both layouts).
assert.deepEqual(await marked(`<div id="cookies" style="position:fixed;left:0;bottom:0;width:320px;height:240px;background:#fff">Diese Webseite verwendet Cookies. <button>Alle akzeptieren</button><button>Alle ablehnen</button></div>`), ['cookies'], 'a cookie notice in German');
assert.deepEqual(await marked(`<div id="bakery" style="position:fixed;left:0;right:0;bottom:0;height:80px;background:#fff">Fresh cookies every morning <a href="/order">Order</a></div>`), [], 'a bar that only mentions cookies');
// A dialog laid out with a header and a footer of its own (Trustoo's sign-up pop-up on Eastern Coffee Roasters); a
// pinned layer holding a header that is not inside a dialog is part of the page and stays.
assert.deepEqual(await marked(`<div><div id="rrm" style="position:fixed;inset:0;z-index:2147483647"><div style="position:fixed;inset:0;background:rgba(0,0,0,.5)"></div><div role="dialog" aria-modal="true" style="position:relative;margin:20% 5%;background:#fff"><header><h2>Get 10% off</h2></header><input type="email"><footer><button>Sign up</button></footer></div></div></div>`), ['rrm'], 'a dialog with its own header and footer');
assert.deepEqual(await marked(`<div id="shell" style="position:fixed;inset:0;z-index:999;background:#fff"><header><a href="/">Shop</a></header><button>Open</button></div>`), [], 'a pinned layer holding a header of the page');
// Built inside a sealed component: the component itself is an empty box 0 pixels tall, its pinned layer is out of reach.
assert.deepEqual(await marked(`<div id="sealed"></div><script>document.getElementById('sealed').attachShadow({ mode: 'closed' }).innerHTML = '<div style="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.5)"><form style="position:absolute;inset:15% 8%;background:#fff"><input><button>Join</button></form></div>';</script>`), ['sealed'], 'a pop-up inside a sealed component');
assert.deepEqual(await marked(`<div id="chat"></div><script>document.getElementById('chat').attachShadow({ mode: 'closed' }).innerHTML = '<button style="position:fixed;right:10px;bottom:10px;width:60px;height:60px">Chat</button>';</script>`), [], 'a sealed chat button in a corner');
// A component that lets taps through itself and takes them in a window-sized layer inside (Consentmo's cookie sheet
// over Chrome Industries' phone page: pointer-events none on the element, auto within).
assert.deepEqual(await marked(`<csm-sheet id="sheet" style="position:fixed;z-index:2147483647;pointer-events:none"></csm-sheet><script>document.getElementById('sheet').attachShadow({ mode: 'open' }).innerHTML = '<div style="position:fixed;inset:0;background:rgba(0,0,0,.12);pointer-events:auto"><div style="position:fixed;inset:30% 5%;background:#fff">We use cookies <button>Accept</button></div></div>';</script>`), ['sheet'], 'a sheet that takes its taps inside an open component');
// A cookie box in a corner whose element is empty to the page, its words and buttons inside an open component (a
// consent app's box on a Next.js site, 2026-12-13: it stayed in the live reference pictures). A help box built the
// same way says nothing about cookies and stays.
assert.deepEqual(await marked(`<aside id="consent" style="position:fixed;left:16px;bottom:16px;width:300px;height:340px;z-index:9999"></aside><script>document.getElementById('consent').attachShadow({ mode: 'open' }).innerHTML = '<style>.x{color:red}</style><h2>Cookie Settings</h2><p>By clicking Accept All you consent to the use of cookies.</p><button>Accept All</button><button>Reject</button>';</script>`), ['consent'], 'a cookie box that keeps its words inside an open component');
assert.deepEqual(await marked(`<aside id="help" style="position:fixed;left:16px;bottom:16px;width:300px;height:200px;z-index:9999"></aside><script>document.getElementById('help').attachShadow({ mode: 'open' }).innerHTML = '<style>.cookie{}</style><h2>Need a hand?</h2><button>Accept chat</button>';</script>`), [], 'a help box built the same way');
// A cookie box placed inside a window-sized holder that lets taps through (gap row 190): the holder is marked, since
// the box is all it shows. A see-through holder that shows the page's own pinned button is not.
assert.deepEqual(await marked(`<div id="holder" style="position:fixed;inset:16px;z-index:60;pointer-events:none;display:flex;align-items:flex-end"><div style="pointer-events:auto;width:100%;height:170px;background:#000;color:#fff"><h2>Cookie preferences</h2><p>Essential cookies keep the site working.</p><button>Accept all</button><button>Reject non-essential</button></div></div>`), ['holder'], 'a cookie box in a see-through holder');
// A pinned sign-up box, a third of the phone screen: asks for an email address and can be closed. A sign-up form pinned
// with no way to close it, and one in the page, are the page's own.
assert.deepEqual(await marked(`<main><p>Shop</p><form id="inpage"><input type="email"><button>Join</button></form></main><div id="signup" style="position:fixed;left:0;right:0;bottom:0;height:280px;background:#fff"><a href="#" aria-label="close popup">x</a><h2>Get on our email list</h2><p>Be the first to hear about new arrivals.</p><form><input type="email" name="contact[email]"><button>Subscribe</button></form></div><div id="bar" style="position:fixed;left:0;top:0;width:300px;height:120px;background:#eee"><form><input type="email"><button>Join</button></form></div>`), ['signup'], 'a pinned sign-up box with a close button');
// A designer's own pop-up inside the page's <main>, with a cookie notice across the bottom taking three of the nine
// spots: marked when it can be closed. A pinned layer inside <main> with no way to close it is the page's own.
{
  const POP = (close) => `<div id="pop" style="position:fixed;inset:0;z-index:1000;display:flex"><div style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div><div style="position:relative;margin:auto;background:#fff;padding:40px">${close}<h2>Newsletter</h2><input type="email"><input type="submit" value="Join"></div></div>`;
  const COOKIE = `<div id="cookies" style="position:fixed;left:0;right:0;bottom:0;height:300px;z-index:99999;background:#fff">We use cookies. <button>Accept</button><button>Reject</button></div>`;
  const inMain = async (pop) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await p.setContent(`<!doctype html><style>body{margin:0}</style><main><div><button>Menu</button></div><h1>Foundation</h1>${'<p>Art for everyone.</p>'.repeat(40)}${pop}</main>${COOKIE}`);
    await p.evaluate(markPromos);
    const ids = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id).sort());
    await p.close(); return ids;
  };
  assert.deepEqual(await inMain(POP('<img class="close-pop-up-image" alt="close" width="20" height="20">')), ['cookies', 'pop'], 'a pop-up inside <main> that can be closed, under a cookie notice');
  assert.deepEqual(await inMain(POP('')), ['cookies'], 'a pinned layer inside <main> with no way to close it stays');
  // The same pop-up on a Squarespace page is left to the rules that know Squarespace's pop-ups by name.
  const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style><div id="siteWrapper"><main>${'<p>Story</p>'.repeat(40)}${POP('<img class="close-pop-up-image" alt="close">').replace('rgba(0,0,0,.4)', 'transparent')}</main></div>`);
  await p.evaluate(markPromos);
  assert.equal(await p.evaluate(() => document.querySelectorAll('[data-preserve-promo]').length), 0, 'not on Squarespace');
  await p.close();
}
// A marked pop-up whose own style attribute outranks every stylesheet is hidden through that attribute.
{
  const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style><main><button id="menu" style="margin:380px 150px">Menu</button></main><div id="form" style="all: initial !important;"></div><script>document.getElementById('form').attachShadow({ mode: 'closed' }).innerHTML = '<div style="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.5)"><form style="position:absolute;inset:15% 8%;background:#fff"><input><button>Join</button></form></div>';</script>`);
  const top = () => p.evaluate(() => document.elementFromPoint(195, 400).id);
  assert.equal(await top(), 'form', 'the pop-up takes the tap');
  await p.addStyleTag({ content: OVERLAY_HIDE_CSS });
  assert.equal(await p.evaluate(markPromos), 1);
  assert.equal(await top(), 'menu', 'hidden once marked: the page takes the tap again');
  await p.close();
}
// A page built inside one pinned box that scrolls: the layer holds the page's own landmarks.
{
  const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style><div id="shell" style="position:fixed;inset:0;z-index:500;overflow:auto"><header>Shop <button>Menu</button></header><main>${'<p>Story</p>'.repeat(60)}</main></div>`);
  await p.evaluate(markPromos);
  assert.equal(await p.evaluate(() => document.querySelectorAll('[data-preserve-promo]').length), 0, 'a page inside a pinned box');
  await p.close();
}
await browser.close();
console.log('promos-blocking: ok');
