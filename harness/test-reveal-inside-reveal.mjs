// A part with an entrance of its own inside a part that has one too (a section that fades in, its words then sliding
// in one after the other; the newsletter section at the foot of Tenn Travel's page, Shopify round 4, 2026-12-22).
// The words start a little below the window's edge, so their record reads as one that began before they were on
// screen, and such a record is left out where the part is held unseen by its own styles. The section, already set
// waiting at its first frame by the reveal script, made the words count as unseen, and they were simply there when
// the section faded in. Unseen is now judged before anything is set waiting. A part that its own styles do hold
// unseen is still left to whatever else brings it in. Usage: node test-reveal-inside-reveal.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { REVEAL_SCRIPT } from './build.mjs';
const mark = (k, f, dl = 0) => JSON.stringify({ a: [{ k, d: 600, dl, e: 'linear', n: 1 }], f, st: 0 }).replace(/"/g, '&quot;');
const fade = [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }], slide = [{ offset: 0, opacity: '0', transform: 'matrix(1, 0, 0, 1, 0, 20)' }, { offset: 1, opacity: '1', transform: 'none' }];
const html = `<!doctype html><style>body{margin:0}</style><div style="height:1400px">The page above</div>
<section id="sec" style="height:500px;background:#eee" data-pv-reveal="${mark(fade, 0.2)}"><div style="height:120px"></div><div id="words" style="height:80px;background:#36c" data-pv-reveal="${mark(slide, -0.05, 200)}">Be the first to know</div></section>
<div id="own" style="height:60px;opacity:0"><i id="in" data-pv-reveal="${mark(fade, -0.05)}">held by its own styles</i></div>
<div style="height:900px"></div>${REVEAL_SCRIPT}`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await sleep(300);
const read = (id) => page.evaluate((id) => { const e = document.getElementById(id), c = getComputedStyle(e); return [+c.opacity, new DOMMatrix(c.transform).m42, e.getAnimations().length]; }, id);
const before = await read('words'), own = await read('in');
await page.evaluate(() => scrollTo(0, 1100)); await sleep(520);
const mid = await read('words'); await sleep(900); const end = await read('words');
await browser.close();
assert.ok(before[0] === 0 && before[2] > 0, `the words wait at their first frame until the section is reached (${before})`);
assert.ok(mid[0] > 0.1 && mid[0] < 0.95 && mid[1] > 1, `and slide in once it is (${mid})`);
assert.ok(end[0] === 1 && end[1] === 0 && end[2] === 0, `ending as the page has them (${end})`);
assert.ok(own[2] === 0, `a part its own styles hold unseen is left alone (${own})`);
console.log('reveal inside reveal: ok');
