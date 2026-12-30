// scrub.py leaves no Squarespace address in a copy: a link to one goes nowhere. A link to a place on the same page
// is no address, whatever its name holds. A site about Squarespace had tabs whose links were "#...-squarespace"
// and "#...-shopify"; the first went dead, the site's own tab code no longer found it, and the second tab's list
// showed under the first tab while pressing the second did nothing (spot check 4, 2026-12-18). Made-up page.
// Usage: node test-scrub-same-page-link.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'pvscrub-'));
fs.mkdirSync(path.join(site, 'a'));
// A saved widget (frames.mjs) is a whole document in one attribute: an address in it goes, the widget stays (a ticket
// seller's cards named the owner's old address and both widgets were empty in the copy, 2026-12-29).
const esc = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const inner = `<div data-config="${esc('{"more":"https://acme.squarespace.com/trips/moab?a=1","n":3}')}"><img src="https://images.squarespace-cdn.com/x.jpg"><h3>Moab trip</h3></div><script>var V={"u":"https:\\/\\/acme.squarespace.com\\/trips","k":1}</script>`;
const widget = `<iframe id="w" data-src="https://acme.squarespace.com/w" srcdoc="${esc(inner)}" sandbox="allow-scripts"></iframe>`;
const page = `<!doctype html><html><head></head><body><a id="tab" href="#tab-trigger-squarespace">Squarespace</a><a id="tab2" href="#tab-trigger-shopify">Shopify</a>
<a id="out" href="https://www.squarespace.com/templates">Made with</a><a id="cdn" href="https://static1.squarespace.com/static/x.pdf">File</a>${widget}</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(site, `${l}.html`), page);
execFileSync('python3', ['scrub.py', site, 'https://acme-studio.com/'], { stdio: 'pipe' });
const h = fs.readFileSync(path.join(site, 'desktop.html'), 'utf8');
const href = (id) => (new RegExp(`id="${id}" href="([^"]*)"`).exec(h) || [])[1];
assert.equal(href('tab'), '#tab-trigger-squarespace', 'a link to a place on the same page is kept as it is');
assert.equal(href('tab2'), '#tab-trigger-shopify');
assert.equal(href('out'), '#', 'a link to Squarespace itself still goes nowhere');
assert.equal(href('cdn'), '#', 'and so does a link to a file it hosts');
const doc = (/ srcdoc="([^"]*)"/.exec(h) || [])[1] || '', un = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
assert.ok(un(doc).includes('<h3>Moab trip</h3>'), 'the saved widget is still there');
assert.ok(!/squarespace/i.test(doc) && !h.includes('data-src'), 'with no Squarespace address in it');
assert.equal(un((/data-config="([^"]*)"/.exec(un(doc)) || [])[1] || ''), '{"more":"#","n":3}', 'and its settings still read');
assert.ok(un(doc).includes('var V={"u":"#","k":1}'), 'its script too');
console.log('scrub same-page link: ok');
