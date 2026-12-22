// An entry screen is answered as a visitor would answer it (lib.mjs passEntryScreens): a disclaimer with Accept and
// Decline over a country picker over a loader's backdrop, three pinned layers with the page laid out under them
// (Taraksh Law, 2026-12-22). Accept is pressed, never Decline (which leaves the page), then the first country; the
// site's own code takes all three layers away. Left alone: a pinned hero with nothing of the page under it, a layer
// whose only way on is a link to another page, a Squarespace page, and everything when switched off.
// Usage: node test-entry-screens.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

process.env.PRESERVE_PLATFORM = 'webflow';
const { passEntryScreens } = await import('./lib.mjs');
const PAGE = '<header style="height:60px"><a href="/">Firm</a></header><h1>Global legal expertise</h1>' + '<p>Advice across two countries.</p>'.repeat(40);
const GATE = `<style>body{margin:0}.l{position:fixed;inset:0}</style>
<div class="l" id="back" style="z-index:100;background:#124;pointer-events:none"></div>
<div class="l" id="pick" style="z-index:99;pointer-events:none"><a href="#" id="in">India</a> <a href="#" id="ae">UAE</a></div>
<div class="l" id="gate" style="z-index:101"><p>Disclaimer</p><a href="#" id="no">Decline</a> <a href="#" id="yes">Accept</a></div>
<script>
window.pressed = [];
const on = (id, f) => document.getElementById(id).addEventListener('click', (e) => { e.preventDefault(); window.pressed.push(id); f(); });
on('yes', () => { document.getElementById('gate').remove(); document.getElementById('pick').style.cssText += ';pointer-events:auto;z-index:102'; });
on('no', () => { location.href = 'https://elsewhere.test/'; });
on('in', () => { document.getElementById('pick').remove(); document.getElementById('back').remove(); });
on('ae', () => { location.href = '/uae'; });
</script>`;
const browser = await launch();
try {
  const open = async (html) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: new URL(r.request().url()).pathname === '/' ? '<!doctype html>' + html : '<!doctype html>elsewhere' }));
    const page = await ctx.newPage(); await page.goto('https://site.test/'); return page;
  };
  { const page = await open(PAGE + GATE);
    assert.equal(await passEntryScreens(page), 2, 'the disclaimer and the picker');
    assert.deepEqual(await page.evaluate(() => window.pressed), ['yes', 'in'], 'Accept, then the first country; never Decline');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.l').length), 0, "the site's own code took every layer away");
    assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-entry],[data-pv-entry-c]').length), 0, 'no marks left'); }
  { const page = await open('<div style="height:800px"></div>' + PAGE + '<div id="hero" style="position:fixed;inset:0;z-index:50;background:#234"><button id="b" onclick="window.pressed=1">Play</button></div>');
    assert.equal(await passEntryScreens(page), 0); assert.equal(await page.evaluate(() => window.pressed), undefined, 'a pinned hero with nothing of the page under it is not pressed'); }
  { const page = await open(PAGE + '<div style="position:fixed;inset:0;z-index:99;background:#013"><a href="/shop">Enter the shop</a></div>');
    assert.equal(await passEntryScreens(page), 0); assert.equal(page.url(), 'https://site.test/', 'a link to another page is not pressed'); }
  { const page = await open('<div class="sqs-layout"></div>' + PAGE + GATE);
    assert.equal(await passEntryScreens(page), 0, 'not on a Squarespace page'); }
  { process.env.PRESERVE_OFF = 'entryScreens'; const page = await open(PAGE + GATE);
    assert.equal(await passEntryScreens(page), 0, 'switched off'); }
  console.log('ok: entry screens are answered as a visitor would');
} finally { await browser.close(); }
