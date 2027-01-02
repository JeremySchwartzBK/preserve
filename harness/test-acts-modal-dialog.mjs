// A window the page opens as a modal dialog is lifted over the page by the browser, not by a style or a mark. Only its
// "open" was kept, so the copy's search window, cart drawer and quick-add opened as plain boxes at the foot of the
// page, out of sight (Cranks and Coffee, Vino Disco, Shopify, 2026-12-27). The recorder notes such dialogs and their
// dimmer (interact.mjs modalDialogs), and the player (build.mjs ACT_SCRIPT) opens them as modals. The snapshot note
// stands above them. The same for a panel opened with the browser's own popover, by the theme's script or by its button's
// "popovertarget" (Kerimé Ataker, Dos Foxes, 2026-12-30). Made-up store. Usage: node test-acts-modal-dialog.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { recordInteractions, LISTEN_INIT } = await import('./interact.mjs');
const { ACT_SCRIPT, REPLICA_SCRIPT } = await import('./build.mjs');

const body = (acts) => `<!doctype html><html><head><style>body{margin:0;font:18px sans-serif}header{height:70px;background:#eee}#b{position:absolute;left:20px;top:15px;width:120px;height:40px}
dialog{border:0;padding:0;width:420px;height:300px;background:#fff}#d::backdrop{background:rgba(10, 20, 30, 0.5)}main{height:2600px;background:linear-gradient(#cde,#edc)}</style></head><body>
<header><button type="button" id="b" data-pv-at="b" aria-label="Search">Search</button></header><main>Page</main>
<dialog id="d" data-pv-at="d"${acts ? ` data-pv-modal='{"b":"rgba(10, 20, 30, 0.5)"}'` : ''}><h2>Search the store</h2><button type="button" id="x" aria-label="Close" style="position:absolute;right:0;top:0;width:40px;height:40px">x</button><button type="button" id="buy" style="position:absolute;left:20px;bottom:20px">Add to cart</button></dialog>
${acts ? `<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}${REPLICA_SCRIPT}` : `<script>var d=document.getElementById('d');document.getElementById('b').addEventListener('click',function(){d.showModal()});document.getElementById('x').addEventListener('click',function(){d.close()});
//# sourceURL=https://theme.example/x.js
</script>`}</body></html>`;
const browser = await launch();
try {
  const record = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1000, height: 700 } }); await c.addInitScript(LISTEN_INIT);
    await c.route('https://site.test/', (r) => r.fulfill({ contentType: 'text/html', body: body(null).replace(/ data-pv-at="."/g, '') }));
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(300);
    const out = await recordInteractions(p, 'desktop');
    const mark = await p.evaluate(() => document.getElementById('d').getAttribute('data-pv-modal')); await c.close(); delete process.env.PRESERVE_OFF; return [out, mark];
  };
  const [out, mark] = await record('');
  assert.ok(mark, 'the dialog is noted as a modal: ' + JSON.stringify(out).slice(0, 400));
  assert.equal(JSON.parse(mark).b, 'rgba(10, 20, 30, 0.5)', 'with the dimmer behind it: ' + mark);
  assert.equal((await record('modalDialogs'))[1], null, 'rule off: not noted');

  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent(body([{ k: 'c', t: ['b'], ch: { d: { a: { open: [null, ''] } } }, add: [], u: { esc: true } }])); await sleep(200);
  const look = () => page.evaluate(() => { const d = document.getElementById('d'), r = d.getBoundingClientRect(); return { open: d.open, seen: d.open && r.top >= 0 && r.bottom <= innerHeight, dim: getComputedStyle(d, '::backdrop').backgroundColor }; });
  const press = async () => { await page.mouse.click(80, 35); await sleep(400); };
  await press(); let s = await look();
  assert.deepEqual([s.open, s.seen, s.dim], [true, true, 'rgba(10, 20, 30, 0.5)'], 'the press opens it over the page: ' + JSON.stringify(s));
  // The note shows above the window.
  await page.click('#buy'); await sleep(500);
  assert.ok(await page.evaluate(() => { const n = document.querySelector('[role=status]'), r = n.getBoundingClientRect(); return n.matches(':popover-open') && Math.abs(r.left + r.width / 2 - innerWidth / 2) < 3 && innerHeight - r.bottom > 10 && innerHeight - r.bottom < 40; }), 'the snapshot note stands above the window, at the foot of the screen');
  await page.keyboard.press('Escape'); await sleep(400);
  assert.equal((await look()).open, false, 'Escape closes it');
  await press(); assert.equal((await look()).seen, true, 'and one press opens it again');
  await page.mouse.click(960, 660); await sleep(400);
  assert.equal((await look()).open, false, 'a press beside it closes it');
  await press(); assert.equal((await look()).seen, true, 'and it opens once more');
  await page.close();

  // A popover: nothing on the panel or its button changes as it opens; only the browser knows.
  const LOOK = `body{margin:0;font:18px sans-serif}header{height:70px;background:#eee}#m,#c{position:absolute;top:15px;width:90px;height:40px}#m{left:20px}#c{left:130px}aside{border:0;padding:0;margin:0;inset:auto;top:0;left:0;height:100vh;width:300px;background:#fed}aside:not(:popover-open){display:none}aside::backdrop{background:rgba(30, 30, 30, 0.5)}main{height:2600px;background:linear-gradient(#cde,#edc)}`;
  const pops = (acts, marks) => `<!doctype html><html><head><meta charset="utf-8"><style>${LOOK}</style></head><body>
<header><button type="button" id="m" aria-label="Menu"${marks ? ` data-pv-at="${marks.m}"` : ''}>Menu</button><button type="button" id="c" aria-label="Cart" popovertarget="cart"${marks ? ` data-pv-at="${marks.c}"` : ''}>Cart</button></header><main>Page</main>
<aside popover="auto" id="menu"${marks ? ` data-pv-at="${marks.menu}" data-pv-pop='${marks.dim}'` : ''}><button type="button" id="x" class="menu-close" aria-label="Close" style="position:absolute;right:0;top:0;width:40px;height:40px">x</button><h2>Shop all</h2><p>New in, dresses, leather and furs</p></aside>
<aside popover="auto" id="cart"${marks ? ` data-pv-at="${marks.cart}" data-pv-pop='${marks.dim}'` : ''}><h2>Your cart</h2><p>Your cart is empty at the moment</p></aside>
${acts ? `<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}` : `<script>var d=document.getElementById('menu');document.getElementById('m').addEventListener('click',function(){d.showPopover()});document.getElementById('x').addEventListener('click',function(){d.hidePopover()});
//# sourceURL=https://theme.example/x.js
</script>`}</body></html>`;
  const recordPops = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1000, height: 700 } }); await c.addInitScript(LISTEN_INIT);
    await c.route('https://site.test/', (r) => r.fulfill({ contentType: 'text/html', body: pops() }));
    const q = await c.newPage(); await q.goto('https://site.test/'); await sleep(300);
    await recordInteractions(q, 'desktop');
    const got = await q.evaluate(() => { const at = (i) => document.getElementById(i).getAttribute('data-pv-at'); return { acts: window.__pvActs?.states || [], open: document.querySelectorAll('[preserve-pop]').length, marks: { m: at('m'), c: at('c'), menu: at('menu'), cart: at('cart'), dim: document.getElementById('menu').getAttribute('data-pv-pop') } }; });
    await c.close(); delete process.env.PRESERVE_OFF; return got;
  };
  const got = await recordPops('');
  assert.deepEqual([JSON.parse(got.marks.dim || '{}').b, got.open], ['rgba(30, 30, 30, 0.5)', 0], 'the panel is noted with its dimmer, and shut again: ' + JSON.stringify(got).slice(0, 600));
  assert.equal((await recordPops('popovers')).marks.dim, null, 'rule off: not noted');
  const S = (t, e) => ({ k: 'c', t: [t], ch: { [e]: { a: { 'preserve-pop': [null, ''] } } }, add: [], u: { esc: true } });
  const q = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await q.setContent(pops([S(got.marks.m, got.marks.menu), S(got.marks.c, got.marks.cart)], got.marks)); await sleep(200);
  const open = () => q.evaluate(() => ['menu', 'cart'].filter((i) => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return e.matches(':popover-open') && r.width === 300 && getComputedStyle(e, '::backdrop').backgroundColor === 'rgba(30, 30, 30, 0.5)'; }).join());
  const step = async (what, go, want) => { await go(); await sleep(350); assert.equal(await open(), want, what); };
  for (let i = 0; i < 2; i++) {
    await step('a press opens the menu', () => q.mouse.click(60, 35), 'menu');
    await step('its X shuts it', () => q.mouse.click(280, 20), '');
    await step('it opens again', () => q.mouse.click(60, 35), 'menu');
    await step('a press beside it shuts it', () => q.mouse.click(700, 400), '');
    await step('a button with popovertarget opens its panel, once', () => q.mouse.click(170, 35), 'cart');
    await step('Escape shuts it', () => q.keyboard.press('Escape'), '');
  }
  console.log('acts modal dialog: ok');
} finally { await browser.close(); }
process.exit(0);
