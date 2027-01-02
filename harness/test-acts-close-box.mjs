// A window that a press opens by restyling a layer already in the page, whose close control is a plain box the site
// named "close_modal" (a div with a drawn x, no label, not a button). The capture found the window to close on
// Escape, so nothing else was looked for, and on a phone, with no Escape key, the visitor was left under a window
// over the whole page (Capital Group's film window, 2026-12-23). The copy's player (build.mjs ACT_SCRIPT) now
// lets such a box close the window. A box so named outside the window, and the window's own content, do not.
// Made-up page. Usage: node test-acts-close-box.mjs
import assert from 'node:assert/strict';
import { launch, PROFILES } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const acts = [{ k: 'c', t: ['b'], ch: { w: { s: { opacity: [null, '1'], 'pointer-events': [null, 'auto'] } } }, add: [], u: { esc: true } }];
const page0 = (off) => `<!doctype html><html><body style="margin:0;height:1500px"><div data-pv-at="b" id="b" style="position:absolute;left:20px;top:20px;width:120px;height:40px;background:#dd8;cursor:pointer">Watch</div>
<div class="close-banner" id="other" style="position:absolute;left:200px;top:20px;width:40px;height:40px;background:#8dd"></div>
<style>#w{opacity:0;pointer-events:none}</style><div id="w" data-pv-at="w" style="position:fixed;inset:0;background:#000;z-index:50"><div id="body" style="position:absolute;left:100px;top:100px;width:400px;height:200px;background:#335"></div>
<div class="close_modal" id="x" style="position:absolute;right:20px;top:20px;width:40px;height:40px"><div class="close_modal--icon"><svg width="40" height="40"><path d="M5 5L35 35M35 5L5 35" stroke="#fff"/></svg></div></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${off ? '<script>window.__pvNoShutBox=1</script>' : ''}${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const run = async (off, change = (h) => h) => {
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } }); await p.setContent(change(page0(off))); await p.waitForTimeout(300);
    const open = () => p.evaluate(() => getComputedStyle(document.getElementById('w')).opacity === '1');
    const out = [await open()];
    await p.mouse.click(80, 40); await p.waitForTimeout(400); out.push(await open());
    await p.mouse.click(300, 200); await p.waitForTimeout(400); out.push(await open());   // the window's own content
    await p.mouse.click(760, 40); await p.waitForTimeout(400); out.push(await open());    // the x, on its drawn lines' box
    await p.close(); return out;
  };
  assert.deepEqual(await run(false), [false, true, true, false], 'the press opens the window, a press on its content leaves it open, the box named as its close control closes it');
  assert.deepEqual(await run(true), [false, true, true, true], 'with the rule off the box does nothing, as before');
  // Named in one word, "closeMenu" (Rawls' phone menu, 2026-12-30).
  const one = (h) => h.replace('class="close_modal"', 'class="closeMenu scheme-2"').replace('class="close_modal--icon"', 'class="drawn"');
  assert.deepEqual(await run(false, one), [false, true, true, false], 'a box named in one word closes it too');
  assert.deepEqual(await run(false, (h) => one(h).replace('<script type', '<script>window.__pvNoShutOneWord=1</script><script type')), [false, true, true, true], 'and does nothing with that rule off');
  // Named by its label and a mark only (Homebred's phone menu, 2026-12-30).
  const mark = (h) => h.replace('class="close_modal"', 'aria-label="close" data-off-canvas--close=""').replace('class="close_modal--icon"', 'class="drawn"');
  assert.deepEqual(await run(false, mark), [false, true, true, false], 'a box that only its label names closes it too');
  assert.deepEqual(await run(false, (h) => mark(h).replace('<script type', '<script>window.__pvNoShutMark=1</script><script type')), [false, true, true, true], 'and does nothing with that rule off');
  // While recording: a box named "close" that is wider than the x button in it. Its middle is bare, so the button is
  // pressed (Alias Mae's search panel, 2027-01-02; other platforms). Escape and a press elsewhere do nothing there.
  const SITE = `<!doctype html><html><body style="margin:0;height:1500px;background:#fff"><button id="s" type="button" style="position:absolute;left:600px;top:10px;width:90px;height:40px">Search</button>
<style>#pop{position:fixed;inset:0 0 auto 0;height:600px;background:#246;z-index:9;visibility:hidden}#pop.is-visible{visibility:visible}</style>
<div id="pop"><div class="panel__close" style="position:absolute;left:800px;top:20px;width:260px;height:60px"><button type="button" aria-label="Close" id="x" style="width:40px;height:60px">x</button></div></div>
<script src="https://theme.test/site.js"></script></body></html>`;
  const THEME = `document.addEventListener('DOMContentLoaded',function(){var p=document.getElementById('pop');document.getElementById('s').addEventListener('click',function(){p.classList.add('is-visible')});document.getElementById('x').addEventListener('click',function(){p.classList.remove('is-visible')})});`;
  const record = async (env, theme = THEME) => {
    Object.assign(process.env, env); const ctx = await browser.newContext({ ...PROFILES.desktop.context });
    try {
      await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
      await ctx.route('https://theme.test/**', (r) => r.fulfill({ contentType: 'text/javascript', body: theme }));
      await ctx.addInitScript(LISTEN_INIT); const p = await ctx.newPage(); await p.goto('https://site.test/'); await p.waitForTimeout(300);
      const r = await recordInteractions(p, 'desktop'); return { x: await p.getAttribute('#x', 'data-pv-at'), u: (r.states || []).filter((x) => x.k === 'c').map((x) => x.u), skipped: r.skipped || {} };
    } finally { await ctx.close(); for (const k in env) delete process.env[k]; }
  };
  const got = await record({ PRESERVE_PLATFORM: 'shopify' });
  assert.equal(got.u.length, 1, 'the panel is kept: ' + JSON.stringify(got)); assert.ok(got.x && got.u[0].close === got.x, 'closed by the button in the box: ' + JSON.stringify(got));
  const was = await record({ PRESERVE_PLATFORM: 'shopify', PRESERVE_OFF: 'closeInside' });
  assert.equal(was.u.length, 0, 'with the rule off it is left out: ' + JSON.stringify(was)); assert.equal(was.skipped['opens over the page and does not close'], 1);
  // And a sign-up window an app shows while the panel is open, over its x: the press meant for the x only shut that window.
  const LATE = THEME.replace("p.classList.add('is-visible')", "p.classList.add('is-visible');if(!window.seen){window.seen=1;addEventListener('keydown',function(){setTimeout(function(){var d=document.createElement('div');d.className='signup-popup';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.style.cssText='position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.5)';d.innerHTML='<form style=\"margin:200px auto;width:400px;background:#fff;padding:40px\">Join our newsletter for 15% off<input type=email placeholder=\"Email address\"><button type=button>Sign up</button></form>';d.addEventListener('click',function(){d.remove()});document.body.appendChild(d)},300)},{once:true})}");
  const late = await record({ PRESERVE_PLATFORM: 'shopify' }, LATE);
  assert.ok(late.x && late.u.some((u) => u.close === late.x), 'kept though a sign-up window came over its x: ' + JSON.stringify(late));
  const lateWas = await record({ PRESERVE_PLATFORM: 'shopify', PRESERVE_OFF: 'latePopupAtClose' }, LATE);
  assert.ok(!lateWas.u.some((u) => u.close === lateWas.x && lateWas.x), 'with that rule off it is left out: ' + JSON.stringify(lateWas));
  const sq = await record({});
  assert.equal(sq.u.length, 0, 'a Squarespace page is recorded as before: ' + JSON.stringify(sq));
  console.log('ok: a plain box the site named as a window\'s close control closes it in the copy');
} finally { await browser.close(); }
process.exit(0);
