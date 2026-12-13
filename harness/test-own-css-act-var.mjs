// A size the site's code hands a part through a named value it writes on the part (a menu panel as tall as the menu
// showing) is kept by name in the rule our stylesheet writes for each recorded state. ramp.com's three kinds of menu
// share one panel: each state left a rule with its own height under the same open mark, the last one won, and every
// menu opened cut off at the shortest menu's height (2026-12-13).
// A panel the hover adds, sized by such a value alone with no mark of its own changing, gets its rule too: route.com's
// menus opened 0 by 0 without it (2026-12-13).
// Usage: node test-own-css-act-var.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { ACT_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoav-'));
fs.mkdirSync(path.join(stage, 'a'));
const acts = [300, 500, 200].map((h, i) => ({ k: 'h', t: ['t' + i], ch: { vp: { a: { 'data-state': ['closed', 'open'] }, s: { '--menu-height': [null, h + 'px'] } } }, add: [], u: { leave: true } }));
acts.push({ k: 'h', t: ['t3'], ch: { t3: { a: { 'data-state': ['closed', 'open'] } }, ap: { s: { '--panel-height': [null, '260px'] } } }, add: ['ap'], u: { leave: true } });
const page = `<!doctype html><html><head><style>body{margin:120px 0 0 200px;font:16px sans-serif}button{width:100px;height:40px}
.vp{height:var(--menu-height);overflow:hidden;background:#eee;width:600px}.vp[data-state=closed]{height:0}.ap{height:var(--panel-height);width:300px;background:#ddd;overflow:hidden}</style></head><body>
<button data-pv-at="t0">One</button><button data-pv-at="t1">Two</button><button data-pv-at="t2">Three</button><button data-pv-at="t3" data-state="closed">Four</button>
<div class="vp" data-pv-at="vp" data-state="closed"><div style="height:800px">menu</div></div>
<div class="ap" data-pv-at="ap" data-pv-hide="" style="display:none!important"><div style="height:700px">panel</div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
// (The pointer is kept off the links: resting on one, it opens that menu by itself.)
await p.mouse.move(700, 500);
const tall = [];
for (let i = 0; i < 3; i++) {
  await p.evaluate((i) => window.__pvAct(i, 1), i);
  tall.push(await p.evaluate(() => Math.round(document.querySelector('[data-pv-at="vp"]').getBoundingClientRect().height)));
  await p.evaluate((i) => window.__pvAct(i, 0), i);
}
tall.push(await p.evaluate(() => Math.round(document.querySelector('[data-pv-at="vp"]').getBoundingClientRect().height)));
await p.evaluate(() => window.__pvAct(3, 1));
const added = await p.evaluate(() => Math.round(document.querySelector('[data-pv-at="ap"]').getBoundingClientRect().height));
await b.close();
assert.equal(added, 260, 'a panel the hover adds opens to the height it was handed: ' + added);
assert.deepEqual(tall, [300, 500, 200, 0], 'each menu opens the panel to its own height, and it closes: ' + JSON.stringify(tall));
console.log('own-css act var: ok');
process.exit(0);
