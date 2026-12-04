// Our own scrolling lands at once on a page with smooth scrolling (capture.mjs JUMP_INIT), while the page's own
// smooth scrolling (options calls, links within the page) still glides.
import { chromium } from 'playwright';
import { JUMP_INIT } from './capture.mjs';

const html = `<!doctype html><style>html{scroll-behavior:smooth}body{margin:0}div{height:6000px}</style>
<a id="go" href="#t">down</a><div></div><h2 id="t">target</h2><div></div>`;
const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.addInitScript(JUMP_INIT);
await page.route('http://preserve.test/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
await page.goto('http://preserve.test/');
let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };

ok(await page.evaluate(() => { scrollTo(0, 3000); return scrollY; }) === 3000, 'scrollTo(x, y) lands at once');
ok(await page.evaluate(() => { window.scroll(0, 1000); return scrollY; }) === 1000, 'scroll(x, y) lands at once');
await page.evaluate(() => scrollTo(0, 0));
const glide = await page.evaluate(async () => {
  const ys = []; let go = true; const f = () => { ys.push(scrollY); if (go) requestAnimationFrame(f); }; requestAnimationFrame(f);
  scrollTo({ top: 4000 });
  await new Promise((r) => setTimeout(r, 1500)); go = false;
  return { end: scrollY, mid: ys.filter((y) => y > 2 && y < 3998).length };
});
ok(glide.end === 4000 && glide.mid >= 3, `an options call keeps the page's smooth scrolling (${glide.mid} frames part way)`);
await page.evaluate(() => scrollTo(0, 0));
const link = await page.evaluate(async () => {
  const ys = []; let go = true; const f = () => { ys.push(scrollY); if (go) requestAnimationFrame(f); }; requestAnimationFrame(f);
  document.getElementById('go').click();
  await new Promise((r) => setTimeout(r, 1500)); go = false;
  return { end: scrollY, mid: ys.filter((y) => y > 2 && y < scrollY - 2).length };
});
ok(link.end > 5000 && link.mid >= 3, `a link within the page still glides (${link.mid} frames part way)`);

await browser.close();
if (bad) { console.log(bad, 'failed'); process.exit(1); }
console.log('all passed');
