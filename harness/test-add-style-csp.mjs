// A site whose security policy refuses styles written into the page (Boom Supersonic: style-src 'self' and one other
// address) refused our page.addStyleTag, which threw and ended its capture (custom-site round 1, 2026-12-22). addStyle
// falls back to a style sheet built in script and adopted by the document, which the policy does not refuse, and can
// take it out again.
// Usage: node test-add-style-csp.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, addStyle } from './lib.mjs';

const PAGE = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="style-src 'self'"></head><body><div id="pop" class="popup">Sign up</div><p>Hello</p></body></html>`;
const browser = await launch();
try {
  const ctx = await browser.newContext();
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  await assert.rejects(page.addStyleTag({ content: '#pop{display:none}' }), 'the policy refuses a written style');
  const shown = () => page.evaluate(() => getComputedStyle(document.getElementById('pop')).display !== 'none');
  assert.equal(await shown(), true);
  const undo = await addStyle(page, '#pop{display:none!important}');
  assert.equal(await shown(), false, 'our style applies all the same');
  await undo();
  assert.equal(await shown(), true, 'and comes out again');
  // Where nothing refuses it, it is a written style as before.
  const p2 = await ctx.newPage(); await p2.setContent('<div id="pop">x</div>');
  const undo2 = await addStyle(p2, '#pop{display:none}');
  assert.equal(await p2.evaluate(() => document.querySelectorAll('style').length), 1);
  await undo2(); assert.equal(await p2.evaluate(() => document.querySelectorAll('style').length), 0);
  console.log('add style under a strict policy: ok');
} finally { await browser.close(); }
process.exit(0);
