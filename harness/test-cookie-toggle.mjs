// The small pinned control a consent app leaves in a corner after its notice is gone (two round icon buttons whose
// spoken labels are "Open cookie preferences" and "Open cookie overview"; consent.studio on Eddie Rocket's, gap row
// 179) is marked so the copy leaves it out. A pinned chat or back-to-top button, a pinned control that mixes a cookie
// button with another one, and the same buttons sitting in the page's own footer are left alone.
// Usage: node test-cookie-toggle.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const ids = async (html, width = 1280) => {
  const p = await browser.newPage({ viewport: { width, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0}.pin{position:fixed;left:16px;bottom:16px;display:flex;gap:8px}.pin button,.pin a{width:44px;height:44px;border-radius:50%;display:block}</style><main>${'<p>Story</p>'.repeat(40)}</main>${html}`);
  await p.evaluate(markPromos);
  const out = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id));
  await p.close();
  return out;
};
const icon = '<svg viewBox="0 0 10 10" width="20" height="20"><circle cx="5" cy="5" r="4"/></svg>';
for (const w of [1280, 390]) {
  assert.deepEqual(await ids(`<div id="t" class="pin"><button aria-label="Open cookie preferences">${icon}</button><button aria-label="Open cookie overview">${icon}</button></div>`, w), ['t'], `the cookie control is marked at ${w}`);
}
// As the consent app builds it: a window-sized holder that lets taps through, with its closed windows inside.
assert.deepEqual(await ids(`<div id="h" style="position:fixed;inset:0;pointer-events:none;display:flex"><div style="display:none">We use cookies. <a href="https://vendor.example/">Vendor</a><button>Accept all</button><input></div><div id="t" class="pin" style="pointer-events:all"><button aria-label="Open cookie preferences">${icon}</button></div></div>`), ['h'], 'the holder with closed windows');
// The same holder while its notice is still open: a light dim over the whole window around a named cookie box.
assert.deepEqual(await ids(`<div id="h" style="position:fixed;inset:0;background:rgba(0,0,0,.25);display:flex"><div class="consent-banner cookie-banner" style="margin:auto;width:600px;background:#fff"><p>We use cookies to make the site work.</p><button>Accept all</button></div><div id="t" class="pin" style="display:none"><button aria-label="Open cookie preferences">${icon}</button></div></div>`), ['h'], 'the holder around an open notice');
assert.deepEqual(await ids(`<div id="h" style="position:fixed;inset:0;background:rgba(0,0,0,.25);display:flex"><div class="gallery-box" style="margin:auto;width:600px;background:#fff"><p>Photos from the day. No cookies were harmed.</p><button>Next</button></div></div>`), [], 'a window-sized layer around the site\'s own box stays');
assert.deepEqual(await ids(`<div id="t" class="pin"><a href="#" title="Manage consent">${icon}</a></div>`), ['t'], 'a single consent link named by its title');
assert.deepEqual(await ids(`<div id="t" class="pin"><button aria-label="Open chat">${icon}</button></div>`), [], 'a chat button stays');
assert.deepEqual(await ids(`<div id="t" class="pin"><button aria-label="Back to top">${icon}</button></div>`), [], 'a back-to-top button stays');
assert.deepEqual(await ids(`<div id="t" class="pin"><button aria-label="Open cookie preferences">${icon}</button><button aria-label="Open chat">${icon}</button></div>`), [], 'a mixed control stays');
assert.deepEqual(await ids(`<div id="t" class="pin"><button>${icon}</button></div>`), [], 'an unnamed button stays');
assert.deepEqual(await ids(`<footer id="t" style="display:flex"><button aria-label="Open cookie preferences">${icon}</button></footer>`), [], 'the same button in the page footer stays');
await browser.close();
console.log('cookie-toggle: ok');
