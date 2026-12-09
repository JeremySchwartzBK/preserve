// A piece that starts low on the first screen, still hidden there, and fades in on the first scroll (Little Howdy's
// opening text, 858 px down a 900 px window; Shopify round 1) is recorded like the ones below the first screen.
// Every platform but Squarespace for now. Usage: node test-reveal-first-screen.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollReveals } from './capture.mjs';

const PAGE = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}
.hero{height:700px;background:#234}.menu{position:absolute;top:60px;left:0;width:200px;height:100px;opacity:0}
.pic{height:400px;background:#36c;opacity:0;transition:opacity .6s}.pic.in{opacity:1}.gap{height:1600px}</style>
<div class="hero"></div><div class="menu" id="menu"></div><div class="pic" id="low"></div><div class="gap"></div>
<script>addEventListener('scroll',function(){document.querySelectorAll('.pic:not(.in)').forEach(function(e){if(e.getBoundingClientRect().top<innerHeight*0.8)e.classList.add('in')})},{passive:true});</script>`;
const browser = await launch();
try {
  const kept = async (platform) => {
    if (platform) process.env.PRESERVE_PLATFORM = platform; else delete process.env.PRESERVE_PLATFORM;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(PAGE); await sleep(200);
    const n = await scrollReveals(page);
    const ids = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
    await page.close(); return [n, ids];
  };
  assert.deepEqual(await kept('shopify'), [1, ['low']], 'recorded; a hidden menu near the top is not');
  assert.deepEqual(await kept(''), [0, []], 'Squarespace: as before');
  console.log('reveal first screen: ok');
} finally { await browser.close(); }
