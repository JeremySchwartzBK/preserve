// A box that listens for presses on parts it names (jQuery's $(box).on('click', '.prev, .next', fn)) has those parts
// pressed by the press recorder (interact.mjs), however plainly they are drawn. archtober.org's tabs have an arrow
// each way, a plain block with a drawing in it and no pointer hand, wired that way: only the box was a candidate, a
// press in its middle hit neither, and the arrows did nothing in the copy (fourth Webflow clean test, 2026-12-26).
// A name that fits many parts (a list's rows) is left alone. PRESERVE_OFF=pressNamedInBox
// Usage: node test-acts-named-in-box.mjs   (needs Playwright's Chromium)
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

// (A stand-in for jQuery's own record of what it listens for: jQuery._data(box, 'events').click[i].selector.)
const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .wrap{position:relative;width:900px;height:320px;margin:40px;background:#eee}
.pane{display:none;position:absolute;left:0;top:0;width:800px;height:320px} .pane.on{display:block} .p1{background:#268} .p2{background:#a52}
.prev,.next{position:absolute;right:40px;width:24px;height:24px} .next{width:0} .prev{top:200px} .next{top:260px} .prev i,.next i{display:block;width:24px;height:24px;background:#222}
.rows{margin:40px} .row{height:30px;background:#ddd;margin:4px 0}
</style></head><body>
<div class="wrap"><div class="pane p1 on">One</div><div class="pane p2">Two</div><div class="prev"><i></i></div><div class="next"><i></i></div></div>
<div class="rows">${'<div class="row">row</div>'.repeat(12)}</div>
<div style="height:600px"></div>
<script>
var box = document.querySelector('.wrap'), rows = document.querySelector('.rows'), ev = new Map();
function on(el, sel, fn) { el.addEventListener('click', function (e) { var t = e.target.closest(sel); if (t && el.contains(t)) fn.call(t, e); }); ev.set(el, { click: [{ selector: sel }] }); }
on(box, '.prev, .next', function () { var p = [].slice.call(box.querySelectorAll('.pane')), i = p.findIndex(function (x) { return x.classList.contains('on'); }); p[i].classList.remove('on'); p[(i + 1) % 2].classList.add('on'); });
on(rows, '.row', function () { this.style.background = '#c33'; });
window.jQuery = { _data: function (el) { return ev.get(el); } };
</script></body></html>`;

const browser = await launch();
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'pressNamedInBox'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  await ctx.close(); return { rec, named: rec.states.filter((s) => /^(div\.(prev|next)|i\.)/.test(s.what)) };
};
try {
  const on = await record(false);
  // (Both arrows do the same here, so they share one state as its two triggers.)
  assert.equal(on.named.reduce((n, s) => n + s.triggers, 0), 2, 'both arrows are pressed and kept, the one 0 wide through its drawing: ' + JSON.stringify(on.rec.states.map((s) => [s.what, s.triggers])) + ' ' + JSON.stringify(on.rec.skipped));
  assert.ok(on.named.every((s) => s.u.again), 'each is undone by a second press');
  assert.ok(on.rec.candidates <= 4, 'the twelve rows the other box names are not tried one by one: ' + on.rec.candidates);
  const off = await record(true);
  assert.equal(off.named.length, 0, 'switched off: the arrows are not tried: ' + JSON.stringify(off.rec.states.map((s) => s.what)));
  console.log('ok: parts a listening box names are pressed');
} finally { await browser.close(); }
process.exit(0);
