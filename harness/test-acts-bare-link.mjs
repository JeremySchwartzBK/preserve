// A button made of a link to nowhere (href="#") that code listening on the whole page answers by sliding a panel in
// (interact.mjs "bare-link" + build.mjs ACT_SCRIPT): a Webflow interaction on a "Join Us" button (The Creator
// Accountant, 2026-12-22). The link is pressed and kept, a second link with the same wording and look is not pressed
// again, a link nobody can see is left alone, and in the copy the press opens the panel and its X closes it.
// With PRESERVE_OFF=pressBareLinks the link is not a candidate.
// Usage: node test-acts-bare-link.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:80px;background:#eee;padding:20px}
.btn{display:inline-block;padding:10px 20px;background:#76c;color:#fff}
.gone{display:none}
.panel{position:fixed;right:0;top:0;width:320px;height:100%;background:#fff;border-left:2px solid #000;transform:translateX(100%);transition:transform .3s}
.panel.open{transform:none} .x{position:absolute;right:8px;top:8px;width:30px;height:30px}
main{height:1400px;background:#cde}
</style></head><body>
<div class="top"><a class="btn" id="join" href="#">Join Us</a> <a class="btn gone" href="#">Join Us</a></div>
<main><a class="btn" id="join2" href="#">Join Us</a></main>
<div class="panel" id="panel"><a class="x" id="x" href="#" aria-label="Close">x</a><h2>Join today</h2><p>Tell us about you.</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const panel = document.getElementById('panel');
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href="#"]'); if (!a) return;
  e.preventDefault();
  if (a.id === 'x') panel.classList.remove('open'); else if (a.classList.contains('btn')) panel.classList.add('open');
});
`;

const browser = await launch();
try {
  const run = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/');
    const rec = await recordInteractions(page, 'desktop');
    return { ctx, page, rec };
  };

  const { page, rec } = await run();
  assert.equal(rec.kept, 1, 'the press that slides the panel in is kept: ' + JSON.stringify(rec));
  assert.ok(rec.candidates <= 2, 'the same button further down is not a second candidate, the unseen one is none: ' + JSON.stringify(rec));
  assert.ok(/btn/.test(rec.states[0].what), JSON.stringify(rec.states));

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html);
  const left = () => copy.evaluate(() => Math.round(document.getElementById('panel').getBoundingClientRect().left));
  assert.ok(await left() >= 1200, 'closed at rest: ' + await left());
  await copy.click('#join'); await sleep(700);
  assert.ok(await left() < 1000, 'a press on the button slides the panel in: ' + await left());
  assert.equal(await copy.evaluate(() => scrollY), 0, 'and the page stays where it was');
  await copy.click('#x'); await sleep(700);
  assert.ok(await left() >= 1200, 'its X closes it again: ' + await left());

  process.env.PRESERVE_OFF = 'pressBareLinks';
  const off = await run();
  assert.equal(off.rec.kept, 0, 'switched off, the link is not pressed: ' + JSON.stringify(off.rec));
  delete process.env.PRESERVE_OFF;

  // Other platforms (Shopify, 2026-12-27): a menu button that is a link with no address at all (Buzzclear), one drawn
  // as two thin lines (Mackage), and windows of the theme's own that open whenever they are given "open": our undo gave
  // it back for an instant, so the first window stayed over the page and the second button was never tried (Mackage).
  const store = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.top{height:80px;padding:20px;background:#eee}.top a,.top button{display:inline-block;margin-right:40px;cursor:pointer}
.none{width:40px;height:30px;background:#76c}.thin{width:16px;height:5px;padding:0;border:0;background:#000}.side{position:fixed;right:0;top:0;width:300px;height:100%;background:#fc9;display:none}.side.on{display:block}
x-win{position:fixed;inset:0;background:#fff;display:none;z-index:9}main{height:1400px;background:#cde}main button{display:block;margin:30px;padding:12px}</style></head><body>
<div class="top"><a class="none" data-action="menu"></a><button class="thin" id="thin"></button></div><div class="side" id="s1"><p>Shop</p><p>About</p></div><div class="side" id="s2" style="background:#9cf"><p>New in</p><p>Sale</p></div>
<main><button id="b1" class="pick">Choose a size</button><button id="b2" class="choose">See the colours</button></main><x-win id="w1"><h2>Sizes</h2><p>Small, medium, large</p></x-win><x-win id="w2" style="background:#efe"><h2>Colours</h2><p>Red, green, blue</p></x-win>
<script src="https://plugin.test/p.js"></script></body></html>`;
  const theme = `document.addEventListener('click', (e) => { if (e.target.closest('[data-action=menu]')) s1.classList.toggle('on'); });
thin.addEventListener('click', () => s2.classList.toggle('on'));
customElements.define('x-win', class extends HTMLElement { static observedAttributes = ['open']; attributeChangedCallback(n, a, b) { if (b !== null) setTimeout(() => { this.style.display = 'block'; }, 150); else setTimeout(() => { this.style.display = 'none'; }, 20); } });
b1.addEventListener('click', () => w1.setAttribute('open', '')); b2.addEventListener('click', () => w2.setAttribute('open', ''));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { w1.removeAttribute('open'); w2.removeAttribute('open'); } });`;
  process.env.PRESERVE_PLATFORM = 'shopify';
  const kept = async (off) => { if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: store }));
    await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: theme }));
    await ctx.addInitScript(LISTEN_INIT); const page = await ctx.newPage(); await page.goto('https://site.test/');
    const rec = await recordInteractions(page, 'desktop'); await ctx.close();
    return ['none', 'thin', 'pick', 'choose'].filter((c) => rec.states.some((s) => s.what.includes(c))).join(); };
  assert.equal(await kept(), 'none,thin,pick,choose', 'all four presses are kept');
  assert.equal(await kept('addresslessLinks'), 'thin,pick,choose'); assert.equal(await kept('thinButtons'), 'none,pick,choose');
  assert.ok(!/choose/.test(await kept('undoOnce')), 'undone in two steps, the first window hides the second button');
  console.log('ok: a link to nowhere that the page answers is pressed, kept and works in the copy');
} finally { await browser.close(); }
