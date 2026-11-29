// Digital Moves' "adaptive background" plugin (Naughty Nancy, Nov 28 re-run): each section's background layer is pinned
// behind the page and fades in over the last 200 px before its section reaches the top of the window. The copy can't ship
// the plugin (paid, scrambled, runs on GSAP from another site); our stand-in (build.mjs ADAPTIVE_BG_SCRIPT) does the same,
// and the build adds it only when the page loaded the plugin and switched it on. Usage: node test-build-adaptive-bg.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ADAPTIVE_BG_SCRIPT } from './build.mjs';

const colors = ['rgb(255, 0, 0)', 'rgb(0, 128, 0)', 'rgb(0, 0, 255)'];
const html = `<!doctype html><html><head><style>body{margin:0}.page-section{position:relative;height:1000px}
.section-border{position:absolute;inset:0}${colors.map((c, i) => `.page-section:nth-child(${i + 1}) .section-border{background:${c}}`).join('')}</style></head>
<body><main class="container">${colors.map(() => '<section class="page-section"><div class="section-border"></div><div class="content">text</div></section>').join('')}</main>
<footer style="height:200px;background:#000"></footer>${ADAPTIVE_BG_SCRIPT(200)}</body></html>`;

const b = await launch();
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.setContent(html);
const at = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(150); return p.evaluate(() => [...document.querySelectorAll('.section-border')].map((a) => +(+getComputedStyle(a).opacity).toFixed(2))); };
assert.deepEqual(await at(0), [1, 0, 0], 'at the top only the first background shows');
assert.deepEqual(await at(800), [1, 0, 0], 'the second has not started fading in 200 px out');
assert.deepEqual(await at(900), [1, 0.5, 0], 'half way through its 200 px');
assert.deepEqual(await at(1000), [1, 1, 0], 'fully in when its section reaches the top');
assert.deepEqual(await at(2000), [1, 1, 1], 'the third, later');
assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.section-border')).position), 'fixed', 'layers pinned to the window');
// What shows at the middle of the window is the latest section's colour.
await at(1500);
await p.evaluate(() => document.querySelectorAll('.content').forEach((c) => { c.style.visibility = 'hidden'; }));
const shot = await p.screenshot({ clip: { x: 400, y: 300, width: 1, height: 1 }, type: 'png' });
const { PNG } = await import('pngjs'); const px = PNG.sync.read(shot).data;
assert.deepEqual([px[0], px[1], px[2]], [0, 128, 0], 'green behind the page half way down the second section');
await b.close();
console.log('build-adaptive-bg: ok');
process.exit(0);
