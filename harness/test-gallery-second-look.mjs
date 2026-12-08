// A gallery finding holds the copy only when a second look at the copy finds it again (gate.mjs): Helen Keeble's row
// of webinars dragged in the copy on one look and not the next (audit 2026-12-07, a false hold).
// Usage: node test-gallery-second-look.mjs
import assert from 'node:assert/strict';
import { judgeGalleries, keepRepeated } from './gate.mjs';

const at = (k) => ({ blockId: k, pageY: 100 });
const live = [{ key: 'row', drag: 'pass', next: 'n/a', dots: 'n/a', autoplay: false, blankSlides: 0, anchor: at('row') },
  { key: 'show', drag: 'n/a', next: 'pass', dots: 'pass', autoplay: true, blankSlides: 0, anchor: at('show') }];
const first = judgeGalleries(live, [{ ...live[0], drag: 'fail' }, { ...live[1], autoplay: false }]);
assert.equal(first['gallery-drag-broken'].length, 1, 'the first look finds the row not dragging');
assert.equal(first['gallery-does-not-autoplay'].length, 1, 'and the slideshow not playing');
const second = judgeGalleries(live, [{ ...live[0] }, { ...live[1], autoplay: false }]);
const kept = keepRepeated(first, second);
assert.deepEqual(kept['gallery-drag-broken'], [], 'a drag that works on the second look doesn’t hold the copy');
assert.deepEqual(kept['gallery-does-not-autoplay'].map((x) => x.spot), [at('show')], 'a slideshow still not playing does');
assert.deepEqual(judgeGalleries(live, live), judgeGalleries([], []), 'a copy that matches finds nothing');
console.log('gallery-second-look: ok');
process.exit(0);
