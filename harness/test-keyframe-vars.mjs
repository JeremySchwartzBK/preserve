// A distance the site's script works out from the window and hands to an animation as a custom property (a timeline
// that slides sideways): the copy follows it at any window width, where it used the capture width's everywhere.
// capture.mjs widthSizes + own-css.mjs; PRESERVE_OFF=keyframeVars.
// Usage: node test-keyframe-vars.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { widthSizes } from './capture.mjs';
import { WIDTH_SIZES_SCRIPT } from './build.mjs';
import { ownCss } from './own-css.mjs';

const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}#view{overflow:hidden}
@keyframes slide{from{transform:translateX(0)}to{transform:translateX(calc(-1 * var(--far, 0px)))}}
#row{display:flex;width:6000px;animation:slide 10s linear -5s paused both}#row div{width:280px;height:200px;margin:10px;background:#486;flex:none}</style></head><body>
<section id="tl"><div id="view"><div id="row">${'<div></div>'.repeat(20)}</div></div></section><p id="still">Words</p><script>
function lay(){var w=document.documentElement.clientWidth;document.getElementById('tl').style.setProperty('--far',(6000-w)+'px');document.getElementById('still').style.setProperty('--wide',w+'px')}
lay();addEventListener('resize',lay)</script></body></html>`;
const b = await launch();
const at = (p) => p.evaluate(() => Math.round(document.getElementById('row').getBoundingClientRect().left));
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const live = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await live.goto('https://site.test/'); await sleep(200); await widthSizes(live, 'desktop');
  // As build.mjs does: custom properties leave the table of sizes and wait under their own name.
  const page = '<!doctype html>' + await live.evaluate((script) => {
    document.querySelectorAll('script').forEach((s) => s.remove());
    for (const e of document.querySelectorAll('[data-pv-ws]')) { const T = JSON.parse(e.getAttribute('data-pv-ws')); if (Object.keys(T).some((k) => k.startsWith('--'))) { e.setAttribute('data-pv-wsv', JSON.stringify(T)); e.removeAttribute('data-pv-ws'); } }
    return document.documentElement.outerHTML.replace('</body>', script + '</body>'); }, WIDTH_SIZES_SCRIPT);
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvkfv-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const rep = (await ownCss(stage)).layouts.desktop; assert.ok(!rep.error, rep.error);
  const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
  const copy = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await copy.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await copy.goto('https://copy.test/');
  const d = {}; for (const w of [1440, 1024, 1700]) { await live.setViewportSize({ width: w, height: 900 }); await copy.setViewportSize({ width: w, height: 900 }); await sleep(250); d[w] = [await at(live), await at(copy)]; }
  await live.close(); await copy.close();
  return { d, html };
};
try {
  const on = await run();
  for (const w in on.d) assert.ok(Math.abs(on.d[w][0] - on.d[w][1]) <= 1, `at ${w} the row stands where the live one does: ${on.d[w]}`);
  assert.ok(!/data-pv-wsv/.test(on.html), 'nothing is left waiting');
  assert.ok(!/id="still"[^>]*data-pv-ws/.test(on.html), 'a custom property no animation reads gets no table');
  const off = await run('keyframeVars');
  assert.ok(Math.abs(off.d[1024][0] - off.d[1024][1]) > 100, `the rule off: the capture width's distance everywhere (${off.d[1024]})`);
  console.log('keyframe vars ok');
} finally { await b.close(); }
