// A "load more" link that adds items to a list in place works in the copy. On the live page the link is a "next page"
// link ("?page=2") that the site's code answers by putting the next items under the ones shown, until none are left
// and the link goes. The capture presses it through, marks each batch and puts the items out of view again, so the
// page is saved as a visitor first finds it; the copy's stand-in shows a batch a press and ends as the live page did
// (Salesboat's "Weitere Projekte laden", Webflow working set, 2026-12-23: the button did nothing in the copy).
// A link of the same shape that the page's code does not answer would leave the page: the press is stopped, the page
// stays, and nothing is marked.
// Usage: node test-load-more.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';
import { loadMore, MORE_SCRIPT } from './load-more.mjs';
const { REPLICA_SCRIPT } = await import(process.env.PV_TEST_BUILD || './build.mjs');

const SITE = `<script id="site">
var page = 1, a = document.querySelector('#more'), list = document.querySelector('#list');
a.addEventListener('click', function (e) { e.preventDefault(); setTimeout(function () { page++;
  for (var j = 0; j < 2; j++) { var d = document.createElement('div'); d.className = 'item'; d.textContent = 'Project ' + (page * 2 - 1 + j); d.style.color = 'navy'; list.appendChild(d); }
  var s = document.createElement('script'); s.textContent = '/* add-on noise */'; document.body.appendChild(s);
  if (page >= 4) a.style.display = 'none'; }, 200); });
</script>`;
const html = (site) => `<!doctype html><body style="margin:0"><style>.item{height:120px;margin:10px;background:#ddd}</style>
<a id="sort" href="?sort=name" style="display:block;height:30px">Sort by name</a>
<div id="list"><div class="item">Project 1</div><div class="item">Project 2</div></div>
<a id="more" href="?page=2" class="btn" style="display:block;height:40px;background:gold">Load more projects</a>
<p style="height:900px">Below the list</p>${site}</body>`;

let copy = '';
const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(/^\/copy/.test(q.url) ? copy : html(SITE)); }).listen(0);
await new Promise((r) => srv.once('listening', r));
const url = `http://127.0.0.1:${srv.address().port}/`;
const b = await launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
await page.goto(url); await page.waitForTimeout(300);
const H0 = await page.evaluate(() => document.documentElement.scrollHeight);
const out = await loadMore(page);
assert.equal(page.url(), url, 'the page stayed where it was');
assert.deepEqual(out, [{ id: 0, batches: [2, 2, 2], gone: true }], 'three batches of two, then the link goes: ' + JSON.stringify(out));
const st = (p) => p.evaluate(() => ({ H: document.documentElement.scrollHeight, shown: [...document.querySelectorAll('.item')].filter((e) => getComputedStyle(e).display !== 'none').length, all: document.querySelectorAll('.item').length,
  more: getComputedStyle(document.querySelector('#more')).display, sort: document.querySelector('#sort').hasAttribute('data-pv-more-btn') }));
assert.deepEqual(await st(page), { H: H0, shown: 2, all: 8, more: 'block', sort: false }, 'saved as a visitor first finds it, the other link untouched');

// The copy: the page as recorded, without the site's code, with the stand-in, and with the copy's guard on links that
// lead out of it (which must let this link's press through to the stand-in). A leftover of the add-on is there too,
// taking the press at the document and stopping it, as on Salesboat.
copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, `<script>document.addEventListener('click', function (e) { if (e.target.closest('#more')) { e.preventDefault(); e.stopPropagation(); } }, true);</script>`).replace('</body>', REPLICA_SCRIPT + MORE_SCRIPT + '</body>');
const c = await b.newPage({ viewport: { width: 1000, height: 700 } });
await c.goto(url + 'copy/'); await c.waitForTimeout(200);
assert.deepEqual(await st(c), { H: H0, shown: 2, all: 8, more: 'block', sort: false });
await c.click('#more'); await c.waitForTimeout(100);
assert.equal((await st(c)).shown, 4, 'one press, two more');
assert.equal(await c.evaluate(() => document.querySelectorAll('.item')[2].style.color), 'navy', 'an item comes back with the style it had');
await c.click('#more'); await c.waitForTimeout(100);
assert.deepEqual([(await st(c)).shown, (await st(c)).more], [6, 'block']);
await c.click('#more'); await c.waitForTimeout(100);
assert.deepEqual([(await st(c)).shown, (await st(c)).more], [8, 'none'], 'after the last batch the link goes, as live');

// A page whose code does not answer such a link: the press would leave; the page stays and nothing is marked.
const p2 = await b.newPage({ viewport: { width: 1000, height: 700 } });
let asked = 0; srv.on('request', (q) => { if (/\?/.test(q.url)) asked++; });
await p2.goto(url); await p2.evaluate(() => { const a = document.querySelector('#more'), n = a.cloneNode(true); a.replaceWith(n); }); await p2.waitForTimeout(100);
const o2 = await loadMore(p2);
assert.deepEqual(o2, [], 'nothing recorded: ' + JSON.stringify(o2));
assert.equal(p2.url(), url, 'and the page did not leave');
assert.equal(await p2.evaluate(() => document.querySelectorAll('[data-pv-more],[data-pv-more-btn]').length), 0);
assert.equal(asked, 0, 'no next page was asked for');
// A link that sorts or filters is never pressed.
const p3 = await b.newPage({ viewport: { width: 1000, height: 700 } });
await p3.goto(url); await p3.evaluate(() => { window.__pressed = 0; document.querySelector('#sort').addEventListener('click', (e) => { e.preventDefault(); window.__pressed++; }); document.querySelector('#more').remove(); });
assert.deepEqual(await loadMore(p3), []); assert.equal(await p3.evaluate(() => window.__pressed), 0, 'the sorting link was left alone');
await b.close(); srv.close();
console.log('ok: a load-more link adds its batches in the copy');
process.exit(0);
