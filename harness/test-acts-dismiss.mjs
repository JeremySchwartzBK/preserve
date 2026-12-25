// A close button that takes its own pinned box off the page (interact.mjs "dismiss" + build.mjs DISMISS_SCRIPT): an
// add-on's reviews badge with an "x" (Keysafe, clean test of never-seen Webflow sites, 2026-12-23). Nothing is
// restyled, the box is simply removed, so the press read as "nothing changed" and the x did nothing in the copy. Now
// the box goes back in, marked, and in the copy the x hides it. A button that removes a part of the page that is not
// pinned, and one that does not say it closes, are left as before; so is everything with PRESERVE_OFF=pressDismiss
// and on Squarespace. Usage: node test-acts-dismiss.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} main{height:1400px;background:#cde}
.badge{position:fixed;left:200px;bottom:20px;width:500px;height:120px;background:#fff;border:2px solid #000}
.x{position:absolute;right:8px;top:8px;width:30px;height:30px}
.card{margin:40px;width:500px;height:120px;background:#fc6;position:relative}
</style></head><body>
<main><div id="cardhold"><div class="card" id="card">A card in the page <button class="x" id="cx" aria-label="Close card">x</button></div></div></main>
<div id="hold"><div class="badge" id="badge">4.6 stars (1,631) <button class="x" id="bx" aria-label="Close Badge">x</button> <button id="more" style="position:absolute;left:8px;bottom:8px">More</button></div></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
document.getElementById('bx').addEventListener('click', () => document.getElementById('badge').remove());
document.getElementById('cx').addEventListener('click', () => document.getElementById('card').remove());
document.getElementById('more').addEventListener('click', () => document.getElementById('badge').remove());
`;
const run = async ({ platform = 'webflow', off = '' } = {}) => {
  process.env.PRESERVE_PLATFORM = platform; process.env.PRESERVE_OFF = off;
  const { launch, sleep } = await import('./lib.mjs'); const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs'); const { DISMISS_SCRIPT } = await import('./build.mjs');
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/');
    const rec = await recordInteractions(page, 'desktop');
    const marks = await page.evaluate(() => ({ box: [...document.querySelectorAll('[data-pv-dismissed]')].map((e) => e.id), btn: [...document.querySelectorAll('[data-pv-dismiss]')].map((e) => e.id), badge: !!document.getElementById('badge'), card: !!document.getElementById('card') }));
    let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
    html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', DISMISS_SCRIPT + '</body>');
    const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    await copy.setContent(html);
    const shown = (id) => copy.evaluate((id) => { const e = document.getElementById(id); return !!e && e.getBoundingClientRect().width > 0; }, id);
    const before = await shown('badge');
    await copy.click('#bx'); await sleep(300);
    return { rec, marks, before, after: await shown('badge'), card: await shown('card') };
  } finally { await browser.close(); }
};
const on = await run();
assert.equal(on.rec.dismiss, 1, 'the badge\'s x is kept as a press that closes its box: ' + JSON.stringify(on.rec));
assert.deepEqual(on.marks, { box: ['badge'], btn: ['bx'], badge: true, card: true }, 'the box is back in the page, marked with its button; the card and the other button are not: ' + JSON.stringify(on.marks));
assert.equal(on.before, true, 'the badge shows in the copy');
assert.equal(on.after, false, 'and its x closes it');
assert.equal(on.card, true, 'the card in the page stays');
const off = await run({ off: 'pressDismiss' });
assert.ok(!off.rec.dismiss && !off.marks.box.length && off.after === true, 'switched off, as before: ' + JSON.stringify(off.marks));
const sq = await run({ platform: 'squarespace' });
assert.ok(!sq.rec.dismiss && !sq.marks.box.length, 'Squarespace is left as it was');
console.log('ok: a close button that takes its own pinned box off the page works in the copy');
process.exit(0);
