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
await browser.close();
console.log('form sheets: ok');
