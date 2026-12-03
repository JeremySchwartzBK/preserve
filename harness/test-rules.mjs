// The record of what our rules did on a copy, and the switch that leaves rules out (rules.mjs).
// Usage: node test-rules.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { rulesRecord, ruleOff, stripOff } from './rules.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rules-')), site = path.join(dir, 'site'), copy = path.join(dir, 'copy');
fs.mkdirSync(site); fs.mkdirSync(copy);
fs.writeFileSync(path.join(site, 'capture-info.json'), JSON.stringify({
  url: 'https://example.com/', status: 200, errors: [], scripts: ['a.js'], fontSamples: { anton: {} },
  blockHovers: { desktop: 3, mobile: 0 }, galleries: { desktop: [{}, {}], mobile: [] },
  placeholders: { desktop: { tried: 2, loaded: 1 }, mobile: { tried: 0, loaded: 0 } },
  scrollLinked: { desktop: { error: 'page closed' }, mobile: 0 }, promos: 2, videos: [], samePage: ['/home'],
}));
const page = (extra) => `<!doctype html><body><div data-pv-hover="" data-pv-rest="">a</div><p data-pv-hover>b</p>${extra}
<script id="preserve-hover-fx">var s='[data-pv-hover]{} <i data-pv-fake>';</script><script id="preserve-menu">1</script><script>owner()</script></body>`;
fs.writeFileSync(path.join(copy, 'desktop.html'), page('<i data-pv-view="[]"></i>'));
fs.writeFileSync(path.join(copy, 'mobile.html'), page(''));
delete process.env.PRESERVE_OFF;
const r = rulesRecord(site, copy);
assert.deepEqual(r.capture, { blockHovers: { desktop: 3 }, galleries: { desktop: 2 }, placeholders: { desktop: 3 }, promos: { all: 2 }, samePage: { all: 1 } }, 'what each recording found, as counts; nothing found is left out, and so are the capture\'s plain notes');
assert.deepEqual(r.failed, ['scrollLinked (desktop): page closed'], 'a recording that failed is named, not counted as finding nothing');
assert.deepEqual(r.scripts, { 'preserve-hover-fx': ['desktop', 'mobile'], 'preserve-menu': ['desktop', 'mobile'] });
assert.deepEqual(r.marks, { 'data-pv-hover': { desktop: 2, mobile: 2 }, 'data-pv-rest': { desktop: 1, mobile: 1 }, 'data-pv-view': { desktop: 1 } }, 'markers on parts of the page, not the names inside our scripts');
assert.equal(r.off, undefined);
// Switching rules off.
assert.equal(ruleOff('blockHovers'), false);
process.env.PRESERVE_OFF = 'blockHovers, preserve-menu';
assert.equal(ruleOff('blockHovers'), true); assert.equal(ruleOff('scrollLinked'), false);
const out = stripOff(page(''));
assert.ok(!out.includes('preserve-menu') && out.includes('preserve-hover-fx') && out.includes('owner()'), 'only the named script of ours is taken out');
assert.deepEqual(rulesRecord(site, copy).off, ['blockHovers', 'preserve-menu'], 'a copy made with rules off says so');
delete process.env.PRESERVE_OFF;
assert.equal(stripOff(page('')), page(''));
fs.rmSync(dir, { recursive: true, force: true });
console.log('rules: ok');
