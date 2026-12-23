// A slideshow that shows one slide at a time by writing display on each, with a short change between (Foundation's
// Orbit on B1 Bank's hero, 2026-12-23: is-active plus display none/block, half a second of both shown as one fades
// over the other, then ten seconds of one). The copy stood on the slide the capture caught.
// 1. The recorder takes the half-second change as part of the stop it leads to, and records which slide is shown.
// 2. The build shows the saved stop's slide and hides the others.
// 3. The copy goes round.
// Usage: node test-timed-parts-display.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP, TPARTS_SCRIPT } from './timed-parts.mjs';
import { settleTimedParts } from './build.mjs';

// Each change: the next slide is shown (display:block) and made active, 150 ms later the old one is hidden.
const live = `<!doctype html><html><head><style>.s{position:absolute;left:0;top:0;width:300px;height:150px}</style></head><body>
<ul class="orbit"><li class="s is-active" style="background:#c33">A</li><li class="s" style="background:#3c3;display:none">B</li><li class="s" style="background:#33c;display:none">C</li></ul>
<script>var i=0,S=document.querySelectorAll('.s');setInterval(function(){var o=S[i];i=(i+1)%3;var n=S[i];n.style.display='block';n.classList.add('is-active');
setTimeout(function(){o.classList.remove('is-active');o.style.display='none'},400)},1400);</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 600, height: 400 } });
  await p.setContent(live); await p.evaluate(timedPartsArm, TP_SKIP); await p.waitForTimeout(4600);
  const got = await timedParts(p, { quietMs: 3000, maxMs: 25000 });
  assert.equal(got.found, 1, JSON.stringify(got));
  assert.equal(got.stops, 3, 'three slides, the short change folded in: ' + JSON.stringify(got));
  assert.ok(got.dt.every((d) => Math.abs(d - 1400) <= 150), 'each stop is the whole time to the next change: ' + got.dt);
  const marks = await p.evaluate(() => [...document.querySelectorAll('.s')].map((e) => JSON.parse(e.getAttribute('data-pv-tp') || 'null')));
  assert.ok(marks.every((m) => m && Array.isArray(m.d)), 'every slide records whether it is shown: ' + JSON.stringify(marks));
  for (let k = 0; k < 3; k++) assert.equal(marks.filter((m) => m.d[k] !== 'none').length, 1, 'one slide is shown at each stop: ' + JSON.stringify(marks.map((m) => m.d)));

  // 2. The build.
  const $ = cheerio.load(await p.content()); await p.close();
  assert.ok(settleTimedParts($) > 0);
  const cur = JSON.parse($('html').attr('data-pv-tparts')).cur;
  const shown = $('.s').toArray().filter((e) => !/display\s*:\s*none/.test($(e).attr('style') || ''));
  assert.equal(shown.length, 1, 'one slide shown in the saved page');
  assert.equal($(shown[0]).hasClass('is-active'), true, 'and it is the active one');
  $('script').not('[id]').remove(); $('body').append(TPARTS_SCRIPT);

  // 3. The copy goes round.
  const c = await b.newPage({ viewport: { width: 600, height: 400 } }); await c.setContent($.html());
  const seen = new Set(); for (let i = 0; i < 12; i++) { seen.add(await c.evaluate(() => [...document.querySelectorAll('.s')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent).join(''))); await c.waitForTimeout(400); }
  assert.ok([...seen].every((x) => x.length === 1), 'one slide at a time: ' + [...seen]);
  assert.equal(new Set(seen).size, 3, 'every slide comes round: ' + [...seen]);
  assert.ok(cur >= 0 && cur < 3);
  console.log('timed parts by display: ok');
} finally { await b.close(); }
