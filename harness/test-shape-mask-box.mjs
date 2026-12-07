// A picture cut to a shape keeps the shape's proportions at every width (data-pv-mask-r from capture.mjs), as
// Squarespace's script does: a circle in a tall cell stays a circle instead of filling the cell (Developt at 1100 px:
// 501x501 in a 501x791 cell, Dec 7 audit).
// Usage: node test-shape-mask-box.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FLUID_IMAGE_SCRIPT } from './build.mjs';
const cell = (cls, mask) => `<div class="fe-block" style="height:791px;width:501px;display:inline-block"><div class="${cls} fluid-image-component-root"${mask} style="height:100%;--image-component-native-aspect-ratio:1.5;--image-component-container-height:657px"><div class="fluid-image-container" style="width:100%;height:var(--image-component-container-height)"></div></div></div>`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
await p.setContent(cell('circle', ' data-is-mask-applied="true" data-pv-mask-r="1.0000"') + cell('arch', ' data-pv-mask-r="1.3"') + cell('plain', '') + FLUID_IMAGE_SCRIPT(1440));
await p.waitForTimeout(200);
const h = await p.evaluate(() => ['circle', 'arch', 'plain'].map((c) => Math.round(document.querySelector('.' + c + ' .fluid-image-container').getBoundingClientRect().height)));
assert.deepEqual(h, [501, 651, 791], `circle stays round, arch keeps its shape, an unshaped picture fills its cell: ${h}`);
await b.close();
console.log('shape-mask-box: ok');
