// A film that starts itself with no sound has "muted" written in the page when it is saved: React sets it as a
// setting only, so Hadrian's hero film, drawn again by the framework after it was first marked, was saved without
// it, and the copy's browser would not start it (custom-built sites, round 4, 2026-12-23). A film with sound, one
// that does not start itself and one already written are left. Usage: node test-muted-written.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { writeMuted } from './capture.mjs';

const browser = await launch();
const p = await browser.newPage();
await p.setContent('<!doctype html><video id="a" autoplay playsinline></video><video id="b" autoplay></video><video id="c"></video><video id="d" autoplay muted></video>');
await p.evaluate(() => { document.getElementById('a').muted = true; document.getElementById('c').muted = true; });
assert.equal(await p.evaluate(writeMuted), 1);
const got = await p.evaluate(() => ['a', 'b', 'c', 'd'].map((i) => document.getElementById(i).hasAttribute('muted')));
assert.deepEqual(got, [true, false, false, true], 'only the silent self-starting film is given it: ' + got);
await browser.close();
console.log('muted written: ok');
