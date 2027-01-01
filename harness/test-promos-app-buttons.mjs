// An add-on's floating button (a chat bubble, an accessibility tool's button, a loyalty launcher, a "Reviews" tab at
// the window's side) opens a panel the add-on fetches when pressed, so it can never work in a copy. Jeremy decided
// 2026-12-24 that they are left out, like marketing pop-ups. They are known by where they come from: small, pinned at
// a side or the bottom, no part of the page's own layout, and named like a script the page loads from elsewhere (or
// inside the platform's own mark for an add-on's block). The site's own pinned buttons stay.
// Usage: node test-promos-app-buttons.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const PAGE = `<!doctype html><html><head><style>body{margin:0}</style>
    <script src="https://cdn.reamaze.com/assets/reamaze.js"></script><script src="https://cdn.iubenda.com/aw/accessibility-widget.iife.js"></script>
    <script src="https://static.joy.so/avada-joy.min.js?v=17"></script><script src="https://cdn.example-cdn.net/npm/swiper-bundle.min.js"></script><script src="/cdn/shop/t/9/assets/theme.js"></script><script src="https://cdn.botpenguin.com/website-bot.js"></script></head><body>
    <header style="height:60px;position:sticky;top:0">Shop <a href="/"><img alt="logo"></a></header>
    <button id="ownmenu" class="menu-toggle" style="position:fixed;top:12px;right:12px;width:44px;height:44px">Menu</button>
    <main><h1>New season</h1>${'<p>Four products and a story.</p>'.repeat(60)}
      <div class="shopify-app-block" id="shopify-block-x1"><section class="jdgm-widget"><div id="revtab" class="jdgm-revs-tab-btn" role="button" style="position:fixed;right:0;top:45%;width:48px;height:150px;cursor:pointer">Reviews</div></section></div>
      <div class="shopify-app-block" id="shopify-block-x2"><div id="omega" class="group-position-container" style="position:fixed;right:70px;bottom:40px;width:50px;height:10px"><div role="button" aria-label="Social buttons" style="position:absolute;bottom:0;right:0;width:50px;height:50px"><svg width="30" height="30"></svg></div><div style="position:absolute;right:0;bottom:60px;width:320px;height:300px;visibility:hidden"><input placeholder="Write"></div></div></div>
    </main>
    <footer style="height:200px"><a id="totop" class="scroll_to_top" href="#" style="position:fixed;right:20px;bottom:90px;width:44px;height:44px"><svg width="20" height="20"></svg></a></footer>
    <div id="reamazejs-container"><span><div id="chat" class="whoop rmz-chat-bubble reamaze-widget" aria-label="Chat widget toggle" role="button" style="position:fixed;right:18px;bottom:20px;width:58px;height:58px;z-index:99999"><svg width="30" height="30"></svg></div></span></div>
    <div id="acc" class="floatable-wrapper floatable-anchored-bottom-right" style="position:fixed;left:16px;bottom:0;width:38px;height:38px;z-index:2147483647"><button class="iubenda-base-btn" aria-label="Strumenti di accessibilità"><svg width="26" height="26"></svg></button></div>
    <div id="Avada-Joy_FloatingButton"><div><div style="position:fixed;left:0;bottom:0;width:0;height:17px"><button id="joy" style="position:relative;width:0;height:0;padding:0;border:0"><div id="joybtn" class="AvadaJoy-Launcher__Button" style="position:fixed;left:16px;bottom:80px;width:48px;height:48px"><svg width="24" height="24"></svg></div></button></div></div></div>
    <a id="whats" class="whatsapp-link" href="https://wa.me/15550100" style="position:fixed;left:16px;bottom:150px;width:48px;height:48px"><svg width="24" height="24"></svg></a>
    <button id="sound" class="sound-toggle" style="position:fixed;left:80px;bottom:20px;width:44px;height:44px;left:16px;bottom:220px"><svg width="24" height="24"></svg></button>
    <botpenguin-root><div class="BotPenguin-chat"><div id="bplaunch" class="botpenguin-launcher-12 fade-in" style="position:fixed;right:20px;bottom:20px;width:109px;height:66px;cursor:pointer;visibility:hidden"><span class="botpenguin-launcher-image-12"><img alt=""></span></div></div></botpenguin-root>
    <button id="later" class="sound-later" style="position:fixed;left:16px;bottom:300px;width:44px;height:44px;visibility:hidden"><svg width="24" height="24"></svg></button>
    </body></html>`;
  const run = async (off, seenOnly) => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.route('**/*', (r) => (r.request().url() === 'https://shop.example/' ? r.fulfill({ contentType: 'text/html', body: PAGE }) : r.abort()));
    await p.goto('https://shop.example/', { waitUntil: 'domcontentloaded' });
    if (off) await p.evaluate(() => { window.__pvNoAppBtn = 1; });
    if (seenOnly) await p.evaluate(() => { window.__pvNoAppBtnUnseen = 1; });
    await p.evaluate(markPromos);
    const got = await p.evaluate(() => [...document.querySelectorAll('[data-pv-appbtn]')].map((e) => e.id).sort());
    const all = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id).sort());
    await p.close(); return { got, all };
  };
  const a = await run(false);
  assert.deepEqual(a.got, ['acc', 'bplaunch', 'chat', 'joybtn', 'omega', 'revtab'], `the add-on buttons are left out, and only they; one still waiting to be shown counts by its script's name (BotPenguin's launcher on a Webflow site, 2026-12-25), the site's own hidden button does not (${a.got})`);
  const c = await run(false, true);
  assert.deepEqual(c.got, ['acc', 'chat', 'joybtn', 'omega', 'revtab'], `switch off: a hidden launcher is passed over as before (${c.got})`);
  assert.deepEqual(a.all, a.got, `nothing of the site's own is marked: its menu button, back-to-top link, sound switch, and a link out to a chat service (${a.all})`);
  const b = await run(true);
  assert.deepEqual(b.all, [], 'with the rule off they stay as before');
  console.log('promos app buttons: ok');
} finally { await browser.close(); }
