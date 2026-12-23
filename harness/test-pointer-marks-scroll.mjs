// A class the page writes because it was SCROLLED is not the pointer's doing, though the browser tells the page the
// pointer is "over" a new part each time the page moves beneath a resting pointer. Escale Designs' header takes
// "shopify-section-header-sticky" on the first scroll and keeps it; the copy was saved without it and its header
// scrolled away with the page (Shopify working set, 2026-12-22).
import assert from 'node:assert';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, watchPointerMarks, unstickPointerMarks, parkPointer, sleep } = await import('./lib.mjs');
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  const rows = Array.from({ length: 40 }, (_, i) => `<div class="row" style="height:100px">${i}</div>`).join('');
  await page.setContent(`<body style="margin:0"><div id="hd" class="hd" style="height:60px"></div>${rows}
    <script>
      document.querySelectorAll('.row').forEach((r) => r.addEventListener('mouseenter', () => { if (scrollY > 0) hd.classList.add('stuck'); r.classList.add('seen'); }));
      addEventListener('scroll', () => requestAnimationFrame(() => { if (scrollY > 0) hd.classList.add('stuck'); }));
    </script></body>`);
  await watchPointerMarks(page);
  await page.mouse.move(450, 300, { steps: 3 }); await sleep(100);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 250); await sleep(150); }
  await page.evaluate(() => scrollTo(0, 0)); await sleep(200);
  await parkPointer(page); await sleep(200);
  assert.equal(await page.evaluate(() => hd.className), 'hd stuck', 'the scroll marks the header');
  await unstickPointerMarks(page);
  assert.equal(await page.evaluate(() => hd.className), 'hd stuck', 'and the mark stays: the scroll wrote it, not the pointer');
  console.log('pointer marks, scroll: ok');
} finally { await browser.close(); }
