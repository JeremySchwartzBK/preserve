// A round of more than eight stops (timed-parts.mjs, timedLongRounds): a line of seven phrases, each leaving in two steps
// ("is-out" for a moment, then off) while the next comes on, is a round of fourteen. The recorder looked for rounds of
// eight stops at most, and Nivoda's hero words stood still in every copy ("no round in 34 changes"; custom-built
// sites, round 9, 2026-12-25). Now the round is found; with the rule off it is not.
// Made-up page. Usage: node test-timed-parts-long.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP } from './timed-parts.mjs';

const live = `<!doctype html><html><head><style>.w{position:absolute;left:0;top:0;opacity:0}.w.is-on{opacity:1}.w.is-out{opacity:.4}</style></head><body><h1 style="position:relative;height:60px">
${[0, 1, 2, 3, 4, 5, 6].map((k) => `<span class="w${k ? '' : ' is-on'}">Phrase ${k}</span>`).join('')}</h1>
<script>var i=0,W=document.querySelectorAll('.w');setInterval(function(){var o=W[i];o.classList.remove('is-on');o.classList.add('is-out');i=(i+1)%7;W[i].classList.add('is-on');setTimeout(function(){o.classList.remove('is-out')},850)},1700);</script></body></html>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
try {
  const read = async (long) => { const p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await p.evaluate(timedPartsArm, TP_SKIP); await p.waitForTimeout(1000);
    const r = await timedParts(p, { maxMs: 24000, long }); await p.close(); return r; };
  const on = await read(true);
  assert.equal(on.found, 1, JSON.stringify(on));
  assert.equal(on.stops, 14, 'seven phrases, two steps each');
  const off = await read(false);
  assert.ok(!off.found, 'with the rule off the round of fourteen is not found: ' + JSON.stringify(off));
  console.log('ok: a round of fourteen stops is found');
} finally { await b.close(); srv.close(); }
