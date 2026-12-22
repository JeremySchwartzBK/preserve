// A small hover effect that ends looking as it began is kept. A link's arrow slides out as its twin slides in, set by
// page-wide script (a site builder's interactions): once settled the link looks as before, and what moved is a
// sliver of the window, so zalcore.com's "Learn More" links and Fondation Rilke's arrows read as "nothing visible
// changed" and stood still in the copy (Webflow baseline, 2026-12-21). One look part way through, measured against
// the link itself, keeps them. A hover whose script changes nothing a visitor can see is still left out, and with
// PRESERVE_OFF=hoverPassing the old measure applies. Usage: node test-hover-small.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.row{display:flex;gap:80px;padding:200px 60px}.lk{display:inline-flex;align-items:center;gap:8px;width:130px;height:26px;color:#408;text-decoration:none}
.wrap{position:relative;display:inline-block;width:20px;height:12px;overflow:hidden}.ar{position:absolute;left:0;top:0;width:12px;height:12px;background:#408;transition:transform .3s linear}.ar.behind{left:-20px}
</style></head><body>
<div class="row"><a class="lk" id="l1" href="/more">Learn More <span class="wrap"><span class="ar"></span><span class="ar behind"></span></span></a>
<a class="lk" id="l2" href="/other">Quiet link <span class="wrap"><span class="ar"></span></span></a></div>
<script>
document.addEventListener('mouseover', function (e) { var c = e.target.closest && e.target.closest('.lk'); if (!c || c.contains(e.relatedTarget)) return;
  if (c.id === 'l1') c.querySelectorAll('.ar').forEach(function (a) { a.style.transform = 'translate3d(20px,0,0)'; }); else c.setAttribute('data-seen', '1'); });
document.addEventListener('mouseout', function (e) { var c = e.target.closest && e.target.closest('.lk'); if (!c || c.contains(e.relatedTarget)) return;
  if (c.id === 'l1') c.querySelectorAll('.ar').forEach(function (a) { a.style.transform = ''; }); else c.removeAttribute('data-seen'); });
</script></body></html>`;

const browser = await launch();
try {
  const run = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    const got = await page.evaluate(() => ({ l1: !!document.querySelector('#l1 .ar[data-pv-at]'), l2: !!document.querySelector('#l2[data-pv-at], #l2 [data-pv-at]') }));
    await ctx.close();
    return [got, rec];
  };
  const [got, rec] = await run();
  assert.ok(got.l1, 'the sliding arrow is kept: ' + JSON.stringify(rec));
  assert.equal(got.l2, false, 'a hover that shows nothing is not kept: ' + JSON.stringify(rec));
  process.env.PRESERVE_OFF = 'hoverPassing';
  const [off, recOff] = await run();
  assert.equal(off.l1, false, 'switched off, the old measure applies: ' + JSON.stringify(recOff));
  console.log('hover small: ok');
} finally { await browser.close(); }
process.exit(0);
