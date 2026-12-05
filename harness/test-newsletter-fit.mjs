// A newsletter form switches to its tighter look below 320 pixels wide in the copy, as on the live page (The Sorry
// Girls: the form came out taller than live between phone and full desktop widths). Ours sets the same class
// Squarespace's block script sets (build.mjs NEWSLETTER_FIT_SCRIPT), and our stylesheet (own-css.mjs) switches at the
// same window width, not at the nearest width the stylesheet names. Usage: node test-newsletter-fit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';
import { NEWSLETTER_FIT_SCRIPT } from './build.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvnl-'));
fs.mkdirSync(path.join(stage, 'a'));
// The form is 30% of the window wide, so it crosses 320 pixels at about a 1067 pixel window; the page's stylesheet
// itself only switches at 1200.
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.col{width:30%;margin:40px auto}.newsletter-form{background:#eee;padding:10px}
.newsletter-form h2{font-size:40px;margin:0 0 20px}.sqs-block.newsletter-form-has-small-container .newsletter-form h2{font-size:27px;margin-bottom:14px}
@media (min-width:1200px){.col{background:#fafafa}}</style></head><body>
<div class="col"><div class="sqs-block newsletter-block"><form class="newsletter-form"><h2>sign up</h2><input placeholder="Email Address"></form></div></div>
${NEWSLETTER_FIT_SCRIPT}</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('file://' + path.join(stage, 'desktop.html')); await p.waitForTimeout(200);
for (const w of [1440, 1199, 1100, 1070, 1060, 1000, 900]) {
  await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(150);
  const [fw, fs2] = await p.evaluate(() => { const f = document.querySelector('.newsletter-form'); return [f.offsetWidth, getComputedStyle(f.querySelector('h2')).fontSize]; });
  assert.equal(fs2, fw < 320 ? '27px' : '40px', `at ${w} (form ${fw} wide) the title is ${fw < 320 ? 'the tighter' : 'the wide'} size`);
}
await b.close();
console.log('newsletter fit: all passed');
process.exit(0);
