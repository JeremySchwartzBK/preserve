// A header whose inside changes once the page scrolls: a Framer header turns to its scrolled look by putting a new part
// in at its start, so every part after it sits one place further on. Followed by place, Sully's links were noted as
// taking a drawing's class names and losing their own, and the copy's links fell into a heap over the films once the
// page scrolled (custom-built sites, round 8, 2026-12-24). Each part is now followed as itself (capture.mjs
// headerScroll, PRESERVE_OFF=headerSameParts), and more than twelve changes are kept, so every link turns. The look the
// site writes on the header itself (Framer's pale glass background) is noted too (PRESERVE_OFF=headerScrollStyle), and
// our stand-in writes it from the same depth down.
// Usage: node test-header-scroll-same-parts.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { headerScroll } = await import('./capture.mjs');
const links = ['Product', 'Integrations', 'Cases', 'About', 'Research'].map((t) => `<a class="ln dark">${t}</a>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:4000px}header{position:fixed;top:0;left:0;right:0;height:80px}
.dark{color:rgb(255,255,255)}.light{color:rgb(0,0,0)}</style></head><body><header class="hd v-top" style="background-color: rgba(0, 0, 0, 0)"><nav class="nav">${links}</nav></header>
<script>var on=false;addEventListener('scroll',function(){var s=scrollY>100;if(s===on)return;on=s;var h=document.querySelector('header');
h.classList.toggle('v-top',!s);h.classList.toggle('v-glass',s);h.style.backgroundColor=s?'rgba(255, 255, 255, 0.6)':'rgba(0, 0, 0, 0)';
if(s){var d=document.createElement('div');d.className='svgContainer';h.insertBefore(d,h.firstChild)}else{var x=h.querySelector('.svgContainer');if(x)x.remove()}
document.querySelectorAll('.ln').forEach(function(a){a.classList.toggle('dark',!s);a.classList.toggle('light',s)})})</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const run = async () => { await p.setContent(html); return (await headerScroll(p)).marks; };
  const on = await run();
  const want = ['!v-top@101', 'v-glass@101', '~background-color=rgba(255, 255, 255, 0.6)@101', ...Array(5).fill(['!dark@101', 'light@101']).flat()].sort();
  assert.deepEqual([...on].sort(), want, 'the header and every link turn, each as itself: ' + on);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.ln')].filter((a) => a.hasAttribute('data-pv-hscroll')).length), 5, 'each link carries its own marks');
  const { HEADER_SCROLL_SCRIPT } = await import('./build.mjs');
  const saved = await p.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); return document.documentElement.outerHTML; });
  await p.setContent(saved.replace('</body>', HEADER_SCROLL_SCRIPT + '</body>'));
  const bg = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(80); return p.evaluate(() => [getComputedStyle(document.querySelector('header')).backgroundColor, getComputedStyle(document.querySelector('.ln')).color]); };
  assert.deepEqual(await bg(400), ['rgba(255, 255, 255, 0.6)', 'rgb(0, 0, 0)'], 'the copy scrolled: the glass header with dark links');
  assert.deepEqual(await bg(0), ['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)'], 'back at the top: clear, with light links');
  process.env.PRESERVE_OFF = 'headerSameParts';
  const off = await run();
  delete process.env.PRESERVE_OFF;
  assert.ok(off.some((m) => /svgContainer|!ln|!nav|^nav/.test(m)) || off.length <= 12 && off.length < want.length, 'switch off: parts are followed by place, as before: ' + off);
  console.log('header scroll same parts: ok');
} finally { await b.close(); }
