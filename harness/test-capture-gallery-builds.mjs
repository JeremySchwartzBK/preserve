// A gallery that builds its pages as it goes: Elfsight's Instagram feed fetches six more posts at each press of "next"
// and keeps them. The recorder used to give up on it ("adds or removes elements as it moves") and leave it on the
// page its own presses had reached, so Antonis' copy rested on the wrong posts and its arrows did nothing (first
// Webflow round, 2026-12-10). Now a few pages are built, the gallery is walked back to its start and recorded from
// there with them in place. Every platform but Squarespace.
// Usage: node test-capture-gallery-builds.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'webflow';
const { recordGalleries } = await import('./capture.mjs');

const html = `<!doctype html><body style="margin:0;font:16px sans-serif"><div style="height:150px"></div>
<div class="feed-posts-slider" style="position:relative;width:600px;height:200px;overflow:hidden">
<div class="feed-posts-slider-inner" style="display:flex;width:600px;height:200px;transform:translate3d(0%,0px,0px);transition:transform 150ms">
<div class="view" style="flex:0 0 100%"><img alt="" width="200" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><img alt="" width="200" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><p>page 0</p></div></div>
<button class="feed-posts-slider-prev" aria-label="Previous" style="position:absolute;left:0;top:80px;width:40px;height:40px"></button>
<button class="feed-posts-slider-next" aria-label="Next" style="position:absolute;right:0;top:80px;width:40px;height:40px"></button>
</div><div style="height:900px"></div><script>
var i = 0, inner = document.querySelector('.feed-posts-slider-inner');
function show() { inner.style.transform = 'translate3d(' + (-100 * i) + '%,0px,0px)'; [].forEach.call(inner.children, function (v, k) { if (k === i) v.removeAttribute('inert'); else v.setAttribute('inert', ''); }); }
document.querySelector('.feed-posts-slider-next').onclick = function () { i++; if (!inner.children[i]) { var v = document.createElement('div'); v.className = 'view'; v.style.flex = '0 0 100%'; v.innerHTML = '<img alt="" width="200" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><img alt="" width="200" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><p>page ' + i + '</p>'; inner.appendChild(v); } show(); };
document.querySelector('.feed-posts-slider-prev').onclick = function () { if (i > 0) i--; show(); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 2500, maxSteps: 20, maxMs: 40000 });
const g = Array.isArray(out) && out.find((r) => r.id !== undefined);
assert.ok(g, 'the feed is recorded: ' + JSON.stringify(out));
assert.equal(g.stop, 'more pages would be built', 'the recording ends where another page would be built');
assert.ok(g.steps >= 4, `the pages built are its steps (${g.steps})`);
const rest = await page.evaluate(() => { const s = document.querySelector('.feed-posts-slider-inner'); return { tf: s.style.transform, pages: s.children.length, marked: !!document.querySelector('.feed-posts-slider[data-pv-gal]') }; });
assert.match(rest.tf, /translate3d\(0%/, 'it rests on its first page: ' + rest.tf);
assert.ok(rest.pages >= 4 && rest.marked, 'the built pages stay for the copy, and the gallery is marked: ' + JSON.stringify(rest));
await browser.close();
console.log('capture-gallery-builds: ok');
