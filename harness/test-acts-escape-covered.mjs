// A "Quick look" button that opens a product window over the whole page, itself included. The page closes the window
// on Escape only while the keyboard is inside it, so the capture found at most one way to close it: a second press on
// the button, which lies under the window. In the copy the window had no way out by the keyboard, and the check's later
// presses landed on it (Tilezone, Shopify working set, 2026-12-24). What lies over its own control closes on Escape.
// Made-up page. Usage: node test-acts-escape-covered.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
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
  console.log('acts escape covered: ok');
} finally { await browser.close(); }
