// A picture's list of sizes written with no space after the commas, and with a comma in front, as Shopify's stock
// themes write it, is taken apart as a browser does when the build makes page-relative addresses whole. Split on
// "comma, space" the whole list read as one address relative to the page: Kidznbaby's ten brand logos were asked for at
// "/,/cdn/shop/..." in the copy and came out empty (Shopify round 5, 2026-12-25). Rule off: the old result.
// Usage: node test-build-srcset-no-space.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { buildVariant } from './build.mjs';

const page = `<!doctype html><html><head><title>t</title></head><body>
<img id="a" src="//example.com/cdn/a.jpg?width=350" srcset=",//example.com/cdn/a.jpg?pad=fff&amp;width=165 165w,//example.com/cdn/a.jpg?pad=fff&amp;width=240 240w,//example.com/cdn/a.jpg?pad=fff&amp;width=350 350w" sizes="150px">
<img id="b" src="img/b.png" srcset="img/b.png 1x,img/b2.png 2x">
<img id="c" src="img/c.png" srcset="img/c.png 1x, img/c2.png 2x"></body></html>`;
const build = (off) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-srcset-'));
  for (const f of ['rendered-desktop.html', 'rendered-mobile.html']) fs.writeFileSync(path.join(dir, f), page);
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
  fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://example.com/work/page', finalUrl: 'https://example.com/work/page' }));
  if (off) process.env.PRESERVE_OFF = 'srcsetAsBrowser'; else delete process.env.PRESERVE_OFF;
  buildVariant(dir, 'frozen-opt', { hosts: new Set(), siteHost: 'example.com' });
  delete process.env.PRESERVE_OFF;
  const built = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', 'desktop.html'), 'utf8');
  fs.rmSync(dir, { recursive: true, force: true });
  return (id) => (built.match(new RegExp(`<img id="${id}"[^>]*>`))?.[0] || '').match(/srcset="([^"]*)"/)?.[1] || '';
};
const on = build(false), off = build(true);
const a = on('a').split(',').map((x) => x.trim()).filter(Boolean);
assert.equal(a.length, 3, `three sizes stay three: ${on('a')}`);
assert.ok(a.every((x, i) => new RegExp(`a\\.jpg\\?pad=fff&amp;width=(165|240|350) ${[165, 240, 350][i]}w$`).test(x)), `each keeps its own address and size: ${on('a')}`);
assert.ok(!on('a').includes('work/,') && !/(^|,\s*)\/?,/.test(on('a')), `no address made of the comma: ${on('a')}`);
assert.ok(on('b').includes('/work/img/b.png 1x') && on('b').includes('/work/img/b2.png 2x'), `relative sizes without a space are both made whole: ${on('b')}`);
assert.ok(on('c').includes('/work/img/c.png 1x') && on('c').includes('/work/img/c2.png 2x'), `the spaced list as before: ${on('c')}`);
assert.ok(off('a').includes('work/,'), `rule off: the list reads as one address under the page's folder: ${off('a')}`);
console.log('build srcset without spaces: ok');
