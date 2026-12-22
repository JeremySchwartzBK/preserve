// The size check at other widths leaves a drawing that an animation player keeps redrawing (lottie.mjs) out of its
// comparisons: the player's code moves it, so each picture catches another frame. Advalo's first screen is half such
// a drawing: two pictures of the live page were 12 to 17% apart, the copy, which plays the same file, 25% from live
// at 1024 wide, and that alone held it (Webflow, 2026-12-22). Its place and size still count, an ordinary drawing is
// compared as before, and so is everything around it. PRESERVE_OFF=widthsDrawn restores the old reading.
// Usage: node test-resize-drawn-animation.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFile } from 'node:child_process';
import { serve } from './gate.mjs';
import { resizeCheck } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rda-'));
// The drawing is at another frame in each page: bars of another colour and width.
const page = (colour, step, mark, below = '#48f') => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff}
.hero{height:500px}.hero svg{display:block;width:100%;height:500px}</style>
<div class="hero"><svg viewBox="0 0 100 50" preserveAspectRatio="none"><g${mark ? ' id="__lottie_element_2"' : ''}>${Array.from({ length: 10 }, (_, i) => `<rect x="${i * 10}" y="0" width="${step}" height="50" fill="${colour}"/>`).join('')}</g></svg></div>
<section style="background:${below};height:400px"></section>`;
const put = (name, html) => { fs.mkdirSync(path.join(dir, name), { recursive: true }); for (const f of ['index', 'desktop', 'mobile']) fs.writeFileSync(path.join(dir, name, f + '.html'), html); };
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const run = async (live, copy) => (await resizeCheck(`${base}/${live}/index.html`, `${base}/${copy}`, path.join(dir, `out-${live}-${copy}`), { widths: { desktop: [1024] } })).desktop[0];

put('live', page('#135', 3, true)); put('copy', page('#9be', 8, true));
const played = await run('live', 'copy');
assert.ok(played.firstScreen.pct < 3 && played.drawnLeftOut === 1 && !played.slideshowsLeftOut, `a player's drawing at another frame is left out: ${JSON.stringify(played)}`.slice(0, 400));
assert.ok(played.resized.pct < 1, 'and the copy against itself resized');

// An ordinary drawing that differs is still a difference.
put('live2', page('#135', 3, false)); put('copy2', page('#9be', 8, false));
const plain = await run('live2', 'copy2');
assert.ok(plain.firstScreen.pct > 20 && !plain.drawnLeftOut, `an ordinary drawing is compared as before: ${JSON.stringify(plain.firstScreen)}`);

// What surrounds the drawing still counts.
put('copy3', page('#9be', 8, true, '#e33'));
const around = await run('live', 'copy3');
assert.ok(around.fullPage.pct > 10, `the page around the drawing is compared as before: ${JSON.stringify(around.fullPage)}`);
srv.close();

// With the rule off the old reading comes back.
if (!process.env.PV_T_CHILD) {
  const out = await new Promise((res) => execFile(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, PV_T_CHILD: '1', PRESERVE_OFF: 'widthsDrawn' } }, (e, so, se) => res(String(se) + String(so))));
  assert.ok(/a player's drawing at another frame is left out/.test(out), `with PRESERVE_OFF=widthsDrawn the first check fails: ${out.slice(0, 300)}`);
}
console.log('resize drawn animation: ok');
process.exit(0);
