// A film's player saying "playing" or "paused" follows the film, not the scroll or the window's width (build.mjs filmStates):
// Almada Label's film ran under the still photo its site shows while it is paused (2026-12-30).
// Usage: node test-film-states.mjs   (no browser)
import assert from 'node:assert/strict';
import { load } from 'cheerio';
const { filmStates } = await import('./build.mjs');
const run = (cls, attrs, inner = '<video autoplay muted loop></video>') => { const $ = load(`<div id="p" class="${cls}">${inner}</div>`); for (const k in attrs) $('#p').attr(k, JSON.stringify(attrs[k])); filmStates($); const get = (k) => { const v = $('#p').attr(k); return v ? JSON.parse(v) : null; }; return { cls: $('#p').attr('class'), spy: get('data-pv-spy'), ws: get('data-pv-ws') }; };
const spy = { v: ['vjs-paused', 'vjs-playing'], s0: ['vjs-paused'], b: [[0, 0.0017, ['vjs-playing'], 2], [1, 0.0494, ['vjs-paused'], 1765]] };
const ws = { '~': 1440, '.vjs-layout-tiny': [[1024, '1', 1], [2560, '']], '.vjs-playing': [[1024, '', 1], [2560, '1']] };
assert.deepEqual(run('video-js vjs-paused', { 'data-pv-spy': spy, 'data-pv-ws': ws }), { cls: 'video-js vjs-playing', spy: null, ws: { '~': 1440, '.vjs-layout-tiny': ws['.vjs-layout-tiny'] } });
const mixed = run('video-js vjs-playing', { 'data-pv-spy': { v: ['is-stuck', 'vjs-paused'], s0: ['vjs-paused'], b: [[0, 0.5, ['is-stuck', 'vjs-paused'], 9]] } });
assert.deepEqual(mixed.spy, { v: ['is-stuck'], s0: [], b: [[0, 0.5, ['is-stuck'], 9]] }, 'what follows the scroll stays');
assert.equal(run('video-js vjs-paused', {}, '<video muted></video>').cls, 'video-js vjs-paused', 'a film that waits for a press stays paused');
const none = run('strip is-paused', { 'data-pv-spy': spy }, '<p>words</p>'); assert.deepEqual([none.cls, none.spy], ['strip is-paused', spy], 'no film inside: left alone');
console.log('film states: ok');
