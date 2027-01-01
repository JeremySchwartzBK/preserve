// The recorded widths (data-pv-ws) let go of a value another part of the build drives (no browser).
// 1. A photo fitted to its box: its recorded place and size go, anything else recorded stays.
// 2. A slide in a timed round: the name the round turns over goes, another name stays.
// Usage: node test-width-one-driver.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { fitPhotos, settleTimedParts } from './build.mjs';

const esc = (o) => JSON.stringify(o).replace(/"/g, '&quot;'), at = (v) => [[1024, v[0]], [1440, v[1]]];
const photo = (T) => `<img data-pv-fit="cover 50% 50%" style="left:0px;top:0px;width:1440px;height:900px" data-pv-ws="${esc({ '~': 1440, ...T })}">`;
const place = { left: at(['-163px', '0px']), width: at(['1350px', '1440px']) };
const fit = (T) => { const $ = cheerio.load(photo(T)); fitPhotos($, false); return $('img'); };
assert.match(fit(place).attr('style'), /left:0;top:0;width:100%;height:100%;object-fit:cover/);
assert.equal(fit(place).attr('data-pv-ws'), undefined, 'nothing left to drive');
assert.deepEqual(Object.keys(JSON.parse(fit({ ...place, opacity: at(['0', '1']) }).attr('data-pv-ws'))), ['~', 'opacity']);

const round = () => {
  const s = (k) => esc({ v: ['on'], s: [0, 1, 2].map((i) => (i === k ? ['on'] : [])) });
  const $ = cheerio.load(`<html data-pv-tparts="${esc({ n: 3, cur: 0, dt: [2000, 2000, 2000] })}"><body>${[0, 1, 2].map((k) => `<p class="${k ? '' : 'on'}" data-pv-tp="${s(k)}" data-pv-ws="${esc({ '~': 1440, '.on': at(['1', '']), '.narrow': at(['1', '']) })}">x</p>`).join('')}</body></html>`);
  assert.ok(settleTimedParts($) > 0); return $('p').toArray().map((e) => Object.keys(JSON.parse($(e).attr('data-pv-ws'))));
};
for (const k of round()) assert.deepEqual(k, ['~', '.narrow'], 'the round\'s own name is gone');

// 3. A round of slides in order opens on its first slide, whichever was up when saved; one out of order does not.
const opens = (order) => {
  const $ = cheerio.load(`<html data-pv-tparts="${esc({ n: 3, cur: 0, dt: [2000, 2000, 2000] })}"><body>${order.map((k) => `<p data-pv-tp="${esc({ v: ['on'], s: [0, 1, 2].map((i) => (i === k ? ['on'] : [])) })}">x</p>`).join('')}</body></html>`);
  settleTimedParts($); return [$('p').toArray().findIndex((e) => $(e).hasClass('on')), JSON.parse($('html').attr('data-pv-tparts')).cur];
};
assert.deepEqual(opens([2, 0, 1]), [0, 2], 'saved on the second slide, opens on the first');
assert.deepEqual(opens([2, 1, 0]), [2, 0], 'not a row in order: as saved');

process.env.PRESERVE_OFF = 'fitOwnsPlace,roundOwnsName,roundFromFirst';
assert.deepEqual(opens([2, 0, 1]), [1, 0]);
assert.ok(fit(place).attr('data-pv-ws').includes('left'));
assert.ok(round()[0].includes('.on'));
console.log('test-width-one-driver ok');
