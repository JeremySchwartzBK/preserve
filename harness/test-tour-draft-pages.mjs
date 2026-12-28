// AI-written Tours across inner pages (tour-draft.mjs, Jeremy 2026-12-25): the stops come back in walk order (home
// first, then each inner page the draft went to, top to bottom within a page), and the writing guide speaks of pages
// only when there is more than one.
import assert from 'node:assert/strict';
import { walkOrder, systemPrompt, pageLabel } from './tour-draft.mjs';

const page = (ys) => ({ desk: { outline: { items: Object.entries(ys).map(([id, y]) => ({ id, y })) } } });
const read = [page({ a: 100, b: 900, c: 2000 }), page({ d: 300, e: 50 }), page({ f: 10 })];
const got = walkOrder([
  { page: 2, blockId: 'f' }, { page: 0, blockId: 'c' }, { page: 1, blockId: 'd' }, { page: 0, blockId: 'a' }, { page: 1, blockId: 'e' }, { page: 0, blockId: 'b' },
], read).map((s) => s.blockId);
assert.deepEqual(got, ['a', 'b', 'c', 'f', 'e', 'd'], 'home first top to bottom, then inner pages in the order the draft went to them');
assert.deepEqual(walkOrder([{ page: 0, blockId: 'b' }, { page: 0, blockId: 'a' }], read).map((s) => s.blockId), ['a', 'b']);

assert.ok(!/inner page/.test(systemPrompt(false, false, 1)), 'one page: no word about pages');
const many = systemPrompt(false, false, 4);
assert.match(many, /3 inner pages/);
assert.match(many, /never add a stop just to visit a page/);
assert.match(systemPrompt(true, false, 2), /one inner page/);

assert.equal(pageLabel({ path: '', title: 'Chicago’s Premier Dining' }, 0), 'Home');
assert.equal(pageLabel({ path: 'private-events', title: '' }, 1), 'private events');
assert.equal(pageLabel({ path: 'call', title: 'Book a Call' }, 3), 'Book a Call');
console.log('test-tour-draft-pages: ok');
