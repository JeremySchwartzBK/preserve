// A phone menu whose opening makes the site redraw the small arrow icons on the cards inside it (each icon taken out
// of its little holder and drawn again). The lost icons read as "the press replaces part of the page", so the menu
// was skipped and the copy's menu button did nothing (Oscar Health, held-back custom sites, 2026-12-26). A lone icon
// taken out of a small icon holder that stays on the page is a redraw: the menu is kept. Switched off
// (PRESERVE_OFF=iconSlotRedrawn) the menu is skipped as before.
// Usage: node test-acts-icon-slot-redrawn.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const card = (t) => `<a class="card" href="/${t}"><b>${t}</b><span>Words about ${t} that make this card a real part of the page.</span><span class="slot"><svg viewBox="0 0 20 20"><path d="M2 10H18M12 4L18 10L12 16" stroke="#fff" stroke-width="2" fill="none"/></svg></span></a>`;
const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font:16px sans-serif"><style>
header{height:60px;display:flex;justify-content:space-between;align-items:center;padding:0 12px;background:#144}
#tog{width:48px;height:40px;background:#fff;border:0}
#nav{position:fixed;top:60px;left:0;right:0;bottom:0;background:#144;color:#fff;display:none}#nav.show{display:block}
.card{display:flex;flex-direction:column;gap:8px;color:#fff;padding:16px;border-top:1px solid #fff3}
.slot{display:inline-flex;width:20px;height:20px}.slot svg{width:100%;height:100%}</style>
<header><b style="color:#fff">Logo</b><button id="tog" aria-label="Open navigation" aria-expanded="false"></button></header>
<div id="nav">${card('Insurance')}${card('Marketplace')}${card('Group')}</div>
<main style="height:1600px;padding:16px"><p>Page content with enough words to count as the page itself here and there.</p></main>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `var tog = document.getElementById('tog'), nav = document.getElementById('nav');
function redraw(){ document.querySelectorAll('.slot').forEach(function(s){ var o = s.firstElementChild; var n = o.cloneNode(true); s.removeChild(o); setTimeout(function(){ s.appendChild(n); }, 0); }); }
document.querySelectorAll('header, header *, #nav, #nav *').forEach(function(e){ e.__reactFiber$t = {}; });
tog.addEventListener('click', function(){ var open = nav.className !== 'show'; nav.className = open ? 'show' : ''; tog.setAttribute('aria-expanded', String(open)); redraw(); });`;

async function run(off) {
  process.env.PRESERVE_PLATFORM = 'any'; if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(LISTEN_INIT);
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
    await ctx.route('https://app.test/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: APP }));
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await page.waitForTimeout(500);
    return await recordInteractions(page, 'mobile');
  } finally { await browser.close(); }
}
const on = await run('');
assert.ok(!(on.skipped || {})['replaces part of the page'], 'redrawn icons are not "replaces part of the page": ' + JSON.stringify(on));
assert.equal(on.kept, 1, 'the menu button is kept: ' + JSON.stringify(on));
const offR = await run('iconSlotRedrawn');
assert.ok((offR.skipped || {})['replaces part of the page'], 'switched off, the menu is skipped as before: ' + JSON.stringify(offR));
console.log('acts icon slot redrawn: ok');
process.exit(0);
