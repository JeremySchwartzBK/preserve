// On every platform but Squarespace a page is told the kind of machine an ordinary visitor has, not the Linux server
// we run on: "speed booster" apps switch off every script for a browser whose navigator.platform says x86_64 Linux
// (Craft a Brew's page reached us with its scripts never run; Flash Speed app, 2026-12-10). Squarespace: as before.
// Usage: node test-visitor-platform.mjs
import assert from 'node:assert/strict';
const was = process.env.PRESERVE_PLATFORM;
const { launch, PROFILES } = await import('./lib.mjs');
const read = async (platform) => {
  if (platform) process.env.PRESERVE_PLATFORM = platform; else delete process.env.PRESERVE_PLATFORM;
  const b = await launch();
  try {
    const phone = await (await b.newContext({ ...PROFILES.mobile.context })).newPage(), desk = await b.newPage({ viewport: { width: 1200, height: 800 } });
    // The page's own first script sees it, also in a frame.
    await desk.setContent('<script>window.seen = navigator.platform</script><iframe srcdoc="<script>parent.inFrame = navigator.platform</script>"></iframe>'); await desk.waitForTimeout(300);
    return [await phone.evaluate(() => navigator.platform), await desk.evaluate(() => [window.seen, window.inFrame, /Linux/.test(navigator.userAgent)])];
  } finally { await b.close(); }
};
try {
  assert.deepEqual(await read('shopify'), ['iPhone', ['MacIntel', 'MacIntel', true]], 'a visitor\'s machine; the user agent is left alone');
  const sq = await read('');
  assert.ok(/Linux/.test(sq[0]) && /Linux/.test(sq[1][0]), 'unchanged on Squarespace: ' + JSON.stringify(sq));
  console.log('visitor platform: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; }
process.exit(0);
