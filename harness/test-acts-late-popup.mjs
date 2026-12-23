// A pop-up that opens after the press pass has begun must not cost the page its controls. Yellowbox Shoes' chat window
// (Re:amaze) opened over the whole phone page part way through the pass: ten controls were "covered", the menu button
// among them, and the copy's phone menu did not open (Shopify working set, 2026-12-23). When a control is covered,
// pop-ups are looked for again and one found goes out of the way. Made-up page: a chat window that fills the window a
// moment after the page is first touched, and a menu button.
// Usage: node test-acts-late-popup.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif}
#head{height:60px;background:#fff;display:flex;gap:20px;align-items:center;padding:0 16px}
#nav{display:none;height:300px;background:#fd8}#nav.open{display:block}
#chat{position:fixed;inset:0;z-index:9999;background:#fff}#chat iframe{width:100%;height:100%;border:0}
main{height:1600px;background:#eee}</style></head><body>
<div id="head"><button id="menu" aria-controls="nav">Menu</button><b>Shop</b></div><div id="nav">Rings, chains, studs</div>
<main><p>Page</p><button id="more">Sizes</button><div id="sizes" hidden>Small, medium, large</div></main>
<script>document.getElementById('menu').addEventListener('click',function(){document.getElementById('nav').classList.toggle('open')});
document.getElementById('more').addEventListener('click',function(){var s=document.getElementById('sizes');s.hidden=!s.hidden});
setTimeout(function(){var d=document.createElement('div');d.id='chat';d.innerHTML='<div><iframe title="Chat with us" srcdoc="<p>Hi! How can we help? Leave your email</p><input type=email><button>Send</button>"></iframe></div>';document.body.appendChild(d)},CHAT_MS);</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE.replace('CHAT_MS', '900') }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(300);
    const rec = await recordInteractions(page, 'mobile');
    await ctx.close(); return rec;
  };
  const kept = (r) => r.states.map((s) => s.what).join(' ');
  const on = await run();
  assert.ok(on.kept === 2 && on.latePopups, `both buttons are pressed and kept though a chat window opened over the page (${JSON.stringify({ kept: kept(on), skipped: on.skipped, late: on.latePopups })})`);
  const off = await run('coveredLatePopup');
  assert.ok(off.kept < 2 && off.skipped['covered or off screen'], `without the rule the chat window covers them (the old behaviour) (${JSON.stringify({ kept: kept(off), skipped: off.skipped })})`);
  delete process.env.PRESERVE_OFF;
  console.log('acts late popup: ok');
} finally { await browser.close(); }
