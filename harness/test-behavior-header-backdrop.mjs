// The scroll check judges a header by the header itself, not by what shows through it (Xanadu, Nov 29 showcase re-run:
// with the hero video left out, the live page shows a sky picture under its see-through header and the copy shows dark,
// so only the live header read as turning solid). A copy whose header doesn't turn solid still reads as a lost effect.
// Usage: node test-behavior-header-backdrop.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior } from './behavior.mjs';

const page = (behind, works) => `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#fff}header{position:fixed;top:0;left:0;right:0;height:120px;z-index:5;background:transparent;color:#fff;font:40px sans-serif}
header.solid{background:#1c1c1c}.hero{height:900px;background:${behind}}section{height:900px}section:nth-of-type(even){background:#8fa}</style>
<header>XANADU</header><section data-section-id="h1" class="hero"></section><section data-section-id="a2"></section><section data-section-id="a3"></section>
${works ? "<script>addEventListener('scroll',function(){document.querySelector('header').classList.toggle('solid',scrollY>40)})</script>" : ''}`;
// A see-through header that turns white over a white page: only the backdrop tells the two looks apart. A copy's own
// stylesheet states the page's background with more weight than a plain rule (a class on the body, marked important);
// the backdrop must hold there too, or the copy's header reads as not changing (a business site, gap row 237).
const white = (heavy) => page('#fff', true).replace('header.solid{background:#1c1c1c}', 'header.solid{background:#fff}header{color:#111}' + (heavy ? '.zb{background:#fff!important}.zw{background-color:#fff!important}' : '')).replace('<header>', heavy ? '<div class="zw"><header>' : '<div><header>').replace('</header>', '</header></div>').replace('<meta name', heavy ? '<body class="zb"><meta name' : '<meta name');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.includes('wlive') ? white(false) : q.url.includes('wcopy') ? white(true) : q.url.includes('live') ? page('#6af', true) : q.url.includes('copy') ? page('#222', true) : page('#222', false)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const base = `http://127.0.0.1:${srv.address().port}`;
const live = await probeBehavior(b, `${base}/live`, 'desktop');
const copy = await probeBehavior(b, `${base}/copy`, 'desktop', { isCopy: true });
const broken = await probeBehavior(b, `${base}/broken`, 'desktop', { isCopy: true });
const wlive = await probeBehavior(b, `${base}/wlive`, 'desktop');
const wcopy = await probeBehavior(b, `${base}/wcopy`, 'desktop', { isCopy: true });
await b.close(); srv.close();
assert.ok(live.scroll['el:header']?.scrolled >= 0.2, `the live header reads as changing (${JSON.stringify(live.scroll)} ${live.error || ''})`);
assert.deepEqual(compareBehavior(live, copy, 'desktop')['scroll-effect-lost'], [], `the copy's header turns solid too: live ${JSON.stringify(live.scroll)} copy ${JSON.stringify(copy.scroll)}`);
assert.equal(compareBehavior(live, broken, 'desktop')['scroll-effect-lost'].length, 1, `a header that stays see-through is a lost effect: ${JSON.stringify(broken.scroll)}`);
assert.ok(wlive.scroll['el:header']?.scrolled >= 0.2, `a header turning white over a white page reads as changing (${JSON.stringify(wlive.scroll)})`);
assert.deepEqual(compareBehavior(wlive, wcopy, 'desktop')['scroll-effect-lost'], [], `and so does the copy's, whose stylesheet states the background with more weight: live ${JSON.stringify(wlive.scroll['el:header'])} copy ${JSON.stringify(wcopy.scroll['el:header'])}`);
console.log('behavior header backdrop: ok');
process.exit(0);
