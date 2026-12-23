// The scroll check looks at a section that changed once more with the page scrolled back. What plays with the scroll
// looks as it did again; what changes by itself, slower than the half-second "idle" look catches, does not, and is not
// "an effect that plays as you scroll": a row of photos that slides on every three seconds changed between the two
// pictures on the live page in about half of all looks, and three copies of one site were held for it in one evening,
// each right (2026-12-22). Made-up page: one section whose stripes follow the scroll (goes back), and one whose
// picture changes once and stays changed (does not go back; here the change is started by the scroll so that the test
// does not depend on timing). A copy where neither changes loses only the first.
// With PRESERVE_OFF=scrollBack both are reported, as before.
// Usage: node test-behavior-scroll-back.mjs   (needs Playwright's Chromium)
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior } from './behavior.mjs';

const page = (live) => `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}section{height:900px;background:#fff;overflow:hidden}
#follow .stripes{height:900px;background:repeating-linear-gradient(0deg,#27c 0 90px,#fff 90px 180px)}
#once .pic{height:900px;background:repeating-linear-gradient(90deg,#c72 0 200px,#fff 200px 400px)}
#once.later .pic{background:repeating-linear-gradient(90deg,#fff 0 200px,#2a6 200px 400px)}</style>
<section data-section-id="a1"></section>
<section data-section-id="follow" id="follow"><div class="stripes"></div></section>
<section data-section-id="a3"></section>
<section data-section-id="once" id="once"><div class="pic"></div></section>
<section data-section-id="a5"></section>
${live ? `<script>
var f = document.querySelector('#follow .stripes'), o = document.getElementById('once'), prev = scrollY;
// (The step the check itself takes while it looks at this section: from a tenth of a window above it, a quarter of a window on.)
var Y1 = Math.round(2700 - innerHeight * 0.1), D = Math.round(innerHeight * 0.25);
addEventListener('scroll', function () {
  f.style.transform = 'translateY(' + Math.round((scrollY - 900) * 0.4) + 'px)';
  // Between the check's two pictures of this section its picture changes for good.
  if (Math.abs(prev - Y1) <= 1 && Math.abs(scrollY - (Y1 + D)) <= 1) o.classList.add('later');
  prev = scrollY;
}, { passive: true });
</script>` : ''}`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(!q.url.startsWith('/copy'))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const live = await probeBehavior(b, `${base}/`, 'desktop');
  const copy = await probeBehavior(b, `${base}/copy`, 'desktop', { isCopy: true });
  const f = live.scroll['section:follow'], o = live.scroll['section:once'];
  assert.ok(f && f.scrolled >= 0.2 && f.back < f.scrolled / 2, `what follows the scroll changes and goes back: ${JSON.stringify(live.scroll)} ${live.error || ''}`);
  assert.ok(o && o.scrolled >= 0.2 && o.back >= o.scrolled / 2, `what changes for good does not go back: ${JSON.stringify(live.scroll)}`);
  const lost = (compareBehavior(live, copy, 'desktop')['scroll-effect-lost'] || []).map((x) => x.at.blockId);
  assert.deepEqual(lost, ['section:follow'], `only the scroll effect is reported lost: ${JSON.stringify(lost)}`);

  process.env.PRESERVE_OFF = 'scrollBack';
  const was = await probeBehavior(b, `${base}/`, 'desktop'); delete process.env.PRESERVE_OFF;
  const lostWas = (compareBehavior(was, copy, 'desktop')['scroll-effect-lost'] || []).map((x) => x.at.blockId).sort();
  assert.deepEqual(lostWas, ['section:follow', 'section:once'], `without the rule both are: ${JSON.stringify(lostWas)} ${JSON.stringify(was.scroll)}`);
  console.log('behavior scroll back: ok');
} finally { await b.close(); srv.close(); }
process.exit(0);
