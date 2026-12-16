// Rules for "the page has scrolled this far" (own-css.mjs, navigation that follows the scroll) are still written for
// what the switch of class names changes, now that differences already there before the switch are left out (a
// carousel's far slide had its words written off as invisible "once scrolled", gap row 233; that case needs a recorded
// carousel and was confirmed on a rebuilt copy). A part that changes by itself must not get such a rule either.
// Made-up page. Usage: node test-own-css-spy-drift.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvspy-'));
fs.mkdirSync(path.join(stage, 'a'));
const spy = JSON.stringify({ s0: [], v: ['on'], b: [[0, 0, ['on'], 300]] }).replace(/"/g, '&quot;');
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
nav{height:50px;background:#eee}nav.on{background:#c33}.w{height:40px}.w.gone{opacity:0}.pad{height:2000px}</style></head><body>
<nav id="n" data-pv-spy="${spy}">Menu</nav><p class="w" id="w">Words of a far slide</p><div class="pad"></div>
<script>setTimeout(function(){document.getElementById('w').classList.add('gone')},DELAY)</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page.replace('DELAY', process.env.DRIFT_MS || '1500'));
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const css = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8') + fs.readdirSync(path.join(stage, 'a')).map((f) => fs.readFileSync(path.join(stage, 'a', f), 'utf8')).join('\n');
const rules = [...css.matchAll(/:where\(html\[data-pv-spys="[^"]*"\]\)[^{]*\{[^}]*\}/g)].map((m) => m[0]);
assert.ok(rules.some((x) => /background/.test(x)), 'the menu bar keeps its scrolled look');
assert.ok(!rules.some((x) => /opacity/.test(x)), 'the words are not written off as invisible once scrolled');
console.log('ok');
process.exit(0);
