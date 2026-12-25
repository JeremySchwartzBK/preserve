// A row that the copy's own player keeps drifting sideways is left out of picture comparisons (lib.mjs
// DRIFT_STRIP_RECTS, check.mjs videoMask). crreo.fr, Dec 23: three tickers that the live page's code moves, a services
// row and two rows of photos, were played in the copy as on the live page, but the photo of the live page caught them
// somewhere else along their round, and the copy was held with 10.7% of the page differing. The stand-in page: a
// drifting row inside a clipping band (left out, as much of it as shows), a slideshow that waits for its arrows (kept),
// and a row whose settings cannot be read (kept).
// Usage: node test-mask-drift-strip.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { DRIFT_STRIP_RECTS } from './lib.mjs';
import { diffPct } from './check.mjs';

const attr = (o) => JSON.stringify(o).replace(/"/g, '&quot;');
const page1 = (shift) => `<!doctype html><style>body{margin:0}
#band{position:absolute;left:100px;top:50px;width:600px;height:200px;overflow:hidden}
#row{width:2400px;height:200px;background:repeating-linear-gradient(90deg,#c33 0 60px,#3c3 60px 140px,#33c 140px 200px);transform:translateX(${-shift}px)}
#show{position:absolute;left:100px;top:300px;width:600px;height:150px;background:#777}
#odd{position:absolute;left:100px;top:470px;width:600px;height:80px;background:#999}
</style><div id="band"><div id="row" data-pv-gal="${attr({ id: 0, auto: 0, strip: { sl: [0, 1, 2], drift: 40 } })}"></div></div>
<div id="show" data-pv-gal="${attr({ id: 1, auto: 0, strip: { sl: [0, 1, 2] } })}"></div><div id="odd" data-pv-gal="{not json"></div>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-drift-')), a = path.join(dir, 'a.png'), b = path.join(dir, 'b.png');
await page.setContent(page1(0)); await page.screenshot({ path: a });
await page.setContent(page1(90)); await page.screenshot({ path: b });
const mask = await page.evaluate(DRIFT_STRIP_RECTS);
assert.deepEqual(mask.map((r) => [r.x, r.y, r.w, r.h].map(Math.round)), [[100, 50, 600, 200]], 'only the drifting row, and only what shows of it: ' + JSON.stringify(mask));
const plain = await diffPct(a, b, null, [], 1), left = await diffPct(a, b, null, mask, 1);
assert.ok(plain.pct > 5, `the row caught at two places along its round differs (${plain.pct}%)`);
assert.ok(left.pct < 1, `left out, the two photos are the same (${left.pct}%)`);
await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(`ok: a row the copy's player keeps drifting is left out of picture comparisons (${plain.pct}% -> ${left.pct}%)`);
