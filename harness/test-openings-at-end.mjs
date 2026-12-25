// A part given its opening stands at that opening's end when the page is saved: Hadrian's two buttons under the hero
// were drawn again by the site in their start look (unseen, moved down) and saved so; the copy's reveal script passes
// over a part that is unseen, and the hero had no buttons (custom-built sites, round 4, 2026-12-23). A part at its end
// already, a scroll entrance (not an opening) and a pseudo-element's opening are left as they are.
// Usage: node test-openings-at-end.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { openingsAtEnd } from './capture.mjs';

const rv = (f, k, pe) => JSON.stringify({ a: [{ k, d: 500, dl: 0, e: 'linear', n: 1, ...(pe ? { pe } : {}) }], f, st: 500 }).replace(/"/g, '&quot;');
const fade = [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }];
const rise = [{ offset: 0, opacity: '0', transform: 'translateY(10px)' }, { offset: 1, opacity: '1', transform: 'none' }];
const browser = await launch();
const p = await browser.newPage();
await p.setContent(`<!doctype html>
<div id="a" style="opacity:0;transform:translateY(10px)" data-pv-reveal="${rv(-3, fade)}">a</div>
<div id="b" style="opacity:0;transform:translateY(10px)" data-pv-reveal="${rv(-3, rise)}">b</div>
<div id="c" data-pv-reveal="${rv(-3, fade)}">c</div>
<div id="d" style="opacity:0" data-pv-reveal="${rv(0.2, fade)}">d</div>
<div id="e" style="opacity:0" data-pv-reveal="${rv(-3, fade, '::before')}">e</div>`);
assert.equal(await p.evaluate(openingsAtEnd), 2, 'two openings were saved away from their end');
const look = await p.evaluate(() => Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((i) => { const s = getComputedStyle(document.getElementById(i)); return [i, s.opacity + ' ' + s.transform]; })));
assert.equal(look.a, '1 matrix(1, 0, 0, 1, 0, 10)', 'what the opening names is put at its end, the rest is left: ' + look.a);
assert.equal(look.b, '1 none', 'all it names: ' + look.b);
assert.equal(look.c, '1 none', 'one at its end is left');
assert.equal(look.d.split(' ')[0], '0', 'a scroll entrance is left to start unseen');
assert.equal(look.e.split(' ')[0], '0', "a pseudo-element's opening is left");
await browser.close();
console.log('openings at end: ok');
