// A phone menu whose opening makes the site lay a headline out again: its text is split into lines by script (GSAP
// SplitText and the like), and the old line boxes are taken out and new ones holding the same words put in. The lost
// lines read as "the press replaces part of the page", so the menu was skipped and the copy's menu button did
// nothing, or with shorter lines the undo put the old lines back beside the new ones (mwcivil.com, fourth Webflow clean test, 2026-12-26). Words taken out of a holder that still holds them
// are the page's own upkeep: the menu is kept, and our undo leaves the page's new lines in place (the headline reads
// once, not twice). Switched off (PRESERVE_OFF=textRedrawn) the menu is skipped as before.
// Usage: node test-acts-text-redrawn.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font:16px sans-serif"><style>
header{height:60px;display:flex;justify-content:space-between;align-items:center;padding:0 12px;background:#144}
#tog{width:48px;height:40px;background:#fff;border:0}
#nav{position:fixed;top:60px;left:0;right:0;bottom:0;background:#144;color:#fff;display:none;padding:20px}#nav.show{display:block}
h1{font-size:34px;margin:16px}.line{display:block;overflow:hidden}</style>
<header><b style="color:#fff">Logo</b><button id="tog" aria-label="Open navigation" aria-expanded="false"></button></header>
<div id="nav">About us<br>Our projects<br>Careers</div>
<main style="height:1600px"><h1 id="h">Bringing together the right people and the right equipment for every job</h1><p style="padding:16px">Page content with enough words to count as the page itself here and there.</p></main>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `var tog = document.getElementById('tog'), nav = document.getElementById('nav'), h = document.getElementById('h'), words = h.textContent.split(' ');
function split(){ while (h.firstChild) h.removeChild(h.firstChild); for (var i = 0; i < words.length; i += 4) { var m = document.createElement('span'); m.className = 'line-mask'; var l = document.createElement('span'); l.className = 'line'; l.textContent = words.slice(i, i + 4).join(' ') + ' '; m.appendChild(l); h.appendChild(m); } }
split();
tog.addEventListener('click', function(){ var open = nav.className !== 'show'; nav.className = open ? 'show' : ''; tog.setAttribute('aria-expanded', String(open)); if (open) split(); });`;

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
    const r = await recordInteractions(page, 'mobile');
    r.headline = await page.evaluate(() => document.getElementById('h').textContent.trim().split(/\s+/).length);
    return r;
  } finally { await browser.close(); }
}
const on = await run('');
assert.ok(!(on.skipped || {})['replaces part of the page'], 'a headline laid out again is not "replaces part of the page": ' + JSON.stringify(on));
assert.equal(on.kept, 1, 'the menu button is kept: ' + JSON.stringify(on));
assert.equal(on.states[0].added, 0, 'the new lines are not something the menu adds: ' + JSON.stringify(on.states));
assert.equal(on.headline, 12, 'and the headline reads once when the recorder is done: ' + on.headline);
const offR = await run('textRedrawn');
// (Short lines are not counted as a lost part, so here the menu is kept either way; what goes wrong then is the undo,
// which puts the old lines back beside the new ones, and the new lines travel with the menu as something it adds.)
assert.ok((offR.skipped || {})['replaces part of the page'] || (offR.headline === 24 && offR.states[0].added > 0), 'switched off, the menu is skipped or the headline is left doubled, as before: ' + JSON.stringify(offR));
console.log('acts text redrawn: ok');
process.exit(0);
