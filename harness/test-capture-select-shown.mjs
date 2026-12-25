// A drop-down keeps in the copy what it showed as the live page opened. A form whose code picks "Select an option", an
// entry that is disabled and hidden, was saved with no entry marked as picked, so the copy's form opened on the first
// real answer as if someone had filled it in (spot check 4 rerun, 2026-12-23). capture.mjs noteSelects notes what
// shows before our presses; snapshotDom writes it on the saved page. Made-up page.
// Usage: node test-capture-select-shown.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { noteSelects, snapshotDom } from './capture.mjs';

const html = `<!doctype html><body>
<select id="a"><option value="Select an option" disabled hidden>Select an option</option><option>Very urgent</option><option>Within months</option></select>
<select id="b"><option>One</option><option selected>Two</option><option>Three</option></select>
<div id="late"></div>
<script>document.getElementById('a').value = 'Select an option';</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const run = async (off) => {
  const page = await browser.newPage(); await page.setContent(html);
  assert.equal(await page.evaluate(() => document.getElementById('a').selectedIndex), 0, 'the made-up page shows its placeholder');
  if (off) await page.evaluate(() => { window.__pvNoSelects = 1; }); else await page.evaluate(noteSelects);
  // One of our presses picks an answer, and a drop-down appears later already showing its third entry.
  await page.evaluate(() => { document.getElementById('a').selectedIndex = 2; document.getElementById('b').selectedIndex = 0;
    document.getElementById('late').innerHTML = '<select id="c"><option>x</option><option>y</option><option>z</option></select>'; document.getElementById('c').selectedIndex = 2; });
  await page.evaluate(`(${snapshotDom})()`);
  const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  await page.close();
  const copy = await browser.newPage(); await copy.setContent('<!doctype html>' + saved);
  const got = await copy.evaluate(() => ['a', 'b', 'c'].map((id) => document.getElementById(id).selectedIndex));
  await copy.close(); return got;
};
assert.deepEqual(await run(false), [0, 1, 2], 'the copy opens on what the page showed as it opened; a late drop-down on what it showed when saved');
assert.deepEqual(await run(true), [1, 1, 0], 'rule off: as the markup alone gives it');
await browser.close();
console.log('capture select shown: ok');
process.exit(0);
