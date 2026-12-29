// A picture's address held in a custom property on a part and used by a rule in a stylesheet FILE is looked up from
// the file's folder by the browser, so under the site's own files it is not found, while our stylesheet, which
// writes the address into its rule, shows it. The two photos that judge our stylesheet then differed over a part the
// copy had right: Workgroup's large heading drawn through a picture, 1.19% of the page, copy held (Shopify held-back
// stores, 2026-12-23). On other platforms both photos now read such an address whole. Made-up page: a block whose
// background picture is named in a custom property on the block and used from a stylesheet file.
// Usage: node test-own-css-var-url.mjs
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

const page = `<!doctype html><html><head><link rel="stylesheet" href="a/site.css"></head><body>
<div id="block" style="--pic: url(a/red.png)"></div><p>Words under the block</p><b id="chip" class="chip" style="--graphic: url(&quot;a/red.png&quot;);"></b><b id="chip2" class="chip" style="--graphic: yellow"></b></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvvarurl-'));
  fs.mkdirSync(path.join(stage, 'a'));
  fs.writeFileSync(path.join(stage, 'a', 'red.png'), png);
  fs.writeFileSync(path.join(stage, 'a', 'site.css'), 'body{margin:0;font:16px sans-serif;background:#fff}#block{width:90%;height:500px;margin:40px auto;background-image:var(--pic);background-size:cover}.chip{display:block;width:18px;height:18px;background:var(--graphic);background-size:cover;background-position:center}');
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = await ownCss(stage); r.lost = ['desktop', 'mobile'].map((l) => (fs.readFileSync(path.join(stage, `${l}.html`), 'utf8').match(/a\/a\/red/g) || []).length); r.has = ['desktop', 'mobile'].map((l) => /url\(["']?a\/red\.png/.test(fs.readFileSync(path.join(stage, `${l}.html`), 'utf8').replace(/style="[^"]*"/g, ''))); return r;
};
const r = await run();
if (process.env.SHOW) console.log(JSON.stringify(r).slice(0, 1500));
for (const [l, x] of Object.entries(r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.ok((x.diffPct ?? 0) < 0.5, `${l}: the photos agree over the block (${JSON.stringify(x).slice(0, 200)})`); }
// Our own rules name the file where it is, for a colour chip whose picture is the whole "background" too (Steeltown).
assert.deepEqual([r.lost, r.has], [[0, 0], [true, true]], JSON.stringify([r.lost, r.has]));
const read = await run('ownCssVarUrlsRead'); assert.ok(read.lost.some((n) => n > 0), 'without it the chip names a file that is not there: ' + read.lost);
const was = await run('ownCssVarUrls');
assert.ok(Object.values(was.layouts).some((x) => (x.diffPct || 0) > 5), `without the rule the first photo lacks the picture (${Object.values(was.layouts).map((x) => x.diffPct)})`);
delete process.env.PRESERVE_OFF;
console.log('own css var url: ok');
process.exit(0);
