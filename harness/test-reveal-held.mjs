// An entrance on a property a rule marked "!important" holds (Squarespace's site-wide fade-in, carried into our
// stylesheet as "opacity: 1 !important": the first screen opened with everything already there; Ryan Matthew Cohn,
// 2026-12-12). A browser animation cannot move such a property, so the reveal script writes it frame by frame, and
// takes its hand off at the end. One beside it, not held, plays as a plain animation. Usage: node test-reveal-held.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { REVEAL_SCRIPT } from './build.mjs';
const mark = (k) => JSON.stringify({ a: [{ k, d: 1000, dl: 0, e: 'linear', n: 1 }], f: -3, st: 0 }).replace(/"/g, '&quot;');
const html = `<!doctype html><style>body{margin:0}.z{opacity:1!important;transform:none!important}div{width:200px;height:100px;background:#36c}</style>
<div id="a" class="z" data-pv-reveal="${mark([{ offset: 0, opacity: '0', transform: 'matrix(1, 0, 0, 1, 0, 40)' }, { offset: 1, opacity: '1', transform: 'none' }])}"></div>
<div id="b" style="opacity:0.8" data-pv-reveal="${mark([{ offset: 0, opacity: '0' }, { offset: 1, opacity: '0.8' }])}"></div>${REVEAL_SCRIPT}`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await sleep(450);
const read = () => page.evaluate(() => ['a', 'b'].map((id) => { const e = document.getElementById(id), c = getComputedStyle(e); return [+c.opacity, new DOMMatrix(c.transform).m42, e.getAttribute('style') || '']; }));
const mid = await read(); await sleep(1100); const end = await read();
await browser.close();
assert.ok(mid[0][0] > 0.15 && mid[0][0] < 0.85 && mid[0][1] > 5 && mid[0][1] < 35, `the held part fades and slides all the same (${mid[0]})`);
assert.ok(mid[1][0] > 0.1 && mid[1][0] < 0.7, `the free part plays as before (${mid[1]})`);
assert.ok(end[0][0] === 1 && end[0][1] === 0 && end[0][2] === '', `at the end the held part is left as the page has it (${end[0]})`);
assert.ok(Math.abs(end[1][0] - 0.8) < 0.01 && /opacity:\s*0\.8/.test(end[1][2]), `and the free part keeps its own style (${end[1]})`);
console.log('reveal held: ok');
