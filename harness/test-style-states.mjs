// A style that knows the slide in front by the exact words of its style attribute goes on working in the copy, whose
// slides carry other declarations too (style-states.mjs; PRESERVE_OFF=styleStates). Usage: node test-style-states.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { styleStatesIn, styleStates } from './style-states.mjs';

const css = `.row li .words{opacity:.1}.row li[style="transform: translate3d(0px, 0px, 0px);"] .words{opacity:1}.fe[style*='margin-left']{color:red}[style*="opacity: 0"]{color:blue}`;
const a = styleStatesIn(css);
assert.equal(Object.keys(a.states).length, 2, 'the two looks that place or fade, not the margin: ' + a.css);
assert.ok(a.css.includes(":is([style=\"transform: translate3d(0px, 0px, 0px);\"],[data-st-") && a.css.includes(".fe[style*='margin-left']"));
assert.equal(styleStatesIn(a.css).css, a.css, 'a second time changes nothing');

const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sst-')); fs.mkdirSync(path.join(dir, 'raw'));
const SITE = `<!doctype html><link rel="stylesheet" href="/s.css"><body style="margin:0"><style>.row{position:relative;width:600px;height:200px;overflow:hidden;margin:0;padding:0;list-style:none}.row li{position:absolute;inset:0}</style>
<div class="user-items-list-carousel"><ul class="row user-items-list-carousel__slides">${[0, 1, 2].map((i) => `<li class="user-items-list-carousel__slide" style="transform: translate3d(${i * 600}px, 0px, 0px);"><p class="words">Review ${i}</p></li>`).join('')}</ul><button class="user-items-list-carousel__arrow-button--left" aria-label="Previous">p</button><button class="user-items-list-carousel__arrow-button--right" aria-label="Next">n</button></div>
<script id="site">(function(){var l=[].slice.call(document.querySelectorAll('li')),k=0,go=function(n){k=(n+3)%3;l.forEach(function(e,i){e.style.transform='translate3d('+(i-k)*600+'px, 0px, 0px)'})},b=document.querySelectorAll('button');b[0].onclick=function(){go(k-1)};b[1].onclick=function(){go(k+1)}})()</script></body>`;
const b = await launch();
try {
  for (const on of [true, false]) {
    fs.writeFileSync(path.join(dir, 'raw', 'x'), css);
    const ctx = await b.newContext({ viewport: { width: 800, height: 500 } }); let body = SITE;
    await ctx.route('**/*', (r) => r.request().url().endsWith('.css') ? r.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(dir, 'raw', 'x'), 'utf8') }) : r.fulfill({ contentType: 'text/html', body }));
    const p = await ctx.newPage(); await p.goto('https://a.test/');
    if (on) assert.deepEqual(await styleStates(p, dir, { 'https://a.test/s.css': { file: 'x', ct: 'text/css', size: 300 } }), { states: 2, parts: 1 });
    const rec = await recordGalleries(p, { maxMs: 60000 }); if (process.env.DBG) console.log(JSON.stringify(rec).slice(0, 400));
    // The copy: the site's script gone, ours in, and a declaration more on every slide, as the saved page has.
    body = (await p.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace(/<li([^>]*) style="/g, '<li$1 style="padding: 1px; ').replace('</body>', GALLERY_SCRIPT + '</body>');
    const c = await ctx.newPage(); await c.goto('https://a.test/copy'); await c.waitForTimeout(300);
    const look = () => c.evaluate(() => [...document.querySelectorAll('.words')].map((e) => getComputedStyle(e).opacity).join());
    const got = [await look()]; for (let i = 0; i < 2; i++) { await c.click('[aria-label="Next"]'); await c.waitForTimeout(900); got.push(await look()); }
    if (process.env.DBG) console.log(on, got);
    if (on) assert.deepEqual(got, ['1,0.1,0.1', '0.1,1,0.1', '0.1,0.1,1'], 'the slide in front is lit, step by step');
    else assert.equal(got[0], '0.1,0.1,0.1', 'without the rule every slide stays faded');
    await ctx.close();
  }
  console.log('ok test-style-states');
} finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
