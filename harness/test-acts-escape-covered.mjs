// A "Quick look" button that opens a product window over the whole page, itself included. The page closes the window
// on Escape only while the keyboard is inside it, so the capture found at most one way to close it: a second press on
// the button, which lies under the window. In the copy the window had no way out by the keyboard, and the check's later
// presses landed on it (Tilezone, Shopify working set, 2026-12-24). What lies over its own control closes on Escape.
// Made-up page. Usage: node test-acts-escape-covered.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions, restDialogs } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.card{margin:150px 200px;width:300px;height:300px;background:#cde}#q{padding:12px 24px}
.win{position:fixed;inset:0;background:#fff;z-index:9;padding:60px}.gap{height:1200px}</style></head>
<body><div class="card"><button id="q" class="quick">Quick look</button></div><div class="gap"></div>
<script>(function(){var w=null;document.getElementById('q').addEventListener('click',function(){if(w){w.remove();w=null;return}
w=document.createElement('div');w.className='win';w.tabIndex=-1;w.innerHTML='<h2>Marble tile</h2><p>Sixty by one hundred and twenty, polished, for floors and walls.</p>';
w.addEventListener('keyup',function(e){if(e.key==='Escape'){w.remove();w=null}});document.body.appendChild(w)})})();</script></body></html>`;
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(400);
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.kept, 1, 'the press is kept: ' + JSON.stringify(rec));
  const acts = await page.evaluate(() => JSON.parse(document.getElementById('preserve-acts-data').textContent));
  assert.ok(!acts[0].u.esc, 'Escape was not found to close it: ' + JSON.stringify(acts[0].u));
  const html = (await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script>\(function\(\)\{var w=null[\s\S]*?<\/script>/, '');
  const play = async (off) => {
    const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    await copy.setContent(html.replace('</body>', (off ? '<script>window.__pvNoEscAgain=1</scr' + 'ipt>' : '') + ACT_SCRIPT + '</body>')); await sleep(300);
    const open = () => copy.evaluate(() => !!(document.elementFromPoint(600, 400) || document.body).closest('.win'));
    assert.equal(await open(), false, 'closed at rest');
    await copy.click('#q'); await sleep(500); assert.equal(await open(), true, 'the press opens the window over the page');
    await copy.keyboard.press('Escape'); await sleep(500); const r = await open(); await copy.close(); return r;
  };
  assert.equal(await play(false), false, 'Escape closes the window that lies over its own button');
  assert.equal(await play(true), true, 'switched off, it stayed');
  // A <dialog> an earlier step left open over the page, deaf to Escape, is shut by its own close button before the
  // page's buttons are looked for (Guests on Earth's quick add over its menu button, 2026-12-29).
  const LEFT = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}dialog{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;background:#fff;z-index:9}#p{display:none;height:300px;background:#cde}#p.on{display:block}</style></head>
<body><button id="m" style="margin:100px;padding:20px">Menu</button><div id="p"><a href="/a">Shop all</a> <a href="/b">Our story</a></div><div style="height:900px"></div><dialog id="d"><button aria-label="Close">x</button><p>Pick a size</p></dialog>
<script>document.getElementById('m').addEventListener('click',function(){document.getElementById('p').classList.toggle('on')});var d=document.getElementById('d');d.querySelector('button').addEventListener('click',function(){d.close();window.byButton=1});d.show()
//# sourceURL=https://theme.example/x.js
</script></body></html>`;
  const left = async (off, body = LEFT) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await c.addInitScript(LISTEN_INIT);
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body }));
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(300); const r = await recordInteractions(p, 'desktop');
    const by = await p.evaluate(() => window.byButton || 0); await c.close(); return [r.states.some((s) => /button/.test(s.what)), by, r.dialogsShut || 0];
  };
  assert.deepEqual((await left()).slice(0, 2), [true, 1], 'the window is shut by its close button and the menu button is recorded');
  // (With the rule off a press on the window's own button can still shut it on the way, sooner or later by the machine's
  // pace, so what is looked at is that no step of ours shut it.)
  assert.equal((await left('leftDialogs'))[2], 0, 'with the rule off no step of ours shuts it');
  // The same window with its "open" mark written away: still modal, still over the page.
  const BARE = LEFT.replace('d.show()', "d.showModal();d.removeAttribute('open')").replace('dialog{', 'dialog{display:block;').replace('</style>', 'dialog:not(:modal){visibility:hidden}</style>');
  const bare = await left('', BARE); assert.ok(bare[0] && bare[2] > 0, 'a modal window without its mark is shut too: ' + JSON.stringify(bare));
  assert.equal((await left('leftDialogs', BARE))[2], 0, 'with the rule off it is not');
  // A window that is an element of the theme's own, not a <dialog> (Hikeep's product windows).
  const OWN = LEFT.replace(/dialog\{/, '.win{').replace('<dialog id="d">', '<div id="d" class="win" role="dialog" aria-modal="true">').replace('</dialog>', '</div>').replace('d.close()', "d.style.display='none'").replace('d.show()', '');
  assert.deepEqual((await left('', OWN)).slice(0, 2), [true, 1], "a theme's own window is shut by its close button too");
  assert.equal((await left('leftWindows', OWN))[2], 0, 'with the rule off no step of ours shuts it');
  // A small button that puts a thing in the shop's cart: the request stays here, and the cart keeps its count
  // (Contour & Kin's phone copy showed a "1").
  const CART = `<!doctype html><html><body style="margin:0"><header style="height:60px">Cart <b id="n">0</b></header><button id="q" style="margin:100px;padding:20px">+</button><div style="height:900px"></div>
<script>document.getElementById('q').addEventListener('click',function(){fetch('/cart/add',{method:'POST'}).then(function(){var n=document.getElementById('n');n.textContent=+n.textContent+1}).catch(function(){})});
//# sourceURL=https://theme.example/x.js
</script></body></html>`;
  const cart = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    let n = 0; const c = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await c.addInitScript(LISTEN_INIT);
    await c.route('https://site.test/**', (r) => (r.request().method() === 'POST' ? (n++, r.fulfill({ body: '{}' })) : r.fulfill({ contentType: 'text/html', body: CART })));
    const p = await c.newPage(); await p.goto('https://site.test/'); await sleep(300); await recordInteractions(p, 'desktop'); await c.close(); return n;
  };
  assert.equal(await cart(), 0, 'nothing goes into the cart'); assert.ok(await cart('cartStays') > 0, 'switched off, it did');
  // A sealed widget with hundreds of buttons of its own, ahead of the menu button in the page: they are not tried, the
  // menu button is (Guests on Earth's strip of videos).
  const SEALED = `<!doctype html><html><body style="margin:0"><video-strip id="w"></video-strip><button id="m" style="margin:20px;padding:20px">Menu</button><div id="p" style="display:none;height:300px;background:#cde"><a href="/a">Shop all</a></div><div style="height:900px"></div>
<script>var r=document.getElementById('w').attachShadow({mode:'open'});for(var i=0;i<300;i++){var b=document.createElement('button');b.className='k'+i;b.textContent='v'+i;b.style.cssText='width:40px;height:20px';b.addEventListener('click',function(){});r.append(b)}
document.getElementById('m').addEventListener('click',function(){var p=document.getElementById('p');p.style.display=p.style.display==='none'?'block':'none'});
//# sourceURL=https://theme.example/x.js
</script></body></html>`;
  assert.equal((await left('', SEALED))[0], true, 'the menu button is tried');
  assert.equal((await left('pressSealedNot', SEALED))[0], false, 'switched off, the widget takes every place');
  // The last step before saving: a window a recorded press opens, standing there opened though the theme holds it for shut
  // (Hikeep), is put back; one that two presses say different things about, and a small one, are left alone.
  const win = (at, st = 'inset:0') => `<div role="dialog" aria-modal="true" data-pv-at="${at}" open class="on" style="position:fixed;${st};background:#fff">Look</div>`;
  const op = { a: { open: [null, ''], hidden: ['', null] }, c: [['on'], []] }, two = { a: { open: ['', null] }, c: [[], []] };
  const rest = async (body, acts) => { const p = await browser.newPage({ viewport: { width: 800, height: 600 } }); await p.setContent(`${body}<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>`);
    const n = await p.evaluate(restDialogs), d = await p.evaluate(() => { const e = document.querySelector('[data-pv-at]'); return [e.hasAttribute('open'), e.hasAttribute('hidden'), e.className].join(); }); await p.close(); return n + ' ' + d; };
  assert.equal(await rest(win(7), [{ ch: { 7: op } }, { ch: { 7: op } }]), '1 false,true,');
  assert.equal(await rest(win(7), [{ ch: { 7: op } }, { ch: { 7: two } }]), '0 true,false,on');
  assert.equal(await rest(win(7, 'left:0;top:0;width:90px;height:90px'), [{ ch: { 7: op } }]), '0 true,false,on');
  delete process.env.PRESERVE_OFF;
  console.log('acts escape covered: ok');
} finally { await browser.close(); }
