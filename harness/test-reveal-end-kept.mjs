// A Framer page resets its appear effects whenever the window changes, so Amby's cards and headings, shown when the
// page opened, were read at every other width and on the way back as not yet shown. Two things then hid them in the
// copy: a per-width table of "hidden at every width" (capture.mjs widthSizes), and our entrance letting go of the part
// at its end, back to the hidden look it was saved in (build.mjs revealScript). The cards rose into view as you
// scrolled and vanished at once; most of the desktop copy stood empty (custom-built sites, every round, 2026-12-24).
// A value that reads the same at every width now gets no table (PRESERVE_OFF=wsAllSame), and a played entrance
// stays at its end (PRESERVE_OFF=revealEndKept).
// Usage: node test-reveal-end-kept.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');
const { revealScript } = await import('./build.mjs');

const SITE = `<!doctype html><body style="margin:0"><div id="card" style="height:200px;background:#36c;opacity:1;transform:none"></div><div id="w" style="height:50px;width:720px"></div><script>
addEventListener('resize',function(){var c=document.getElementById('card');c.style.opacity='0';c.style.transform='translateY(24px)';document.getElementById('w').style.width=(innerWidth/2)+'px'})</script></body>`;
const browser = await launch();
try {
  const run = async () => {
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await live.goto('https://site.test/'); await sleep(300);
    await widthSizes(live, 'desktop');
    const ws = await live.evaluate(() => document.getElementById('card').getAttribute('data-pv-ws'));
    await live.close(); return ws;
  };
  const ws = await run();
  assert.ok(!ws || !/opacity/.test(ws), 'no per-width table for a value that is the same at every width: ' + ws);
  process.env.PRESERVE_OFF = 'wsAllSame';
  const wsOff = await run();
  delete process.env.PRESERVE_OFF;
  assert.ok(/opacity/.test(wsOff || ''), 'switch off: the table of "hidden at every width" is made, as before: ' + wsOff);

  // The copy: a part saved hidden, with an entrance that shows it once it is half way up the window.
  const rv = JSON.stringify({ a: [{ k: [{ offset: 0, opacity: '0', transform: 'matrix(1, 0, 0, 1, 0, 24)' }, { offset: 1, opacity: '1', transform: 'none' }], d: 300, dl: 0, e: 'linear', n: 1 }], f: 0.5, st: 0 }).replace(/"/g, '&quot;');
  const COPY = (script) => `<!doctype html><body style="margin:0"><div style="height:1400px"></div><div id="card" style="height:200px;background:#36c;opacity: 0; transform: translateY(24px);" data-pv-reveal="${rv}"></div><div style="height:1400px"></div>${script}</body>`;
  const watch = async (script) => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: COPY(script) }));
    await p.goto('https://copy.test/'); await sleep(300);
    await p.evaluate(() => scrollTo(0, 1000)); await sleep(1200);
    const o = await p.evaluate(() => getComputedStyle(document.getElementById('card')).opacity); await p.close(); return o;
  };
  assert.equal(await watch(revealScript()), '1', 'the entrance plays and the card stays shown');
  process.env.PRESERVE_OFF = 'revealEndKept';
  assert.equal(await watch(revealScript()), '0', 'switch off: it falls back to its saved hidden look, as before');
  delete process.env.PRESERVE_OFF;
  // On Squarespace too (no platform named), with its own switch.
  delete process.env.PRESERVE_PLATFORM;
  assert.equal(await watch(revealScript()), '1', 'with no platform named the card stays shown too');
  process.env.PRESERVE_OFF = 'revealEndKeptAll';
  assert.equal(await watch(revealScript()), '0', 'its switch off: back to the saved hidden look');
  delete process.env.PRESERVE_OFF; process.env.PRESERVE_PLATFORM = 'any';
  console.log('reveal end kept: ok');
} finally { await browser.close(); }
