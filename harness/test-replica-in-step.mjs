// The viewer swaps each Preserve's "this is a snapshot" note script for its own (platform/worker/src/index.js
// currentReplica), so visitors, and the quality check, which serves pages the way the viewer does, run the viewer's
// script and not the one the copy was built with (build.mjs REPLICA_SCRIPT). The two had drifted: everything added to
// the builder's since 2026-12-10 (a carousel's own arrows left alone, buttons that say they buy, a link that a
// script answers) never reached a visitor, and Buzzclear's cart icon, fixed in the builder's on 2026-12-22, still
// went to a missing page under the check (Shopify working set, 2026-12-23). From the click listener on the two are
// the same text; this fails when they are not. Usage: node test-replica-in-step.mjs
import assert from 'node:assert/strict';
import { REPLICA_SCRIPT } from './build.mjs';
import { currentReplica } from '../platform/worker/src/index.js';

const part = (s) => s.slice(s.indexOf("document.addEventListener('click'"));
const viewer = currentReplica('<script id="preserve-replica"></script>');
assert.ok(part(viewer).length > 500 && part(REPLICA_SCRIPT).length > 500, 'both scripts have a click listener');
assert.equal(part(viewer), part(REPLICA_SCRIPT), 'the viewer\'s note script behaves as the builder\'s does: copy the lines from the click listener on from one to the other');
const names = (s) => (/var SELF='([^']*)'/.exec(s) || [])[1];
assert.equal(names(viewer), names(REPLICA_SCRIPT), 'and both leave the same moving parts out of "did anything change"');
console.log('replica in step: ok');
