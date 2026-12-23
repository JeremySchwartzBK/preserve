// A phone page with something wider than the screen gets a wider layout window (481 by 1039 on a 390 by 844 phone).
// The copy's phone page clips sideways at its root, so capture and the check give the live page the same clip first
// and both are the phone's own window (Gaia Baby, Shopify working set, 2026-12-22). Usage: node test-phone-root-clip.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, PROFILES, phoneRootClip } = await import('./lib.mjs');
const PAGE = (w) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div style="width:${w}px;height:200px;background:#57a"></div><div id="pin" style="height:100vh">pinned</div><div style="height:3000px">page</div></body>`;
const b = await launch();
try {
  const open = async (w, ctx = { ...PROFILES.mobile.context, deviceScaleFactor: 1 }) => { const p = await (await b.newContext(ctx)).newPage(); await p.setContent(PAGE(w)); await p.waitForTimeout(200); return p; };
  const win = (p) => p.evaluate(() => [innerWidth, innerHeight, document.getElementById('pin').offsetHeight]);
  let p = await open(480);
  assert.notDeepEqual(await win(p), [390, 844, 844], 'the overhang widens the window');
  assert.equal(await phoneRootClip(p), true);
  assert.deepEqual(await win(p), [390, 844, 844], 'with the clip it is the phone\'s window, and a window-tall part is as tall as the phone');
  p = await open(300);
  assert.equal(await phoneRootClip(p), false, 'a page that fits is left alone');
  p = await open(2000, { viewport: { width: 1440, height: 900 } });
  assert.equal(await phoneRootClip(p), false, 'desktop windows are left alone');
  process.env.PRESERVE_OFF = 'phoneRootClip';
  p = await open(480); assert.equal(await phoneRootClip(p), false, 'rule off');
  delete process.env.PRESERVE_OFF;
  console.log('phone root clip: ok');
} finally { await b.close(); }
