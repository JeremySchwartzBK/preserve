// A link to a saved page showing only some of its items (a portfolio by category) opens the saved page with the same
// items showing (page-views.mjs). Three arrows to three categories all opened the same full page (2026-12-23).
// Made-up site: a home page with links to /work?category=a, =b, =all-new and =same; the server leaves items out.
// Usage: node test-page-views.mjs   (needs Playwright's Chromium)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { pageViews, viewQuery } from './page-views.mjs';
import { linkPages } from './link-pages.mjs';

assert.equal(viewQuery('https://s.com/work?utm_source=x&category=A%20b'), '?category=A+b', 'tracking words are not a view');
assert.equal(viewQuery('https://s.com/work?fbclid=1'), '');

const item = (n, cat) => `<article id="i${n}" style="height:100px"><span><a href="/work/category/${cat}">${cat}</a></span><h2><a href="/work/item-${n}">Item ${n}</a></h2><p>Words <a href="/work/item-${n}">more</a></p></article>`;
const ITEMS = [[1, 'a'], [2, 'a'], [3, 'b'], [4, 'b'], [5, 'c']];
const nav = '<nav><a href="/">Home</a><a href="/work">Work</a><a href="/about">About</a><a href="mailto:x@y.z">Mail</a></nav>';
const work = (keep) => `<!doctype html><html><head><title>Work</title></head><body style="margin:0">${nav}<main><div id="list">${ITEMS.filter(([, c]) => !keep || keep.includes(c)).map(([n, c]) => item(n, c)).join('')}</div><p id="foot"><a href="/work?category=a">Only a</a> <a href="/work">All</a></p></main></body></html>`;
const home = `<!doctype html><html><head></head><body>${nav}<a id="a" href="/work?category=a&utm_source=mail">A</a><a id="b" href="https://www.site.com/work/?category=b">B</a>
<a id="other" href="/work?category=all-new">Other</a><a id="same" href="/work?category=same">Same</a><a id="down" href="/work?category=down">Down</a><a id="plain" href="/work">Work</a><a id="jump" href="/work?category=a#top">Jump</a></body></html>`;
const live = (url) => {
  const c = new URL(url).searchParams.get('category');
  if (c === 'a' || c === 'b') return work([c]);
  if (c === 'same') return work(null);
  if (c === 'down') throw new Error('fetch failed');
  return `<html><body>${nav}${[...Array(9)].map((_, i) => `<a href="/shop/p${i}">P</a>`).join('')}</body></html>`; // another page altogether
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'page-views-'));
const pages = [['', 'https://site.com/', home], ['work', 'https://site.com/work', work(null)]].map(([p, u, html]) => {
  const dir = path.join(tmp, p || 'home'); fs.mkdirSync(dir, { recursive: true });
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), html);
  return { path: p, source_url: u, dir };
});
const asked = [];
const v = await pageViews(pages, { fetchHtml: async (u) => { asked.push(u); return live(u); } });
assert.equal(v.made, 2, `two views are made, of five addresses tried: ${JSON.stringify([...v.views])}`);
assert.equal(v.tried, 5); assert.equal(new Set(asked).size, asked.length, 'each address is fetched once');
assert.ok(asked.every((u) => !/utm_/.test(u)), 'without the tracking words');
const r = linkPages(pages, v.views);
const homeOut = fs.readFileSync(path.join(pages[0].dir, 'desktop.html'), 'utf8'), workOut = fs.readFileSync(path.join(pages[1].dir, 'mobile.html'), 'utf8');
assert.match(homeOut, /id="a" href="work\/#pv-view=1" data-pv-internal/);
assert.match(homeOut, /id="b" href="work\/#pv-view=2" data-pv-internal/);
for (const id of ['other', 'same', 'down', 'plain']) assert.match(homeOut, new RegExp(`id="${id}" href="work/" data-pv-internal`), `${id} opens the whole page as before`);
assert.match(homeOut, /id="jump" href="work\/#top" data-pv-internal/, 'a link with its own place on the page keeps it');
assert.ok(!/preserve-views/.test(homeOut), 'a page with no views gets no script');
assert.match(workOut, /href="#pv-view=1" data-pv-internal[^>]*>Only a/, 'a link on the page itself changes the view in place');
assert.ok(r.marked > 0);

// In a browser: each view shows what the live address shows, the plain page shows everything.
fs.mkdirSync(path.join(tmp, 'site/work'), { recursive: true }); fs.copyFileSync(path.join(pages[1].dir, 'desktop.html'), path.join(tmp, 'site/work/index.html'));
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage();
const shown = () => page.evaluate(() => [...document.querySelectorAll('article')].filter((e) => e.offsetHeight > 0).map((e) => e.id).join(','));
const file = 'file://' + path.join(tmp, 'site/work/index.html');
await page.goto(file); assert.equal(await shown(), 'i1,i2,i3,i4,i5', 'the plain page shows every item');
await page.goto(file + '#pv-view=1'); assert.equal(await shown(), 'i1,i2', 'view a shows the items the live address shows');
await page.evaluate(() => { location.hash = '#pv-view=2'; }); await page.waitForTimeout(100); assert.equal(await shown(), 'i3,i4', 'and changes with the address');
assert.ok(await page.evaluate(() => document.querySelector('nav').offsetHeight > 0 && document.getElementById('foot').offsetHeight > 0), 'the rest of the page stays');
await page.evaluate(() => { location.hash = ''; }); await page.waitForTimeout(100); assert.equal(await shown(), 'i1,i2,i3,i4,i5');
await browser.close();

// Run again over pages already done (pages added to a Preserve later): the views stay as they are.
{ const before = fs.readFileSync(path.join(pages[1].dir, 'mobile.html'), 'utf8');
  const again = await pageViews(pages, { fetchHtml: async (u) => live(u) });
  assert.equal(again.made, 0, 'links already opening a view are left alone');
  assert.equal(fs.readFileSync(path.join(pages[1].dir, 'mobile.html'), 'utf8'), before, 'the page is unchanged'); }

// Switched off, and with one page, nothing is made.
process.env.PRESERVE_OFF = 'pageViews'; assert.equal((await pageViews(pages, { fetchHtml: async (u) => live(u) })).made, 0); delete process.env.PRESERVE_OFF;
assert.equal((await pageViews([pages[1]], { fetchHtml: async (u) => live(u) })).tried, 0);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('page views: ok');
