// A video that plays in plain sight on the live page and doesn't play in the same part of the copy is a finding (Besame
// Cosmetics' hero video, saved as an unplayable slice, 2026-12-09). Every platform but Squarespace for now (PRESERVE_PLATFORM).
// Usage: node test-behavior-video-not-playing.mjs
import assert from 'node:assert/strict';
import { compareBehavior } from './behavior.mjs';

const at = { blockId: 'shopify-section-template--1__hero' };
const live = { videos: [{ at, playing: true, hiddenBy: null }], at: {} };
const dead = { videos: [{ at, playing: false, hiddenBy: null }], at: {} };
const fine = { videos: [{ at, playing: true, hiddenBy: null }], at: {} };
process.env.PRESERVE_PLATFORM = 'shopify';
assert.equal(compareBehavior(live, dead, 'desktop')['video-not-playing'].length, 1, 'a dead video is found');
assert.equal(compareBehavior(live, { videos: [], at: {} }, 'desktop')['video-not-playing'].length, 1, 'a missing video is found');
assert.equal(compareBehavior(live, fine, 'desktop')['video-not-playing'].length, 0, 'a playing one is not');
assert.equal(compareBehavior({ videos: [{ at, playing: true, hiddenBy: 'a still' }], at: {} }, dead, 'desktop')['video-not-playing'].length, 0, 'a live video hidden under a still is not compared');
delete process.env.PRESERVE_PLATFORM;
assert.equal(compareBehavior(live, dead, 'desktop')['video-not-playing'].length, 0, 'off for other platforms for now');
console.log('behavior-video-not-playing: ok');
