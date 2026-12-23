// A scroll record that says the same at every place says nothing and is not written. Primitive Skate's phone menu
// drawer had its closed height written on it only once the page had scrolled; that made it differ down the page, a
// record was written with the same values at both ends, the drawer counted as "tied to the scroll", and the menu
// button's press (which opens that drawer) was thrown out, so the phone menu did not open in the copy (2026-12-23).
// A part that does move with the scroll keeps its record. Usage: node test-scroll-linked-flat.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1500px}#bar{position:sticky;top:0;height:60px;background:#eee}#drawer{overflow:hidden;background:#fd8}#mover{position:fixed;right:20px;top:200px;width:80px;height:80px;background:#369}</style>
<div id="bar">Shop<div id="drawer">Rings, chains, studs</div></div><div id="mover"></div><section></section><section></section><section></section>
<script>addEventListener('scroll',function(){var d=document.getElementById('drawer');if(scrollY>200)d.style.height='20px';else d.style.removeProperty('height');document.getElementById('mover').style.transform='translateY('+Math.round(scrollY/10)+'px)'})</script></html>`;
const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(html); await page.waitForTimeout(300);
    await scrollLinked(page);
    const got = await page.evaluate(() => ['drawer', 'mover'].map((id) => document.getElementById(id).getAttribute('data-pv-scroll')));
    await page.close(); return got;
  };
  const off = await run('scrollFlatDropped');
  assert.ok(off[0] && JSON.parse(off[0]).every((q, i, a) => q.slice(1).join() === a[0].slice(1).join()), `the made-up drawer gets a record that says the same everywhere without the rule (${off[0]})`);
  const on = await run();
  assert.equal(on[0], null, `no record for the drawer (${on[0]})`);
  assert.ok(on[1] && JSON.parse(on[1]).length >= 2, `the part that moves with the scroll keeps its record (${on[1] && on[1].slice(0, 120)})`);
  delete process.env.PRESERVE_OFF;
  console.log('scroll-linked-flat: ok');
} finally { await browser.close(); }
