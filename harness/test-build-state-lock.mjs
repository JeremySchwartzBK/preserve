// A part a recorded press adds (a menu, a dialog) can carry a stylesheet that holds the whole page still while it is
// open (Framer's "stop scroll" <style>). Kept hidden with its part, it still applied and Amby's phone copy could not be
// scrolled (custom-built sites, round 7, 2026-12-24). build.mjs quietStateLocks switches such a stylesheet off; one
// outside hidden parts, or one that locks nothing, is left alone. PRESERVE_OFF=stateLockStyles.
// Usage: node test-build-state-lock.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
const { quietStateLocks } = await import('./build.mjs');
const html = `<html><head><style id="page">html, body { overflow: hidden; }</style></head><body>
<div data-pv-at="57" data-pv-hide="" style="display:none !important"><style id="lock" data-frameruni-stop-scroll="true">html, body { overflow: hidden !important; height: auto !important; }</style><nav>Menu</nav></div>
<div data-pv-at="58" data-pv-hide="" style="display:none"><style id="plain">.menu { color: red }</style></div></body></html>`;
let $ = cheerio.load(html);
assert.equal(quietStateLocks($), 1);
assert.equal($('#lock').attr('media'), 'not all', 'the lock inside the hidden menu is switched off');
assert.equal($('#page').attr('media'), undefined, "the page's own stylesheet is left alone");
assert.equal($('#plain').attr('media'), undefined, 'a hidden part\'s stylesheet that locks nothing is left alone');
process.env.PRESERVE_OFF = 'stateLockStyles';
$ = cheerio.load(html);
assert.equal(quietStateLocks($), 0, 'switch off: left as before');
console.log('build state lock: ok');
