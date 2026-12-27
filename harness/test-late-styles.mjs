// Stylesheets switched on after the first screen (lib.mjs lateStyles, used by export-static.mjs,
// PRESERVE_OFF=preloadNotApplied): only the ones our own first-screen step set to load late. A stylesheet the site
// only fetched ahead and had not applied when the page was saved is not one the live page wore: a chat add-on's, meant
// for its own box, narrowed every column of a home page by 160px once the copy applied it to the whole page
// (custom-built sites, 2026-12-25). Usage: node test-late-styles.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { lateStyles, withoutAddresses } from './lib.mjs';
const page = `<html><head>
<link rel="preload" as="style" href="a/site.css" onload="this.onload=null;this.rel='stylesheet'"><noscript><link rel="stylesheet" href="a/site.css"></noscript>
<link rel="preload" as="style" crossorigin="anonymous" href="a/addon.css">
<link rel="stylesheet" href="a/kept.css"><link rel="preload" as="font" href="a/f.woff2">
</head><body><div class="container">Words</div></body></html>`;
const hrefs = ($, sel) => $(sel).map((_, e) => $(e).attr('href')).get();
const on = cheerio.load(page); lateStyles(on, true);
assert.deepEqual(hrefs(on, 'head > link[rel=stylesheet]'), ['a/site.css', 'a/kept.css'], 'ours is switched on, the stylesheet already applied stays');
assert.equal(on('link[href="a/site.css"]').first().attr('onload'), "this.media='all'");
assert.equal(on('link[href="a/addon.css"]').length, 0, 'the fetch-ahead hint the site wrote is taken out');
assert.equal(on('link[as=font]').length, 1, 'other hints are left alone');
const was = cheerio.load(page); lateStyles(was, false);
assert.deepEqual(hrefs(was, 'head > link[rel=stylesheet]'), ['a/site.css', 'a/addon.css', 'a/kept.css'], 'switched off: every one is applied, as before');
// A data- attribute that holds an address of a captured file: only addresses come back empty; settings stay.
{ const M = '/v1/x/';
  assert.equal(withoutAddresses('http://127.0.0.1:1/v1/x/abc.jpg', M), '', 'an address alone: emptied, as before');
  assert.equal(withoutAddresses('http://h/v1/x/a.jpg 100w, http://h/v1/x/b.jpg 500w', M), '', 'a list of picture sizes: emptied, as before');
  const st = withoutAddresses('{ "backgroundImage": "http://h/v1/x/a.jpg", "customContentWidth": 49, "x": 1 }', M);
  assert.ok(st.includes('"customContentWidth": 49') && !st.includes('/v1/x/'), 'settings beside an address stay, the address goes: ' + st);
  assert.equal(withoutAddresses('{ "a": "http://h/v1/x/a.jpg", "customContentWidth": 49 }', M, false), '', 'switched off: emptied'); }
console.log('late styles: ok');
