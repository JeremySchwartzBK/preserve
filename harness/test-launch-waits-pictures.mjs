// Our browser is started so that drawing waits for pictures (lib.mjs launchArgs, "photoWaitsPictures"). A browser
// fills a large picture in a moment after the rest of the page is drawn, and the check's whole-page photo, taken in
// between on a busy machine, had bare places where the page shows pictures: Penny Skateboards' phone copy was held
// three times for 14% of the page differing (Shopify round 5, 2026-12-25). The race cannot be staged in a test, so
// this one holds the switch in place: on for other platforms, off on Squarespace and with the rule off, and a
// browser started with it opens a page and takes a whole-page photo with the picture in it.
// Usage: node test-launch-waits-pictures.mjs
import assert from 'node:assert/strict';
import sharp from 'sharp';
const { launch, launchArgs, fullPageShot } = await import('./lib.mjs');
const FLAG = '--disable-checker-imaging';
const keep = { p: process.env.PRESERVE_PLATFORM, o: process.env.PRESERVE_OFF };
try {
  process.env.PRESERVE_PLATFORM = 'shopify'; delete process.env.PRESERVE_OFF;
  assert.ok(launchArgs().includes(FLAG), 'other platforms: drawing waits for pictures');
  assert.ok(launchArgs().some((a) => /disable-features=.*JXLImageFormat/.test(a)), 'the other switches are still there');
  process.env.PRESERVE_OFF = 'photoWaitsPictures';
  assert.ok(!launchArgs().includes(FLAG), 'switch off: as before');
  delete process.env.PRESERVE_OFF; process.env.PRESERVE_PLATFORM = 'squarespace';
  assert.ok(!launchArgs().includes(FLAG), 'Squarespace: as before');
  delete process.env.PRESERVE_PLATFORM;
  assert.ok(!launchArgs().includes(FLAG), 'no platform named: as before');
  process.env.PRESERVE_PLATFORM = 'shopify';
  const DARK = (await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#000000' } }).png().toBuffer()).toString('base64');
  const b = await launch();
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 1 });
    await p.setContent(`<body style="margin:0;background:#fff"><div style="height:3000px"></div><img decoding="async" src="data:image/png;base64,${DARK}" style="display:block;width:390px;height:260px">`);
    await p.evaluate(() => document.images[0].decode());
    const png = await fullPageShot(p, {});
    const { data } = await sharp(png).extract({ left: 195, top: 3130, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    assert.ok(data[0] < 12, 'a browser started this way photographs the page with its picture: ' + data[0]);
  } finally { await b.close(); }
  console.log('launch waits pictures: ok');
} finally { if (keep.p == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = keep.p; if (keep.o == null) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = keep.o; }
process.exit(0);
