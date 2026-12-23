// A real button inside a part tied to the scroll is still a press. aeoconf.com's sessions are cards in a row that
// slides sideways as the page scrolls; each card is a button that opens a window. Everything inside a scroll-tied
// part was left out of the presses, so no card opened anything in the copy (first never-seen Webflow round,
// 2026-12-22). A button whose press restyles the scroll-tied part itself is still left to that part's own stand-in.
// Usage: node test-acts-in-scroll-tied.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#row{display:flex;gap:20px;height:300px;padding:20px;background:#eee}#row.tall{height:340px;background:#dde}
.card{width:240px;height:200px;background:#246;color:#fff;border:0}
#win{display:none;position:fixed;left:15%;top:15%;width:70%;height:70%;background:#fff;border:2px solid #000;z-index:5}#win.open{display:block}
</style></head><body><div style="height:80px"></div>
<div id="row" data-pv-scroll='[[0,"matrix(1, 0, 0, 1, 0, 0)",1],[400,"matrix(1, 0, 0, 1, -300, 0)",1]]'>
<button class="card" id="open">Session one<br>watch now</button><button class="card" id="grow">Make the row taller</button><div class="card" id="plain">Not a button</div></div>
<div id="head" style="height:60px;background:#ccc" data-pv-scroll='[[0,"none",1,0,60],[200,"none",1,0,40]]' data-pv-scroll-w="hpx"><button id="menu">Menu</button><span id="find" data-pv-scroll='[[0,"none",0],[200,"none",1]]'>Find</span></div><div id="nav" style="display:none;height:200px;background:#fd8">Rings, chains</div>
<div id="win"><button id="shut">Close</button> The session</div>
<script>
document.getElementById('open').addEventListener('click', function () { document.getElementById('win').classList.add('open'); });
document.getElementById('shut').addEventListener('click', function () { document.getElementById('win').classList.remove('open'); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') document.getElementById('win').classList.remove('open'); });
document.getElementById('grow').addEventListener('click', function () { document.getElementById('row').classList.toggle('tall'); });
document.getElementById('menu').addEventListener('click', function () { var n = document.getElementById('nav'), on = n.style.display === 'none'; n.style.display = on ? 'block' : 'none'; document.getElementById('head').style.height = on ? '61px' : '60px'; document.getElementById('find').classList.toggle('shown', on); });
document.getElementById('plain').addEventListener('click', function () { document.getElementById('win').classList.add('open'); });
</script></body></html>`;

const run = async (off, other) => {
  if (off) process.env.PRESERVE_OFF = 'pressInScrollTied'; else if (other) process.env.PRESERVE_OFF = other; else delete process.env.PRESERVE_OFF;
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    const got = await page.evaluate(() => Object.fromEntries(['open', 'grow', 'plain', 'menu'].map((i) => [i, document.getElementById(i).hasAttribute('data-pv-at')])));
    return { rec, got };
  } finally { await browser.close(); }
};
const on = await run(false);
assert.ok(on.got.open, 'the card that opens a window is recorded: ' + JSON.stringify(on.rec));
assert.equal(on.got.grow, false, 'a button that restyles the scroll-tied part is left to that part: ' + JSON.stringify(on.rec));
assert.ok(on.rec.skipped['changes a part tied to the scroll'] >= 1, 'and the reason is given: ' + JSON.stringify(on.rec.skipped));
assert.equal(on.got.plain, false, 'what is not a real button inside the part stays out, as before');
// A menu button in a header that follows the scroll, whose code writes the header's height again as the menu opens
// (Primitive Skate's phone menu, 2026-12-23): kept, the height left to the scroll's stand-in.
assert.ok(on.got.menu, 'a press that only rewrites the style of the scroll-tied part it sits in is kept: ' + JSON.stringify(on.rec));
process.env.PRESERVE_OFF = 'tiedStyleAside';
const before = await run(false, 'tiedStyleAside');
assert.equal(before.got.menu, false, 'without the rule it is thrown out (the old behaviour): ' + JSON.stringify(before.rec.skipped));
const off = await run(true);
assert.equal(off.got.open, false, 'with the rule off nothing inside the part is pressed, as before');
console.log('acts in scroll-tied part: ok');
process.exit(0);
