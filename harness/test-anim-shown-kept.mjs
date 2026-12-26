// A part written as hidden (opacity 0.001 on its own style, as Framer's appear effects write it) and shown only by an
// animation of its own that holds its end: the saved page has the written look, without the animation, so the part
// was saved out of sight (Petra Labs' desktop headline, held-back custom sites, 2026-12-26). Its end look is written on
// it (capture.mjs animShownKept, PRESERVE_OFF=animShownKept). A part a looping animation shows, or one of ours, is left.
// Usage: node test-anim-shown-kept.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { animShownKept } = await import('./capture.mjs');
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.setContent(`<!doctype html><body>
<div id="a" style="opacity:0.001;transform:translateY(20px)">headline</div>
<div id="b" style="opacity:0.001">looping</div>
<div id="c" style="opacity:0.001" data-pv-reveal='{"a":[],"f":-1}'>ours</div>
<div id="d" style="opacity:0">never shown</div>
<script>
document.getElementById('a').animate([{opacity:0.001,transform:'translateY(20px)'},{opacity:1,transform:'none'}],{duration:200,fill:'forwards'});
document.getElementById('b').animate([{opacity:0},{opacity:1}],{duration:200,iterations:Infinity});
document.getElementById('c').animate([{opacity:0},{opacity:1}],{duration:200,fill:'forwards'});
</script></body>`);
  await p.waitForTimeout(600);
  const n = await p.evaluate(animShownKept);
  const r = await p.evaluate(() => Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => { const e = document.getElementById(id); return [id, [e.style.opacity, e.style.transform]]; })));
  if (process.env.DBG) console.log(n, JSON.stringify(r));
  assert.equal(n, 1, 'one part set');
  assert.deepEqual(r.a, ['1', 'none'], 'the part shown by its finished animation is written shown, at its end place');
  assert.equal(r.b[0], '0.001', 'a looping one is left');
  assert.equal(r.c[0], '0.001', 'one of ours is left');
  assert.equal(r.d[0], '0', 'one never shown is left');
  console.log('anim shown kept: ok');
} finally { await b.close(); }
process.exit(0);
