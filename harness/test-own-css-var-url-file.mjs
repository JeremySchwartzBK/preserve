// A picture's address held in a custom property that a stylesheet FILE declares and a rule in the PAGE's own <style>
// uses: the browser looks the address up from the page's folder, not the file's, and does not find it. Read that way,
// our stylesheet named a picture that is not there: Yellowbox's colour swatches were empty circles at the widths
// where the file's rule wins, and 47 addresses in its stylesheet led nowhere (Shopify working set, 2026-12-25).
// While looks are read such an address is written whole, so our stylesheet names the file where it is.
// Made-up page: a swatch whose picture is named in a custom property in a/site.css and used from the page's <style>.
// Usage: node test-own-css-var-url-file.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { ownCss } = await import('./own-css.mjs');

// A 2 by 2 solid red PNG.
const crc = (b) => { let c, n = ~0; for (const x of b) { c = (n ^ x) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; n = (n >>> 8) ^ c; } return ~n >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 200, 0, 0, 200, 0, 0, 0, 200, 0, 0, 200, 0, 0]))), chunk('IEND', Buffer.alloc(0))]);

const page = `<!doctype html><html><head><link rel="stylesheet" href="a/site.css">
<style>body{margin:0;font:16px sans-serif;background:#fff}.sw{display:block;width:90%;height:400px;margin:40px auto;background-image:var(--swatch-image);background-size:cover}</style></head><body>
<span class="sw" data-swatch="tan"></span><p>Words under the swatch</p></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvvarfile-'));
  fs.mkdirSync(path.join(stage, 'a'));
  fs.writeFileSync(path.join(stage, 'a', 'red.png'), png);
  fs.writeFileSync(path.join(stage, 'a', 'site.css'), '[data-swatch=tan]{--swatch-image: url(red.png) }');
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = await ownCss(stage);
  return { r, urls: [...fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8').matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]), stage };
};
const on = await run();
for (const [l, x] of Object.entries(on.r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
assert.ok(on.urls.includes('a/red.png'), `our stylesheet names the picture where it is: ${JSON.stringify(on.urls)}`);
assert.ok(on.urls.every((u) => /^data:/.test(u) || fs.existsSync(path.join(on.stage, u))), `and every address in it leads to a file: ${JSON.stringify(on.urls)}`);
const off = await run('ownCssVarUrlsFile');
assert.ok(!off.urls.includes('a/red.png'), `without the rule the address is read from the page's folder: ${JSON.stringify(off.urls)}`);
delete process.env.PRESERVE_OFF;
console.log('own css var url file: ok');
process.exit(0);
