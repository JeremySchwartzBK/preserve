// A dropped pop-up must not leave the page behind it switched off (build.mjs liftInert): the wrapper that holds most of
// the page loses "inert"; a small part the site itself keeps inert (a closed panel) stays as it is.
// Usage: node test-build-inert.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { liftInert } from './build.mjs';

const page = (wrapAttrs) => `<!doctype html><body><div id="wrap" ${wrapAttrs}><header><label for="t">Menu</label><input id="t" type="checkbox"><nav><a href="/a">A</a><a href="/b">B</a></nav></header>
<main><section><h1>Dinner</h1><p>Words</p><a href="/book">Book</a></section><section><div id="panel" inert><a href="/x">Closed panel link</a></div><p>More</p><p>More</p></section></main></div>
<div id="note" role="status">Small note</div></body>`;

{ const $ = cheerio.load(page('inert aria-hidden="true"'));
  assert.equal(liftInert($), 1);
  assert.equal($('#wrap').attr('inert'), undefined, 'the page wrapper takes clicks again');
  assert.equal($('#wrap').attr('aria-hidden'), undefined, 'and is read out again');
  assert.equal($('#panel').attr('inert'), '', "the site's own closed panel stays inert"); }
{ const $ = cheerio.load(page(''));
  assert.equal(liftInert($), 0, 'a page with nothing switched off is left alone');
  assert.equal($('#panel').attr('inert'), ''); }
console.log('build inert: ok');
