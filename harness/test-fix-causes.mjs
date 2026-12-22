// The cause list (fix-causes.mjs): fixes written for single Preserves are grouped by cause, a cause in our shared code
// with a kept fix is marked for a shared fix, and a merged shared fix closes exactly the sightings it lists.
// Usage: node test-fix-causes.mjs
import assert from 'node:assert/strict';
import { group, keyOf, report, firstCopy } from './fix-causes.mjs';

const c = (where, part, extra = {}) => ({ where, part, what: 'x', general: true, touched: [], ...extra });
// What a fix edited names the cause, whatever the model called it.
assert.equal(keyOf(c('capture', 'gallery thing', { touched: ['preserve-gallery'] })), 'our-script:preserve-gallery');
assert.equal(keyOf(c('our-script', 'preserve-ticker')), 'our-script:preserve-ticker');
assert.equal(keyOf(c('capture', 'Carousel box height')), 'capture:carousel-box-height');
assert.equal(keyOf(null), null);

const s = (id, site, cause, kept = true, at = '2026-12-01T00:00:00Z') => ({ id, site, cause, kept, at, note: 'n', summary: 's' });
const sightings = [
  s('a', 'one.com', c('our-script', 'preserve-gallery')),                       // shared code, kept: draft
  s('b', 'two.com', c('capture', 'booking frame'), false),                      // shared code, nothing kept: gap
  s('c', 'one.com', c('site-code', 'owner slider')),                            // one site's own code: watch
  s('d', 'two.com', c('site-code', 'owner menu')), s('e', 'three.com', c('site-code', 'owner menu')), // two sites: draft
  s('f', 'one.com', c('our-script', 'preserve-ticker')),                        // covered by a merged fix: solved
  s('g', 'one.com', c('our-script', 'preserve-grain'), true, '2026-11-01T00:00:00Z'),
  s('h', 'four.com', c('our-script', 'preserve-grain'), true, '2026-12-05T00:00:00Z'), // after the shared fix went live: back
  s('i', 'one.com', c('not-found', 'x'), false), s('j', 'one.com', null, false),
];
const solved = [{ key: 'our-script:preserve-ticker', pr: 1, covers: ['f'], since: null }, { key: 'our-script:preserve-grain', pr: 2, covers: ['g'], since: '2026-12-02T00:00:00Z' }];
const g = group(sightings, solved);
const next = Object.fromEntries(g.groups.map((x) => [x.key, x.next]));
assert.deepEqual(next, { 'our-script:preserve-grain': 'back', 'our-script:preserve-gallery': 'draft', 'site-code:owner-menu': 'draft', 'capture:booking-frame': 'gap', 'site-code:owner-slider': 'watch', 'our-script:preserve-ticker': 'solved' });
assert.equal(g.groups[0].key, 'our-script:preserve-grain', 'a cause seen again after its shared fix comes first');
assert.equal(g.notFound, 1); assert.equal(g.unlabelled, 1);
// A cause not yet live (no since) closes only the sightings it lists: a new one reopens the group.
assert.equal(group([...sightings, s('k', 'five.com', c('our-script', 'preserve-ticker'))], solved).groups.find((x) => x.key === 'our-script:preserve-ticker').next, 'draft');
// With the bar at one site, a one-site cause in the owner's own code is drafted too.
assert.equal(group(sightings, solved, { minSites: 1 }).groups.find((x) => x.key === 'site-code:owner-slider').next, 'draft');
// A fix adapted from an earlier one joins that fix's group whatever it was called, and the match alone asks for a draft.
{
  const m = group([s('pin:1', 'one.com', c('site-code', 'owner slider')), s('pin:2', 'one.com', c('site-code', 'sliding thing', { same_as: 'pin:1' }))], []);
  assert.equal(m.groups.length, 1); assert.equal(m.groups[0].key, 'site-code:owner-slider'); assert.equal(m.groups[0].next, 'draft');
}
const text = report(g);
assert.match(text, /5 open causes: 1 seen again, 2 to draft, 1 gaps, 1 to watch\. 1 solved/);
assert.ok(!text.includes('preserve-ticker'), 'solved causes are left out unless asked for');
console.log('fix causes: ok');

// Fixes the first copy made by itself are sightings too: one per try that says why, named by job and place.
const fc = firstCopy([{ id: 'j1', url: 'https://www.six.com/', status: 'ready', at: '2026-12-17T10:00:00Z', attempts: [
  { code: 'gallery-does-not-autoplay', block: 'b1', layout: 'desktop', kept: true, summary: 'Made it play.', cause: c('our-script', 'preserve-gallery') },
  { code: 'drag-lost', block: 'b2', layout: 'mobile', kept: false, summary: '400 {"type":"error"}', cause: null },
  { code: 'page-differs', block: null, layout: 'desktop', kept: false, why: 'No stand-in for the map.', cause: c('no-stand-in', 'Map block') }] }, { id: 'j2', url: 'https://seven.com/', attempts: null }]);
assert.deepEqual(fc.map((x) => [x.id, x.site, x.kept, x.layout]), [['first:j1:0', 'six.com', true, 'desktop'], ['first:j1:2', 'six.com', false, 'desktop']], 'a try the AI never answered says nothing about a cause');
assert.equal(fc[1].summary, 'No stand-in for the map.');
const gf = group(fc, []);
assert.equal(gf.groups.find((x) => x.key === 'our-script:preserve-gallery').next, 'draft', 'a kept first-copy fix in our own script is drafted at once');
assert.equal(gf.groups.find((x) => x.key === 'no-stand-in:map-block').next, 'gap');
console.log('first-copy fixes join the cause list: ok');
