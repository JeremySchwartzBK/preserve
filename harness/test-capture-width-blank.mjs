// A picture whose address has a blank for the width (lazysizes: "..._{width}x.jpg", widths on offer in data-widths)
// and that the site's loader hadn't reached by the time of the snapshot is asked for at a real width, and marked
// loaded the way the loader marks it. Little Howdy's product pictures further along a phone row were asked for by the
// blank address and the copy showed empty boxes (Shopify round 1). Usage: node test-capture-width-blank.mjs
import assert from 'node:assert/strict';
import { loadPlaceholders } from './capture.mjs';
import { launch } from './lib.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PAGE = `<!doctype html><body style="margin:0"><style>.lazyload{opacity:0}.lazyloaded{opacity:1}</style>
<div style="width:300px"><img id="a" class="lazyload fade-in" data-src="/cdn/a_{width}x.jpg?v=1" data-widths="[180, 360, 540, 720, 1080]" style="width:100%;height:100px"></div>
<div style="display:none"><img id="b" class="lazyload" data-src="/cdn/b_{width}x.jpg" data-widths="[180, 360, 540, 720, 1080, 2048]"></div>
<img id="c" class="lazyload" data-src="/cdn/c_%7Bwidth%7Dx.jpg" style="width:200px;height:100px">
<img id="d" class="lazyload" data-src="/cdn/plain.jpg" style="width:200px;height:100px">
<img id="e" class="lazyloaded" src="/cdn/e_360x.jpg" data-src="/cdn/e_{width}x.jpg" style="width:200px;height:100px">
<img id="f" class="Image--lazyLoad" data-src="/cdn/f_{width}x.jpg" data-widths="[200,400,600]" style="width:150px;height:100px"><img id="g" class="Image--lazyLoaded" src="/cdn/g_200x.jpg" style="width:150px;height:100px"></body>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
  const asked = [];
  await page.route('https://site.test/**', (r) => { const u = new URL(r.request().url()); if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: PAGE }); asked.push(u.pathname);
    return /\{|%7B/i.test(u.pathname) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'image/png', body: PNG }); });
  await page.goto('https://site.test/'); asked.length = 0;
  const res = await loadPlaceholders(page);
  assert.deepEqual(res, { tried: 5, loaded: 5 }, JSON.stringify(res));
  assert.deepEqual(asked.sort(), ['/cdn/a_720x.jpg', '/cdn/b_1080x.jpg', '/cdn/c_400x.jpg', '/cdn/f_400x.jpg', '/cdn/plain.jpg'], 'each at a real width: twice its box on this screen, 1080 when it has no box');
  const cls = await page.evaluate(() => Object.fromEntries([...document.images].map((i) => [i.id, i.className])));
  assert.equal(cls.a, 'fade-in lazyloaded'); assert.equal(cls.b, 'lazyloaded'); assert.equal(cls.d, 'lazyload', 'one with a plain address is left to the loader');
  assert.equal(cls.f, 'Image--lazyLoaded', "the theme's own pair of names");
  console.log('capture width blank: ok');
} finally { await browser.close(); }
