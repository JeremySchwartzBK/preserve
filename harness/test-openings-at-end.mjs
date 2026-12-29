// A part given its opening stands at that opening's end when the page is saved: Hadrian's two buttons under the hero
// were drawn again by the site in their start look (unseen, moved down) and saved so; the copy's reveal script passes
// over a part that is unseen, and the hero had no buttons (custom-built sites, round 4, 2026-12-23). A part at its end
// already, a scroll entrance (not an opening) and a pseudo-element's opening are left as they are. A part held at its
// end only by an animation of the page's own, over a look written as hidden (Framer's appear effects at 0.001; Petra
// Labs' headline, 2026-12-25), gets the end written too; with PRESERVE_OFF=openingsInlineEnd it does not.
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
<div id="e" style="opacity:0" data-pv-reveal="${rv(-3, fade, '::before')}">e</div>
<div id="f" style="opacity:0.001" data-pv-reveal="${rv(-3, fade)}">f</div>
<script>document.getElementById('f').animate([{opacity:0.001},{opacity:1}],{duration:1,fill:'forwards'})</script>`);
await p.waitForTimeout(100);
assert.equal(await p.evaluate(() => document.getElementById('f').style.opacity), '0.001');
// A line a timer shows and hides (Glacier's "Happy New Year", 2026-12-29): its turn ending is no opening.
await p.evaluate((r) => { const g = document.createElement('p'); g.id = 'g'; g.setAttribute('data-pv-tp', '{"v":["is-out"],"s":[["is-out"],[]]}'); g.setAttribute('data-pv-reveal', r); document.body.append(g); }, rv(-3, [...fade].reverse().map((k, i) => ({ ...k, offset: i }))).replace(/&quot;/g, '"'));
assert.equal(await p.evaluate(openingsAtEnd, [false, false, true]), 2, 'the timed line is left alone');
assert.equal(await p.evaluate(() => document.getElementById('g').style.opacity), '', 'nothing is written on it');
await p.evaluate(() => { for (const i of ['a', 'b']) document.getElementById(i).style.cssText = 'opacity:0;transform:translateY(10px)'; });
assert.equal(await p.evaluate(openingsAtEnd, [false, false]), 3, 'the rule off: it is written away, as before');
await p.evaluate(() => { document.getElementById('g').remove(); for (const i of ['a', 'b']) document.getElementById(i).style.cssText = 'opacity:0;transform:translateY(10px)'; });
assert.equal(await p.evaluate(openingsAtEnd, [false, false]), 2, 'with the switch off, two openings were saved away from their end');
assert.equal(await p.evaluate(() => document.getElementById('f').style.opacity), '0.001', 'and the one held by its own animation is left');
assert.equal(await p.evaluate(openingsAtEnd), 1, 'with it on, the one held by its own animation is written too');
assert.equal(await p.evaluate(() => document.getElementById('f').style.opacity), '1', 'at its end');
const look = await p.evaluate(() => Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((i) => { const s = getComputedStyle(document.getElementById(i)); return [i, s.opacity + ' ' + s.transform]; })));
assert.equal(look.a, '1 matrix(1, 0, 0, 1, 0, 10)', 'what the opening names is put at its end, the rest is left: ' + look.a);
assert.equal(look.b, '1 none', 'all it names: ' + look.b);
assert.equal(look.c, '1 none', 'one at its end is left');
assert.equal(look.d.split(' ')[0], '0', 'a scroll entrance is left to start unseen');
assert.equal(look.e.split(' ')[0], '0', "a pseudo-element's opening is left");
await browser.close();
console.log('openings at end: ok');
