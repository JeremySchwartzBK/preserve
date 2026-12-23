// A button that says it buys shows the snapshot note wherever it sits (build.mjs REPLICA_SCRIPT): a theme's quick-add
// button is a plain button outside any form, worked by the theme's script, and did nothing in the copy (Besame
// Cosmetics, Shopify round 4, 2026-12-22). Other plain buttons, and a buy button with a recorded press, are left alone.
// Usage: node test-replica-buy-button.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { REPLICA_SCRIPT } from './build.mjs';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.setContent(`<!doctype html><body>
    <button type="button" id="q" class="quick-add-btn" title="Add to cart" data-action="add"><span>Add to cart</span></button>
    <button type="button" id="i" aria-label="Buy it now"><svg width="20" height="20"></svg></button>
    <button type="button" id="o" onclick="window.plain=1">Show sizes</button>
    <button type="button" id="c"><span>Choose options</span></button>
    <button type="button" id="l"><span>Quick look</span></button>
    <button type="button" id="d" aria-controls="quick-buy-2"><span>Choose options</span></button>
    <button type="button" id="k" aria-controls="quick-buy-1" data-pv-at="7" onclick="window.kept=1"><span>Choose options</span></button>
    <span data-pv-actc="3"><button type="button" id="r" onclick="window.rec=1">Add to bag</button></span>
    ${REPLICA_SCRIPT}</body>`);
  const note = () => p.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join('|'));
  assert.equal(await note(), '', 'no note yet');
  await p.click('#o'); assert.equal(await p.evaluate(() => window.plain), 1, 'a plain button still works'); assert.equal(await note(), '');
  await p.click('#r'); assert.equal(await p.evaluate(() => window.rec), 1, 'a recorded press is left to its player'); assert.equal(await note(), '');
  await p.click('#q'); assert.match(await note(), /Forms and checkout have been disabled/, 'a quick-add button shows the note');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#i'); assert.match(await note(), /Forms and checkout/, 'so does one named only by its label');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#c'); assert.match(await note(), /Forms and checkout/, 'and one that opens a product\'s choices to buy it (Mackage, 2026-12-22)');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#l'); assert.match(await note(), /Forms and checkout/, 'and a product\'s quick look, which opens the same choices (Tilezone, 2026-12-23)');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#k'); assert.equal(await p.evaluate(() => window.kept), 1, 'one whose drawer was recorded opens it'); assert.equal(await note(), '');
  await p.click('#d'); assert.match(await note(), /Forms and checkout/, 'one that names a drawer nothing recorded shows the note');
  console.log('ok');
} finally { await b.close(); }
