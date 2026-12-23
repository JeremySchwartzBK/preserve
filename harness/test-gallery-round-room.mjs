// Room for a second round: a slideshow whose slides wear their entrance marks only once shown goes round again from
// a later state, so fourteen slides need thirty states before the round is seen to close. At the old limit of thirty
// SoccerMaxx's hero came one short on desktop and its fourteen dots did nothing in the copy (2026-12-23). No browser.
// Usage: node test-gallery-round-room.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { galleryRoom } = await import('./capture.mjs');
const need = 2 * 14 + 2;
assert.ok(galleryRoom(false).maxSteps > need, 'other platforms: more states than two rounds of fourteen slides');
process.env.PRESERVE_OFF = 'galleryRoundRoom';
assert.equal(galleryRoom(false).maxSteps, undefined, 'rule off: the old limit');
delete process.env.PRESERVE_OFF;
assert.equal(galleryRoom(true).maxSteps, 40, 'a refinement that asks for a longer recording keeps its own limits');
process.env.PRESERVE_PLATFORM = 'squarespace';
assert.deepEqual(galleryRoom(false), {}, 'Squarespace: unchanged');
console.log('gallery round room: ok');
