// A heading whose size the site writes on it as its own custom property, a new value at each width (Framer:
// "--framer-font-size: 92px" at 1440, 80px at 1024). Custom properties are left out of the width tour, so the copy
// kept the capture width's size at every width (Billow's headline at 1024, 11.6% of the first screen). Now the size,
// line height and letter spacing such a property gives are read as written values (capture.mjs widthSizes,
// PRESERVE_OFF=widthTextVars) and the copy writes them at each width (build.mjs WIDTH_SIZES_SCRIPT).
// Usage: node test-width-text-vars.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');
const { WIDTH_SIZES_SCRIPT } = await import('./build.mjs');

const live = `<!doctype html><style>body{margin:0}h1{font-size:var(--t-font-size);line-height:1.05em;margin:0}</style>
<h1 id="h" style="--t-font-size:92px">From Lead To Paid.<span id="s">All In One Place.</span></h1><p id="p">Words.</p>
<script>function fit(){document.getElementById('h').style.setProperty('--t-font-size',innerWidth>=1200?'92px':'80px')}fit();addEventListener('resize',fit)</script>`;
const browser = await launch();
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'widthTextVars'; else delete process.env.PRESERVE_OFF;
  const p = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  await p.setContent(live); await sleep(200);
  await widthSizes(p, 'desktop');
  // The copy: no site script, and our stylesheet step has worked the property into its rule at the capture width.
  const saved = await p.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); document.querySelector('style').textContent = 'body{margin:0}h1{font-size:92px;line-height:1.05em;margin:0}'; const h = document.getElementById('h'); h.style.removeProperty('--t-font-size'); return '<!doctype html>' + document.documentElement.outerHTML; });
  await p.close();
  const c = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  await c.setContent(saved.replace('</body>', WIDTH_SIZES_SCRIPT + '</body>')); await sleep(300);
  const r = await c.evaluate(() => ({ h: getComputedStyle(document.getElementById('h')).fontSize, s: getComputedStyle(document.getElementById('s')).fontSize, ws: !!document.getElementById('h').getAttribute('data-pv-ws') }));
  await c.setViewportSize({ width: 1440, height: 800 }); await sleep(300);
  r.wide = await c.evaluate(() => getComputedStyle(document.getElementById('h')).fontSize);
  await c.close(); return r;
};
try {
  const on = await run(false);
  assert.deepEqual([on.h, on.s, on.wide], ['80px', '80px', '92px'], 'the heading and what is inside it take the size of each width: ' + JSON.stringify(on));
  const off = await run(true);
  assert.equal(off.h, '92px', 'switched off, the capture width size stays everywhere');
  console.log('width text vars: ok');
} finally { await browser.close(); }
process.exit(0);
