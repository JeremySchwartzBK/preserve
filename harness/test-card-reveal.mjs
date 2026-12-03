// An image block's caption card set to "slide up" stays hidden until half the picture is on screen, then fades and
// slides in (Field Theory's GEAR card, Jeremy's review 2026-11-30). Cards in the first screen show on load.
// Usage: node test-card-reveal.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { CARD_REVEAL_SCRIPT } from './build.mjs';

const fig = (id) => `<figure id="${id}" class="design-layout-overlap individual-text-animation-slide-up animation-loaded" style="margin:0;height:400px;background:#ccc;position:relative"><div class="image-card" style="position:absolute;left:20px;bottom:20px">GEAR <a href="#">Explore +</a></div></figure>`;
const html = `<!doctype html><body style="margin:0">${fig('a')}<div style="height:1500px"></div>${fig('b')}<div style="height:800px"></div>${CARD_REVEAL_SCRIPT}</body>`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.setContent(html); await p.waitForTimeout(1200);
const op = (id) => p.evaluate((id) => +getComputedStyle(document.querySelector('#' + id + ' .image-card')).opacity, id);
assert.equal(await op('a'), 1, 'a card in the first screen shows');
assert.equal(await op('b'), 0, 'a card further down waits');
await p.evaluate(() => scrollTo(0, document.getElementById('b').offsetTop - 800 + 100)); await p.waitForTimeout(1200);
assert.equal(await op('b'), 0, 'still waiting with only a quarter of the picture on screen');
await p.evaluate(() => scrollTo(0, document.getElementById('b').offsetTop - 800 + 300)); await p.waitForTimeout(1200);
assert.equal(await op('b'), 1, 'shows once half the picture is on screen');
await b.close();
console.log('card reveal: ok');
process.exit(0);
