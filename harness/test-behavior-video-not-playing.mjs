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
assert.equal(compareBehavior(live, { videos: [{ at, playing: false, hiddenBy: null, aside: 1 }], at: {} }, 'desktop')['video-not-playing'].length, 0, 'one that has played and waits on another slide is not');
// Arrows of a slideshow that stands at its other end in the copy (controls.mjs otherEnd).
const { compareControls } = await import('./controls.mjs');
const arrow = (kind, opacity, reacted) => ({ kind, label: kind, at, idle: 0, reacted, gap: 0, style: { w: 16, h: opacity ? 21 : 12, stroke: 'none', color: 'a', background: 'b', strokeWidth: 0, opacity } });
const side = (prev, next) => ({ controls: { [`page|${at.blockId}|prev|0`]: arrow('prev', ...prev), [`page|${at.blockId}|next|0`]: arrow('next', ...next) }, counts: {} });
const found = (l, c) => Object.values(compareControls(l, c, 'desktop')).reduce((n, x) => n + (Array.isArray(x) ? x.length : 0), 0);
assert.equal(found(side([0.85, 0.92], [0, 0]), side([0, 0], [0.85, 0.9])), 0, 'the other end of the same slideshow');
assert.ok(found(side([0.85, 0.92], [0, 0]), side([0, 0], [0.85, 0])) > 0, 'the arrow the copy shows does nothing');
assert.ok(found(side([0.85, 0.92], [0.85, 0.9]), side([0, 0], [0.85, 0.9])) > 0, 'an arrow the copy never shows');
delete process.env.PRESERVE_PLATFORM;
assert.equal(compareBehavior(live, dead, 'desktop')['video-not-playing'].length, 0, 'off for other platforms for now');
console.log('behavior-video-not-playing: ok');
