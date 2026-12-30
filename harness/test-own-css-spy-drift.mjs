// Rules for "the page has scrolled this far" (own-css.mjs, navigation that follows the scroll) are still written for
// what the switch of class names changes, now that differences already there before the switch are left out (a
// carousel's far slide had its words written off as invisible "once scrolled", gap row 233; that case needs a recorded
// carousel and was confirmed on a rebuilt copy). A part that changes by itself must not get such a rule either.
// Made-up page. Usage: node test-own-css-spy-drift.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { ownCss } from './own-css.mjs';
import { opensWith, SPY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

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
assert.ok(!/preserve-spy-open/.test(css), 'a page that opens with no such name is left as it was');

// A photo of the first screen that the site's script slides in as the page opens: the page as sent has no "in" on it, the
// one captured at the top does (60-site test, 2026-12-29). The copy opens on the look before it and plays the slide; one
// the page was sent with is just there, and our own still pictures never see the look before.
const st2 = fs.mkdtempSync(path.join(os.tmpdir(), 'pvopen-')); fs.mkdirSync(path.join(st2, 'a'));
const c2 = JSON.stringify({ s0: ['in'], v: ['in'], b: [[0, 1, [], 900]] }).replace(/"/g, '&quot;'), box = (id, cls, spy) => `<div id="${id}" class="ph${cls}"${spy ? ` data-pv-spy="${c2}"` : ''}>Photo</div>`;
const p2 = (spy) => `<!doctype html><html><head><style>body{margin:0}.ph{height:200px;background:#36c;opacity:0;transform:translateY(35px);transition:all .6s}.ph.in{opacity:1;transform:none}.pad{height:3000px}</style></head><body><div${spy ? ' data-pv-spyt="0"' : ''}>${box('p1', spy ? ' in' : '', spy)}${box('p2', ' in', spy)}</div><div class="pad"></div></body></html>`;
const $ = cheerio.load(p2(true)); assert.equal(opensWith($, p2(false)), 1, 'only the photo sent without the name opens with it');
process.env.PRESERVE_OFF = 'opensWith'; assert.equal(opensWith(cheerio.load(p2(true)), p2(false)), 0); delete process.env.PRESERVE_OFF;
$('body').append(SPY_SCRIPT); for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st2, `${l}.html`), $.html());
const r2 = await ownCss(st2); for (const [l, x] of Object.entries(r2.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch(), look = async (still) => { const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.addInitScript((still) => { if (still) window.__pvStill = 1; window.__s = []; const f = () => { const o = ['p1', 'p2'].map((i) => document.getElementById(i)).map((e) => e ? +getComputedStyle(e).opacity : null); if (o[0] != null) __s.push(o); requestAnimationFrame(f); }; requestAnimationFrame(f); }, still);
  await p.goto('file://' + path.join(st2, 'desktop.html')); await p.waitForTimeout(1500); const s = await p.evaluate(() => __s); await p.close(); return s; };
const played = await look(false), still = await look(true); await b.close();
assert.ok(played[0][0] < 0.05 && played.some((x) => x[0] > 0.1 && x[0] < 0.9) && played.at(-1)[0] === 1, 'the photo comes in: ' + JSON.stringify(played.filter((_, i) => i % 8 === 0)));
assert.ok(played.every((x) => x[1] === 1), 'the one sent in place never leaves it');
assert.ok(still.every((x) => x[0] === 1), 'and a still picture has it in place from the start');
console.log('ok');
process.exit(0);
