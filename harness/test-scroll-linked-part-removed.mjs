// A part the site takes out of the page as it scrolls (a Framer header's stand-in, a banner dropped past the hero)
// made the scroll recorder crash on the next look ("Cannot read properties of undefined"), so every scroll effect on
// the page was lost: Lucid Motors, Pluto, Sully and Base4bio, custom-built sites rounds 4 and 5, 2026-12-23. The missing
// part is now passed over and the rest are recorded. Usage: node test-scroll-linked-part-removed.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');
const html = `<!doctype html><html><style>body{margin:0}section{height:1500px}#mover{position:fixed;right:20px;top:200px;width:80px;height:80px;background:#08f}#gone{position:fixed;left:20px;top:20px;width:200px;height:40px;background:#f80}</style><body>
<div id="gone">Banner</div><div id="mover"></div><section></section><section></section><section></section>
<script>var g=document.getElementById('gone');addEventListener('scroll',function(){if(scrollY>600&&g.isConnected)g.remove();else if(scrollY<=600&&!g.isConnected)document.body.insertBefore(g,document.body.firstChild);g.style.transform='translateX('+Math.round(scrollY/8)+'px)';document.getElementById('mover').style.transform='translateY('+Math.round(scrollY/10)+'px)'})</script></body></html>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const r = await scrollLinked(page);
  assert.ok(!(r && r.error), 'no crash: ' + JSON.stringify(r));
  assert.ok(await page.evaluate(() => document.getElementById('mover').hasAttribute('data-pv-scroll')), 'the part that moves with the scroll is recorded');
  console.log('scroll-linked part removed: ok');
} finally { await browser.close(); }
