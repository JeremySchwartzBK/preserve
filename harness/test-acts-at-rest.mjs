// The fill a theme slides in under the pointer is not saved with the page when our presses leave it behind
// (SoccerMaxx's black tabs, 2026-12-26). Made-up page: one tab's fill comes
// back in four seconds after the pointer has gone, as on a busy machine, when the recorder has moved on.
// Usage: node test-acts-at-rest.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep, PROFILES } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const PAGE = `<!doctype html><style>body{margin:0;height:900px}[role=tab]{position:relative;overflow:hidden;width:140px;height:44px;border:0;background:#eee}
[role=tab] i{position:absolute;inset:0;background:#111;transform:translateY(-110%)}[role=tab] b{position:relative}section{height:300px}</style>
<div role="tablist" style="margin:200px 100px 20px"><button role="tab" disabled><i></i><b>One</b></button><button role="tab"><i></i><b>Two</b></button><button role="tab"><i></i><b>Three</b></button></div>
<section style="background:#cde">One</section><section style="background:#edc" hidden>Two</section><section style="background:#dec" hidden>Three</section>
<script>var T=[].slice.call(document.querySelectorAll('[role=tab]')),S=[].slice.call(document.querySelectorAll('section'));
T.forEach(function(t,i){var f=t.querySelector('i');t.addEventListener('mouseenter',function(){f.style.transform='translateY(0%)'});t.addEventListener('mouseleave',function(){f.style.transform='translateY(-110%)';if(i===1){clearTimeout(t.w);t.w=setTimeout(function(){f.style.transform='translateY(0%)'},4000)}});
t.addEventListener('click',function(){T.forEach(function(x,k){x.disabled=k===i;S[k].hidden=k!==i})})});</script>`;
const b = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(PAGE); await sleep(300);
    const r = await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const fills = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].filter((t) => !t.disabled).map((t) => t.querySelector('i').style.transform)); await ctx.close();
    return { kept: r.states.length, atRest: r.atRest, skipped: r.skipped, fills };
  };
  const on = await run(), off = await run('controlsAtRest');
  assert.ok(on.atRest >= 1, 'leftovers are found: ' + JSON.stringify(on));
  assert.ok(on.fills.every((t) => !/\(0%\)/.test(t)), 'no tab is left with its fill in: ' + JSON.stringify(on));
  assert.ok(off.fills.some((t) => /\(0%\)/.test(t)), 'the rule off: one is, as before: ' + JSON.stringify(off));
  console.log('acts at rest: ok');
} finally { await b.close(); }
