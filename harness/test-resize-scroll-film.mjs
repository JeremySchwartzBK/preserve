// The size check at other widths leaves video out of both pictures, because a playing video differs from itself. A
// film the copy sets by the scroll place and never plays (capture.mjs scrollFilms, build.mjs SFILM_SCRIPT) stands in
// for a drawing the live page shows, so it has to stay in the picture: mobilitylab.ch's map hero read as blank in the
// copy and 12% of the first screen differed (Webflow held-back set, 2026-12-26). Any other video is still left out.
// PRESERVE_OFF=scrollFilmSeen
// Usage: node test-resize-scroll-film.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from './gate.mjs';
import { resizeCheck } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rsf-'));
const green = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='8' height='8' fill='%233a6'/%3E%3C/svg%3E";
const red = green.replace('%233a6', '%23c22');
const page = (hero, other) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff;font:20px sans-serif}
.hero{height:600px}.hero>*{display:block;width:100%;height:600px;object-fit:fill}.other{height:300px}.other>*{display:block;width:100%;height:300px;object-fit:fill}</style>
<div class="hero">${hero}</div><div style="height:200px"></div><div class="other">${other}</div><div style="height:400px;background:#48f"></div>`;
fs.mkdirSync(path.join(dir, 'live')); fs.mkdirSync(path.join(dir, 'c'));
// Live: a drawing fills the hero; nothing where the copy has an ordinary video.
fs.writeFileSync(path.join(dir, 'live', 'index.html'), page('<canvas style="background:#3a6"></canvas>', ''));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, 'c', l + '.html'), page(`<video muted playsinline poster="${green}" data-pv-canvas="1" data-pv-sfilm='{"n":16,"a":"0"}'></video>`, `<video muted playsinline poster="${red}"></video>`));
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const run = async (off) => { if (off) process.env.PRESERVE_OFF = 'scrollFilmSeen'; else delete process.env.PRESERVE_OFF;
  return (await resizeCheck(`${base}/live/index.html`, `${base}/c`, path.join(dir, off ? 'out0' : 'out'), { widths: { desktop: [1024] } })).desktop[0]; };
const r = await run(false), r0 = await run(true);
srv.close();
assert.ok(r.firstScreen.pct < 3 && r.fullPage.pct < 3, `the scroll film is in the picture and the other video is not: ${JSON.stringify([r.firstScreen, r.fullPage])}`);
assert.ok(r0.firstScreen.pct > 30, `with the rule off the film is left out and the hero reads as blank: ${JSON.stringify(r0.firstScreen)}`);
console.log('ok: a film set by the scroll stays in the width comparison, other video is left out');
process.exit(0);
