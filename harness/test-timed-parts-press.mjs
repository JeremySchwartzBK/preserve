// A part of a timed round that is lit at one stop only and can be pressed takes the round to its stop at a press, and
// the clock starts again from there (timed-parts.mjs TPARTS_SCRIPT). mwcivil.com's three service rows step every few
// seconds and open at a press; the press recorder met them mid-round and the first row did nothing in the copy
// (fourth Webflow clean test, 2026-12-26). Made-up page: three tabs and three panes marked as a recorded round.
// window.__pvNoTpPress switches it off. Usage: node test-timed-parts-press.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { TPARTS_SCRIPT } from './timed-parts.mjs';
const b = await launch();
const tp = (i, cls) => `data-pv-tp='${JSON.stringify({ v: [cls], s: [0, 1, 2].map((k) => (k === i ? [cls] : [])) })}'`;
const html = (off, plain) => `<!doctype html><html data-pv-tparts='${JSON.stringify({ n: 3, dt: [60000, 60000, 60000], cur: 0 })}'><body style="margin:0">
<style>.pane{display:none;height:100px}.pane.on{display:block}.cur{font-weight:bold}</style>
<div style="display:flex;width:400px;height:40px">${[0, 1, 2].map((i) => `<div ${plain ? '' : 'role="tab"'} class="tab${i ? '' : ' cur'}" style="flex:1" ${tp(i, 'cur')}>Tab ${i + 1}</div>`).join('')}</div>
<div>${[0, 1, 2].map((i) => `<div class="pane${i ? '' : ' on'}" ${tp(i, 'on')}>Pane ${i + 1}</div>`).join('')}</div>
${off ? '<script>window.__pvNoTpPress=1</script>' : ''}${TPARTS_SCRIPT}</body></html>`;
const open = async (off, plain) => { const p = await b.newPage({ viewport: { width: 600, height: 500 } }); await p.setContent(html(off, plain)); await p.waitForTimeout(200); return p; };
const at = (p) => p.evaluate(() => [[...document.querySelectorAll('.tab')].findIndex((e) => e.classList.contains('cur')), [...document.querySelectorAll('.pane')].findIndex((e) => e.classList.contains('on'))]);
try {
  const p = await open(false, false);
  assert.deepEqual(await at(p), [0, 0]);
  await p.click('.tab:nth-child(3)'); assert.deepEqual(await at(p), [2, 2], 'a press on the third tab shows the third pane');
  await p.click('.tab:nth-child(1)'); assert.deepEqual(await at(p), [0, 0], 'and one on the first goes back to the stop the page was saved on');
  await p.click('.pane.on'); assert.deepEqual(await at(p), [0, 0], 'a pane is not a control');
  await p.close();
  const q = await open(true, false);
  await q.click('.tab:nth-child(3)'); assert.deepEqual(await at(q), [0, 0], 'switched off: the press does nothing');
  await q.close();
  const r = await open(false, true);
  await r.click('.tab:nth-child(3)'); assert.deepEqual(await at(r), [0, 0], 'parts that are no tabs, buttons or links and show no pointer hand are left alone');
  await r.close();
  console.log('timed parts, press: ok');
} finally { await b.close(); }
process.exit(0);
