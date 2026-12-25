// The class names the copy's own styles are written under never collide with a class the page already uses. The
// site's own classes stay on its parts, so a rule written under one of them dresses every part that carries it: Art
// Explora has a class "z5" of its own on a call-to-action button, the copy's fifth shared look went to another part,
// and the button took that part's rules (20 px wide, pushed to the window's edge; Webflow working set, 2026-12-23).
// Usage: node test-own-css-names-free.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { ownCss } from './own-css.mjs';

// Seven different looks before the button, so the names z0 to z6 and more are handed out; the button and a heading
// carry classes of the site's own that look just like ours.
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.a{width:20px;height:0;position:absolute;left:50%}.b{color:#a00;padding:3px}.c{color:#0a0;padding:5px}.d{color:#00a;padding:7px}.e{margin:9px}.f{margin:11px}.g{margin:13px}
.z5{position:relative;z-index:5}.z2{z-index:2;position:relative}.btn{display:inline-block;width:185px;height:50px;background:#fe0}
.row{position:relative;height:80px}</style></head><body>
<div class="row"><i class="a"></i></div><p class="b">One</p><p class="c">Two</p><p class="d">Three</p><p class="e">Four</p><p class="f">Five</p><p class="g">Six</p>
<h2 class="z2">Heading</h2><div class="holder"><div class="btn z5">Go</div></div>
</body></html>`;
const run = async (off) => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocn-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  if (off) process.env.PRESERVE_OFF = 'ownNamesFree'; else delete process.env.PRESERVE_OFF;
  const r = await ownCss(stage);
  for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
  const css = (html.match(/<style id="pv-css">([\s\S]*?)<\/style>/) || [])[1] || '';
  const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.setContent(html);
  const box = await p.evaluate(() => { const r = document.querySelector('.btn').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.height)]; });
  await b.close(); fs.rmSync(stage, { recursive: true, force: true });
  return { css, html, box };
};
const on = await run(false);
assert.ok(!/^\.z5[{:.> ,]/m.test(on.css) && !/^\.z2[{:.> ,]/m.test(on.css), 'no rule is written under a name the page uses: ' + on.css.split('\n').filter((x) => /^\.z[25]\b/.test(x)).join(' / '));
assert.ok(/class="btn z5 z[0-9a-z]+/.test(on.html), 'the site\'s own class stays on its part: ' + (on.html.match(/<div class="btn[^"]*"/) || [])[0]);
assert.deepEqual(on.box, [0, 185, 50], 'the button stands as it did');
const off = await run(true);
assert.ok(/^\.z5[{:.> ,]/m.test(off.css) || /^\.z2[{:.> ,]/m.test(off.css), 'with the switch off, as before: a rule under the page\'s own name');
console.log('ok: own styles pass over class names the page already uses');
