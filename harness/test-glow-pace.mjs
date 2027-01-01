// The stand-in for a glow that follows the pointer (build.mjs FOLLOW_SCRIPT) keeps the template's own pace.
// Usage: node test-glow-pace.mjs
import assert from 'node:assert/strict';
import { FOLLOW_SCRIPT } from './build.mjs';
import { launch, sleep } from './lib.mjs';
// In the copy the glow goes to the pointer at the template's pace, and back to where it rests once the pointer has left.
const b = await launch(), q = await b.newPage({ viewport: { width: 1000, height: 700 } });
await q.setContent(`<body style="margin:0"><section style="position:relative;height:300px"><img data-pv-follow='{"c0":"rgb(255,0,0)","c1":"rgb(0,0,255)","r":50,"x":50,"y":50,"s":100}' style="position:absolute;left:0;top:0;width:100%;height:100%"></section>${FOLLOW_SCRIPT}`);
const x = () => q.evaluate(() => { const m = /at ([\d.]+)px/.exec(document.querySelector('section div').style.background); return m ? +m[1] : null; });
await q.mouse.move(900, 100); await q.mouse.move(1000 - 1, 100); await sleep(500);
const soon = await x(); assert.ok(soon > 520 && soon < 850, `half a second on it is on its way: ${soon}`);
await sleep(3000); assert.ok(await x() > 950, 'then it is there: ' + await x());
await q.mouse.move(500, 600); await sleep(1500); assert.ok(await x() > 950, 'it waits two seconds');
await sleep(4500); assert.ok(Math.abs(await x() - 500) < 25, 'and goes back: ' + await x());
await b.close();
console.log('glow pace: ok');
