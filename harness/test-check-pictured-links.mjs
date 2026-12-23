// A menu saved as a picture (a web component photographed in capture, the picture put in its place) opens nothing and
// reacts to nothing, and the check passed a copy whose menu was one (Cranks and Coffee, Shopify working set,
// 2026-12-22). The export notes how many of the site's pages the replaced part linked to, and the check reports a
// picture on show that carries three or more. Usage: node test-check-pictured-links.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { picturedLinks } from './check.mjs';
import { pageLinksIn } from './shown-picture.mjs';
const $ = cheerio.load('<overflow-list id="menu"><a href="/collections/all">Shop</a><a href="/pages/about">About</a><a href="/blogs/news">News</a><a href="/collections/all">Shop again</a><a href="//cdn.example/x">cdn</a><a href="https://other.example/">out</a><a href="#top">top</a></overflow-list><shop-follow id="one"><a href="/follow">Follow</a></shop-follow>');
assert.equal(pageLinksIn($, $('#menu')[0]), 3, 'pages of the site, each once');
assert.equal(pageLinksIn($, $('#one')[0]), 1);
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  await p.setContent(`<!doctype html><body><img src="${px}" data-pv-still-links="7" class="preserve-embed-still" style="display:block;width:600px;height:40px"><img src="${px}" class="preserve-embed-still" style="display:block;width:44px;height:44px"><img src="${px}" data-pv-still-links="5" style="display:none;width:600px;height:40px"></body>`);
  assert.deepEqual(await p.evaluate(picturedLinks), [7], 'the menu picture on show, not a plain widget picture nor a hidden one');
  console.log('check pictured links: ok');
} finally { await b.close(); }
