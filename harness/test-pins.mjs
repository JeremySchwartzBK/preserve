// A pin applies on both layouts (Jeremy, 2026-11-13): comparePins judges the pinned block on desktop and phone, and only
// "looks fixed" when every layout that shows the block matches the live page.
// Usage: node test-pins.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { comparePins, trustCheckedFixes, pressesNeedAFix } from './pins.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pins-'));
const png = (name, colour) => sharp({ create: { width: 200, height: 120, channels: 3, background: colour } }).png().toFile(path.join(dir, name));
const pins = [
  { block_id: 'a', layout: 'desktop', from: 'person', at: 't' }, // fixed on desktop, still blank on phone
  { block_id: 'b', layout: 'desktop', from: 'person', at: 't' }, // fixed on both
  { block_id: 'c', layout: 'mobile', from: 'person', at: 't' },  // phone-only block: desktop has no picture
  { block_id: 'd', layout: 'desktop', from: 'person', at: 't' }, // not in the Preserve on the pinned layout
];
await png('live-pin0-desktop.png', '#336699'); await png('copy-pin0-desktop.png', '#336699');
await png('live-pin0-mobile.png', '#336699'); await png('copy-pin0-mobile.png', '#ffffff');
for (const l of ['desktop', 'mobile']) { await png(`live-pin1-${l}.png`, '#993333'); await png(`copy-pin1-${l}.png`, '#993333'); }
await png('live-pin2-mobile.png', '#339933'); await png('copy-pin2-mobile.png', '#339933');
await png('live-pin3-desktop.png', '#999999');

const out = await comparePins(dir, 8, {}, pins);
assert.equal(out[0].result, 'still-different', 'a block blank on phone is not fixed, though the pin was on desktop');
assert.equal(out[0].layouts.desktop.result, 'looks-fixed');
assert.equal(out[0].layouts.mobile.result, 'still-different');
assert.equal(out[0].layout, 'desktop', 'the pin keeps the layout it was placed on');
assert.equal(out[1].result, 'looks-fixed');
assert.equal(out[2].result, 'looks-fixed', 'a layout that does not show the block is skipped');
assert.equal(out[2].layouts.desktop.result, 'not-found');
assert.equal(out[3].result, 'not-found', 'the pinned layout still decides "not found"');

// A fix checked against the live page and kept counts as fixed, whatever a still picture of a moving part says
// (Marine Federal, 2026-12-03).
const kept = { kept: true, matches: true };
const judged = trustCheckedFixes([
  { block_id: 's', at: '1', from: 'person', result: 'still-different', diff: 47 },
  { block_id: 's', at: '2', from: 'person', result: 'still-different', diff: 47 },
  { block_id: 'm', at: '1', from: 'person', result: 'still-different', how: 'tried-movement' },
  { block_id: 'g', at: '1', from: 'person', result: 'not-found' },
  { block_id: 'r', at: '1', from: 'person', result: 'still-different' },
  { block_id: 'n', at: '1', from: 'person', result: 'still-different' },
], [
  { block_id: 's', at: '1', fixed: kept }, { block_id: 's', at: '2', fixed: { kept: false, matches: true } },
  { block_id: 'm', at: '1', fixed: kept }, { block_id: 'g', at: '1', fixed: kept },
  { block_id: 'r', at: '1', fixed: { reapplied: true } }, { block_id: 'n', at: '9', fixed: kept },
]);
assert.deepEqual(judged.map((p) => p.result), ['looks-fixed', 'still-different', 'still-different', 'not-found', 'still-different', 'still-different']);
assert.equal(judged[0].how, 'fix-checked');

// A pin about what a press does is not called fixed by still pictures: they matched before the round too (three arrows
// that all led to one page read "looks fixed" after a round that changed nothing, 2026-12-23). Its own kept fix, or a
// movement test, still counts; pins about the look and our own findings are left as they were.
const click = { kind: 'menu-or-clicks' };
const presses = pressesNeedAFix([
  { block_id: 'a', at: '1', from: 'person', result: 'looks-fixed', diff: 0, ai: click },
  { block_id: 'b', at: '1', from: 'person', result: 'looks-fixed', diff: 0, ai: click },
  { block_id: 'c', at: '1', from: 'person', result: 'looks-fixed', how: 'fix-checked', ai: click },
  { block_id: 'd', at: '1', from: 'person', result: 'looks-fixed', how: 'tried-movement', ai: click },
  { block_id: 'e', at: '1', from: 'person', result: 'looks-fixed', diff: 0, ai: { kind: 'layout-or-size' } },
  { block_id: 'f', at: '1', from: 'check', result: 'looks-fixed', ai: click },
  { block_id: 'g', at: '1', from: 'person', result: 'not-found', ai: click },
], [{ block_id: 'a', at: '1', fixed: { kept: false, why: 'no change was made' } }, { block_id: 'b', at: '1', fixed: { kept: true, matches: false } }]);
assert.deepEqual(presses.map((p) => p.result), ['still-different', 'looks-fixed', 'looks-fixed', 'looks-fixed', 'looks-fixed', 'looks-fixed', 'not-found']);
assert.equal(presses[0].how, 'no-change');
assert.equal(pressesNeedAFix([{ block_id: 'a', at: '1', result: 'looks-fixed', ai: click }])[0].result, 'still-different', 'with no fix step at all, too');
fs.rmSync(dir, { recursive: true, force: true });
console.log('pins: ok');
