// A part with a timed entrance whose scroll record changes across one step only keeps the entrance alone; one whose
// record changes over several steps (it follows the scroll) keeps both, and so does one with no entrance. Drinkzello's
// line masks (Webflow thread, 2026-12-26). build.mjs revealOverStep, PRESERVE_OFF=revealOverStep.
// Usage: node test-reveal-over-step.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
process.env.PRESERVE_PLATFORM = 'any';
const { revealOverStep } = await import('./build.mjs');
const rec = (k) => JSON.stringify(k).replace(/"/g, '&quot;');
const rv = rec({ a: [{ k: [{ offset: 0, width: '350px' }, { offset: 1, width: '0px' }], d: 650 }] });
const page = () => cheerio.load(`<body>
<span id="step" data-pv-reveal="${rv}" data-pv-scroll="${rec([[-3844, 'none', 1, 0, 100], [-468, 'none', 1, 0, 100], [-257, 'none', 1, 0, 0], [7525, 'none', 1, 0, 0]])}" data-pv-scroll-w="%"></span>
<span id="tail" data-pv-reveal="${rv}" data-pv-scroll="${rec([[-3973, 'none', 1, 0, 100], [-597, 'none', 1, 0, 100], [-386, 'none', 1, 0, 3.31], [-175, 'none', 1, 0, 0], [7396, 'none', 1, 0, 0]])}" data-pv-scroll-w="%"></span>
<span id="scrub" data-pv-reveal="${rv}" data-pv-scroll="${rec([[0, 'none', 1, 0, 100], [200, 'none', 1, 0, 70], [400, 'none', 1, 0, 40], [600, 'none', 1, 0, 0]])}" data-pv-scroll-w="%"></span>
<span id="plain" data-pv-scroll="${rec([[0, 'none', 1, 0, 100], [200, 'none', 1, 0, 0], [400, 'none', 1, 0, 0]])}" data-pv-scroll-w="%"></span>
</body>`);
let $ = page();
assert.equal(revealOverStep($), 2, 'the two one-step parts');
assert.equal($('#step').attr('data-pv-scroll'), undefined, 'one step: the scroll record goes');
assert.equal($('#step').attr('data-pv-scroll-w'), undefined, 'with its unit');
assert.ok($('#step').attr('data-pv-reveal'), 'and the entrance stays');
assert.equal($('#tail').attr('data-pv-scroll'), undefined, 'two steps side by side (the move\'s last moment caught): goes too');
assert.ok($('#scrub').attr('data-pv-scroll'), 'a record over several steps follows the scroll: kept');
assert.ok($('#plain').attr('data-pv-scroll'), 'no entrance: kept');
process.env.PRESERVE_OFF = 'revealOverStep'; $ = page();
assert.equal(revealOverStep($), 0, 'switch off: nothing');
assert.ok($('#step').attr('data-pv-scroll'));
console.log('ok test-reveal-over-step');
