// A block pinned to the middle of the screen by its own height: the site's script writes the block's height on it as
// a custom property and a rule reads it ("top: calc(50% - var(--block-height) / 2)"). Our stylesheet works the number
// in at the capture width, so at other widths the block sat off by half of what its height had changed (cause list,
// "sticky block vertical centering", 2026-12-25). capture.mjs markSelfHeight() saves how the offset follows the
// height, and build.mjs SELF_HEIGHT_SCRIPT keeps it in step in the copy.
// Usage: node test-self-height.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { markSelfHeight } from './capture.mjs';
import { SELF_HEIGHT_SCRIPT } from './build.mjs';

const page0 = (rule, script) => `<!doctype html><html><head><style>body{margin:0}.wrap{height:3000px;position:relative}
.pin{position:sticky;width:40vw;margin-left:30vw;padding:4vw 0;background:#246;color:#fff;font:16px/20px sans-serif;${rule}}
.plain{position:sticky;top:40px;height:50px;background:#642}</style></head>
<body><div class="wrap"><div class="plain" style="--tone: 50px"></div><div class="pin" id="pin" style="--block-height: 0px">Pinned</div></div>${script}</body></html>`;
const SITE = page0('top:calc(50% - var(--block-height) / 2)', `<script>(function () { var e = document.getElementById('pin'); function f() { e.style.setProperty('--block-height', e.offsetHeight + 'px'); } f(); addEventListener('resize', f); })();</script>`);

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://site.test/**', (q) => q.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(300);
  const n = await page.evaluate(markSelfHeight);
  assert.equal(n, 1, 'one part is placed by its own height');
  const mark = JSON.parse(await page.evaluate(() => document.getElementById('pin').getAttribute('data-pv-selfh')));
  assert.deepEqual(mark, { v: '--block-height', h: 135, d: { top: -0.5 } }, JSON.stringify(mark));
  assert.equal(await page.evaluate(() => document.querySelector('.plain').hasAttribute('data-pv-selfh')), false, 'a property that only happens to read as the height, with no offset following it, is left');
  assert.equal(await page.evaluate(() => document.getElementById('pin').style.getPropertyValue('--block-height')), '135px', 'the page is left as found');
  // The copy: scripts gone, the rule holding the number worked in at the capture width (as our stylesheet step does).
  const flat = page0('top:calc(50% - 67.5px)', '').replace('style="--block-height: 0px"', `style="--block-height: 135px" data-pv-selfh='${JSON.stringify(mark)}'`);
  let withScript = true;
  await ctx.route('https://copy.test/**', (q) => q.fulfill({ contentType: 'text/html', body: withScript ? flat.replace('</body>', SELF_HEIGHT_SCRIPT + '</body>') : flat }));
  const copy = await ctx.newPage(); await copy.goto('https://copy.test/');
  const top = (pg) => pg.evaluate(() => { scrollTo(0, 600); return Math.round(document.getElementById('pin').getBoundingClientRect().top * 10) / 10; });
  for (const [w, h] of [[1440, 900], [1024, 900], [1728, 1000], [800, 600], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h }); await copy.setViewportSize({ width: w, height: h }); await sleep(250);
    const a = await top(page), b = await top(copy);
    assert.ok(Math.abs(a - b) <= 0.6, `at ${w} by ${h} the pinned block sits where the live one does (live ${a}, copy ${b})`);
  }
  assert.equal(await copy.evaluate(() => document.getElementById('pin').style.getPropertyValue('top')), '', 'back at the capture size nothing of ours is left on the part');
  // Without the script the copy's block is off at another width.
  withScript = false; const bare = await ctx.newPage(); await bare.goto('https://copy.test/');
  await page.setViewportSize({ width: 1024, height: 900 }); await bare.setViewportSize({ width: 1024, height: 900 }); await sleep(250);
  assert.ok(Math.abs(await top(page) - await top(bare)) > 6, 'without it the block sits off at 1024 wide');
  console.log('self height: ok', JSON.stringify(mark));
} finally { await browser.close(); }
process.exit(0);
