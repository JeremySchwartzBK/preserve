// Going back to the first slide writes only what differs. A part that is one of the site's own components starts
// over when it is taken out of the page and put back: SoccerMaxx's hero pictures each sit in an "animate-element"
// that sets itself to its not-yet-shown size (scale 1.3) on being placed and zooms out when its slide is shown. Our
// recorder put every slide back in its place though none had moved, and the page was saved with the first picture
// a third too large (27% of the first screen).
// (Shopify working set, 2026-12-25).
// Usage: node test-gallery-home-differs.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const N = 4;
const SITE = `<script id="site">
customElements.define('zoom-el', class extends HTMLElement { connectedCallback() { this.style.transform = 'scale(1.3)'; } });
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide'));
function zoom(e, now) { var z = e.querySelector('zoom-el'); if (now) { z.style.transform = 'scale(1)'; return; } z.style.transform = 'scale(1.3)'; z.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 900, fill: 'forwards' }).finished.then(function (a) { z.style.transform = 'scale(1)'; a.cancel(); }); }
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { e.className = 'slide' + (j === i ? ' sqs-active-slide' : ''); e.style.opacity = j === i ? '1' : '0'; }); zoom(sl[i]); }
document.querySelector('[data-next]').onclick = function () { show(i + 1); };
document.querySelector('[data-previous]').onclick = function () { show(i - 1); };
zoom(sl[0], 1);
</script>`;
const html = `<!doctype html><body style="margin:0"><div id="block-hero" class="sqs-block" style="position:relative;width:900px">
<div class="sqs-gallery-container" style="position:relative;width:900px;height:400px;overflow:hidden">
${Array.from({ length: N }, (_, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;opacity:${j ? 0 : 1}"><zoom-el style="display:block;width:900px;height:400px;background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10"></zoom-el></div>`).join('\n')}
<button data-previous style="position:absolute;left:0;bottom:0;z-index:2">Prev</button><button data-next style="position:absolute;right:0;bottom:0;z-index:2">Next</button>
</div></div>${SITE}</body>`;

const b = await launch();
try {
  const run = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
    await page.setContent(html); await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 12, maxMs: 40000 });
    await page.waitForTimeout(300);
    const first = await page.evaluate(() => document.querySelector('.slide zoom-el').style.transform);
    const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
    const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
    await c.setContent(copy); await c.waitForTimeout(300);
    await c.click('[data-next]'); await c.waitForTimeout(1500);
    const second = await c.evaluate(() => { const s = document.querySelectorAll('.slide')[1]; return [s.classList.contains('sqs-active-slide'), getComputedStyle(s.querySelector('zoom-el')).transform]; });
    await page.close(); await c.close();
    return { out, first, second };
  };
  const on = await run('');
  assert.ok(on.out.find((r) => r.steps), 'the slideshow is recorded: ' + JSON.stringify(on.out));
  assert.equal(on.first, 'scale(1)', 'the first picture is saved at rest, not at its not-yet-shown size');
  assert.deepEqual(on.second, [true, 'matrix(1, 0, 0, 1, 0, 0)'], 'the second slide in the copy is at rest too');
  const offHome = await run('homeOnlyDiffers');
  assert.equal(offHome.first, 'scale(1.3)', 'with the rule off the first picture is saved enlarged, as before');

  // Its dots are thrown away and drawn again while it is recorded (a carousel library does so when the window's width
  // changes): the page is saved with the new row, not with the old one put back beside it (DLG International Trading,
  // 2026-12-28).
  const dots = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
    await page.setContent(html.replace('</div></div><script', `<p id="dots" style="position:absolute;bottom:0;left:300px;margin:0"></p></div></div><script`).replace('</script></body>', `
      function draw() { var d = document.getElementById('dots'); [].slice.call(d.children).forEach(function (x) { x.remove(); }); for (var j = 0; j < ${N}; j++) { var u = document.createElement('u'); u.textContent = j + 1; u.style.cssText = 'display:inline-block;width:12px;height:12px'; d.appendChild(u); } mark(); }
      function mark() { [].slice.call(document.getElementById('dots').children).forEach(function (u, j) { u.className = j === i ? 'dot on' : 'dot'; }); }
      var was = show, turns = 0; show = function (k) { was(k); if (++turns === 4) draw(); else mark(); }; draw();
</script></body>`));
    await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 12, maxMs: 40000 });
    assert.ok(out.find((r) => r.steps), 'recorded: ' + JSON.stringify(out));
    const n = await page.evaluate(() => [document.querySelectorAll('#dots u').length, document.querySelectorAll('#dots u.on').length, turns >= 4]); await page.close(); return n;
  };
  assert.deepEqual(await dots(''), [N, 1, true], 'one row of dots, one of them current');
  assert.notEqual((await dots('homeRedrawn'))[0], N, 'with the rule off the old dots are put back beside the new ones');
} finally { await b.close(); }
console.log('gallery home differs: ok');
