// A self-playing film saved while its player still said "paused" or "stopped" is marked "playing" in the copy
// (build.mjs playingState), so the player's styles do not keep the still picture over the film (gap row 231).
// A click-to-play film (no autoplay) keeps its state. Made-up markup.
// Usage: node test-build-playing-state.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { playingState } from './build.mjs';

const $ = cheerio.load(`<!doctype html><body>
<div id="a" class="plyr plyr--video plyr--paused plyr--stopped plyr__poster-enabled"><div class="plyr__video-wrapper"><video autoplay loop muted></video><div class="plyr__poster"></div></div></div>
<div id="b" class="plyr plyr--video plyr--playing"><div class="plyr__video-wrapper"><video autoplay loop muted></video></div></div>
<div id="c" class="plyr plyr--video plyr--paused plyr--stopped"><div class="plyr__video-wrapper"><video></video></div></div>
<div id="d" class="card card--stopped"><p>No film here</p></div></body>`);
assert.equal(playingState($), 1);
assert.equal($('#a').attr('class'), 'plyr plyr--video plyr__poster-enabled plyr--playing');
assert.equal($('#b').attr('class'), 'plyr plyr--video plyr--playing');
assert.equal($('#c').attr('class'), 'plyr plyr--video plyr--paused plyr--stopped', 'a film the visitor starts keeps its state');
assert.equal($('#d').attr('class'), 'card card--stopped');
console.log('ok');
