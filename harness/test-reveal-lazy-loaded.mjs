// A lazy picture held at its entrance's start pose off to the side, inside a part that clips what lies outside it, is never loaded by the browser:
// Branchspace's third picture at the foot of its phone page waited left of the window and never showed (Webflow,
// 2026-12-26). The entrance player loads such pictures once their part is within 1,500 px below the window
// (build.mjs revealScript, PRESERVE_OFF=revealLazyLoaded); the test reads the switch it makes on the picture. Usage: node test-reveal-lazy-loaded.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const rec = JSON.stringify({ a: [{ k: [{ offset: 0, transform: 'translateX(-400px)' }, { offset: 1, transform: 'none' }], d: 400, e: 'linear' }], f: 0.3, st: 0 }).replace(/"/g, '&quot;');
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'revealLazyLoaded'; else delete process.env.PRESERVE_OFF;
  process.env.PRESERVE_PLATFORM = 'webflow';
  const { revealScript } = await import('./build.mjs?' + (off ? 'off' : 'on'));
  const html = `<!doctype html><html><body style="margin:0"><div style="height:4000px"></div>`
    + `<div style="position:relative;overflow:hidden;height:300px"><img id="pic" loading="lazy" src="http://pv.test/a.png" style="position:absolute;left:-31px;top:0;height:134px;overflow:clip" data-pv-reveal="${rec}"></div>`
    + `<div style="height:300px"></div>${revealScript()}</body></html>`;
  const b = await launch();
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.route('http://pv.test/**', (r) => r.fulfill(/\.png$/.test(r.request().url()) ? { status: 200, contentType: 'image/png', body: png } : { status: 200, contentType: 'text/html', body: html }));
    await p.goto('http://pv.test/'); await p.waitForTimeout(300);
    const at = () => p.evaluate(() => { const e = document.getElementById('pic'); return { lazy: e.getAttribute('loading'), left: Math.round(e.getBoundingClientRect().left) }; });
    const far = await at();
    for (let y = 0; y <= 2200; y += 200) { await p.evaluate((s) => scrollTo(0, s), y); await p.waitForTimeout(60); }
    await p.waitForTimeout(200);
    return { far, near: await at() };
  } finally { await b.close(); }
};
const on = await run(false);
assert.equal(on.far.lazy, 'lazy', 'far below the window the picture is left to load lazily');
assert.equal(on.near.lazy, 'eager', 'within 1,500 px below the window it is loaded');
assert.equal(on.near.left, -431, 'while it still waits at its start pose, off to the side');
const off = await run(true);
assert.equal(off.near.lazy, 'lazy', 'switched off, it is left lazy');
console.log('reveal lazy loaded: ok');
process.exit(0);
