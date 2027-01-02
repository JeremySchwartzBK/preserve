// A sheet that asks the visitor to write something and can be closed is a pop-up even where it covers only part of
// the window: B1 Bank's chat message form (Glia) opened by itself during the capture and covered the phone copy from
// under the top bar to the bottom, six of the nine spots the rule looks at, one short of the seven it needed. Its
// layer was set by its holder (the pinned box itself said "auto"), and its phone field carried a list of every
// country (custom-built sites, round 4, 2026-12-23). A sheet with no form, one with no way to close it, a site's own
// search panel, the switch off and a Squarespace page are left alone. Usage: node test-promos-form-sheet.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = async (html, { off = false, sqs = false } = {}) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style>${sqs ? '<div class="sqs-layout"></div>' : ''}<header style="height:200px">Bank</header><main>${'<p>Story</p>'.repeat(150)}</main>${html}`);
  if (off) await p.evaluate(() => { window.__pvNoFormSheets = 1; });
  await p.evaluate(markPromos);
  const ids = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id));
  await p.close();
  return ids;
};
const countries = '<ul role="listbox">' + '<li role="option">Country</li>'.repeat(150) + '</ul>';
const sheet = (id, inner) => `<div style="position:absolute;z-index:2147483647"><div id="${id}" style="position:fixed;left:10px;right:10px;top:250px;bottom:10px;background:#fff">${inner}</div></div>`;
const form = `<h2>We are currently unavailable</h2><input placeholder="Name"><input type="email" placeholder="Email">${countries}<textarea></textarea><button>Send message</button>`;
const close = '<button aria-label="Close the dialog">×</button>';

assert.deepEqual(await page(sheet('chat', form + close)), ['chat'], 'a closable message form over the lower part of the window');
assert.deepEqual(await page(sheet('chat', form + close), { off: true }), [], 'with the switch off it stays');
assert.deepEqual(await page(sheet('info', '<h2>Our hours</h2><p>8:30 to 5</p>' + close)), [], 'a sheet with no form');
assert.deepEqual(await page(sheet('chat', form)), [], 'a form with no way to close it');
assert.deepEqual(await page(sheet('find', '<input type="search" placeholder="Search">' + close)), [], 'a search panel');
assert.deepEqual(await page(sheet('chat', form + close), { sqs: true }), [], 'a Squarespace page is left as it was');
// A theme's own sign-up window at a low layer (Cober Collective's, 30; 2026-12-30): taken for one when it covers the
// window, asks for an address and can be closed; a cart, an account window and a Squarespace page are left alone.
const low = (cls, inner) => `<div id="low" class="${cls}" style="position:fixed;inset:0;z-index:30;background:#fff">${inner}</div>`;
assert.deepEqual(await page(low('drawer subscription-popup', '<input type="email">' + close)), ['low'], 'a sign-up window at layer 30');
assert.deepEqual(await page(low('drawer cart-drawer', '<input type="email">' + close)), [], 'a cart');
assert.deepEqual(await page(low('drawer', '<input type="email"><input type="password">' + close)), [], 'a sign-in window');
assert.deepEqual(await page(low('drawer subscription-popup', '<input type="email">')), [], 'one that cannot be closed');
assert.deepEqual(await page(low('drawer subscription-popup', '<input type="email">' + close), { sqs: true }), [], 'Squarespace as before');
// "You seem to be in another country, go to our other site?" (Premiata, 2026-12-28): the addresses decide, not the words.
{
  const at = async (bar, { off = false, sqs = false } = {}) => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>body{margin:0}</style>${sqs ? '<div class="sqs-layout"></div>' : ''}<div id="ask" style="position:fixed;top:0;left:0;right:0;height:60px;background:#eee">${bar}</div><main>${'<p>Story</p>'.repeat(90)}</main>` }));
    await p.goto('https://www.brandname.eu/');
    if (off) await p.evaluate(() => { window.__pvNoSisterStore = 1; });
    if (sqs) await p.evaluate(() => { window.Static = { SQUARESPACE_CONTEXT: {} }; });
    await p.evaluate(markPromos); const n = await p.evaluate(() => document.querySelectorAll('#ask[data-preserve-promo]').length); await p.close(); return n;
  };
  const no = '<button>No, grazie</button>';
  assert.equal(await at(`<span>Vuoi passare a brandname.us?</span><a href="https://brandname.us/">Sì</a>${no}`), 1, 'the bar that offers the sister store is dropped');
  assert.equal(await at(`<span>Vuoi passare?</span><a href="https://brandname.us/">Sì</a>${no}`, { off: true }), 0, 'with the switch off it stays');
  assert.equal(await at(`<span>Vuoi passare?</span><a href="https://brandname.us/">Sì</a>${no}`, { sqs: true }), 0, 'a Squarespace page is as before');
  assert.equal(await at('<span>Our American shop</span><a href="https://brandname.us/">US</a>'), 0, 'a link with nothing to answer stays');
  assert.equal(await at(`<span>Read us</span><a href="https://elsewhere.us/">Blog</a>${no}`), 0, 'a link to another name stays');
  assert.equal(await at(`<a href="/">Brandname</a><a href="https://brandname.us/">US</a>${no}`), 0, 'a header with the logo linked home stays');
}
// An advert pinned at the bottom that can be closed and leads only to other sites (2026-12-29): its links decide.
{
  const at = async (inner, { off = false, sqs = false, style = 'bottom:20px;right:20px;width:344px;height:82px;z-index:999998' } = {}) => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>body{margin:0}</style>${sqs ? '<div class="sqs-layout"></div>' : ''}<main>${'<p>Story</p>'.repeat(150)}</main><div id="ad" style="position:fixed;background:#eee;${style}">${inner}</div>` }));
    await p.goto('https://www.brandname.com/');
    if (off) await p.evaluate(() => { window.__pvNoAdCard = 1; });
    await p.evaluate(markPromos); const n = await p.evaluate(() => document.querySelectorAll('#ad[data-preserve-promo]').length); await p.close(); return n;
  };
  const x = '<button aria-label="Close">×</button>', ad = `<a href="https://elsewhere.com/x">New watches are here</a>${x}`;
  assert.equal(await at(ad), 1, 'the advert is dropped');
  assert.equal(await at(ad, { sqs: true }), 1, 'on a Squarespace page too');
  assert.equal(await at(ad, { off: true }), 0, 'with the switch off it stays');
  assert.equal(await at(`${ad}<a href="/shop">Shop</a>`), 0, 'a box that also links into the site stays');
  assert.equal(await at('<a href="https://elsewhere.com/x">Book a table</a>'), 0, 'a pinned link that cannot be closed stays');
  assert.equal(await at(`<p>Now playing</p>${x}`), 0, 'a box with no link out stays');
  assert.equal(await at(ad, { style: 'top:90px;right:20px;width:344px;height:82px;z-index:999998' }), 0, 'a box in the upper part of the window stays');
  const bar = { style: 'top:0;left:0;right:0;height:60px;z-index:999998' };
  assert.equal(await at(ad, bar), await at(ad, { ...bar, off: true }), 'a bar at the top is judged as before');
}
await browser.close();
console.log('form sheets: ok');
