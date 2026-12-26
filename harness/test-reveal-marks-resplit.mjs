// A site that splits its headings into words again whenever the window changes size (Sapporo, Webflow: SplitType on
// every resize) throws away the word elements our scroll entrances were marked on, at the next of our size nudges;
// 39 entrances were recorded and 16 saved, and the words simply stood in the copy (2026-12-25). The capture notes its
// marks right after the entrances are recorded and puts them back on the words drawn again in the same places
// (capture.mjs noteMarks / restoreMarks, PRESERVE_OFF=revealMarksKept). Usage: node test-reveal-marks-resplit.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { noteMarks, restoreMarks } from './capture.mjs';

const page0 = `<!doctype html><html><body><div style="height:1200px"></div><h2 class="skew-up">Where East Meets West</h2><div style="height:1200px"></div>
<script>function split(){ for (const h of document.querySelectorAll('.skew-up')) { const t = h.textContent.trim(); h.innerHTML = '<div class="word-line">' + t.split(' ').map((w) => '<div class="word">' + w + '</div>').join(' ') + '</div>'; } }
split(); addEventListener('resize', split);</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(page0);
  await p.evaluate(() => document.querySelectorAll('.word').forEach((w, i) => w.setAttribute('data-pv-reveal', '{"i":' + i + '}')));
  const run = async (keep) => {
    if (keep) await p.evaluate(noteMarks);
    await p.setViewportSize({ width: 1440, height: keep ? 901 : 902 }); await p.waitForTimeout(200);
    const r = keep ? await p.evaluate(restoreMarks, true) : null;
    return { r, marked: await p.evaluate(() => document.querySelectorAll('.word[data-pv-reveal]').length) };
  };
  const on = await run(true);
  assert.equal(on.r.gone, 4, 'the words drawn again are seen gone'); assert.equal(on.marked, 4, 'each word drawn again gets its entrance back');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.word')[2].getAttribute('data-pv-reveal')), '{"i":2}', 'by place, each its own');
  await p.setContent(page0);
  await p.evaluate(() => document.querySelectorAll('.word').forEach((w) => w.setAttribute('data-pv-reveal', '{}')));
  assert.equal((await run(false)).marked, 0, 'without the put-back the marks are lost');
  console.log('reveal marks resplit: ok');
} finally { await b.close(); }
process.exit(0);
