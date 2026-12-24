// A press that sets going a film nobody could see before it (in a window or slide not showing) is noted (data-pv-fplay) so that the copy's player starts
// that film when the press's window opens. A press that is left out has no window in the copy, and the film it
// noted stood still for good: Gensler's phone hero, whose arrow presses were left out, kept two of its slide films
// waiting so (custom-built sites, round 6, 2026-12-24). Now only a kept press leaves the note. With
// PRESERVE_OFF=fplayKeptOnly the left-out press's note stays, as before. Usage: node test-acts-fplay-kept-only.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = process.env.PRESERVE_PLATFORM || 'any';
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}button{display:block;margin:10px;padding:10px}.gap{height:1400px}</style></head>
<body><button class="nudge" aria-label="Next">Next</button><div class="gap"></div><div class="slide" style="opacity:0"><video id="far" muted playsinline style="width:300px;height:150px;background:#000"></video></div>
<script>var v=document.getElementById('far'),fake=true;Object.defineProperty(v,'paused',{get:function(){return fake}});v.play=function(){fake=false;return Promise.resolve()};v.pause=function(){fake=true};
document.querySelector('.nudge').addEventListener('click',function(){fake=!fake});</script></body></html>`;

const browser = await launch();
const run = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  const out = { kept: (rec.states || []).map((s) => s.what), noted: await page.evaluate(() => document.getElementById('far').hasAttribute('data-pv-fplay')) };
  await ctx.close(); return out;
};
const on = await run();
assert.deepEqual(on.kept, [], 'the press that changes nothing to be seen is left out: ' + JSON.stringify(on));
assert.equal(on.noted, false, 'and leaves no note on the film it set going, so the copy plays that film as before');
process.env.PRESERVE_OFF = 'fplayKeptOnly';
const off = await run();
assert.equal(off.noted, true, 'with the switch off the note stays (the test sees what it means to): ' + JSON.stringify(off));
delete process.env.PRESERVE_OFF;
await browser.close();
console.log('acts fplay kept only: ok');
