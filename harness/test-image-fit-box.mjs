// A picture set to fit inside its box keeps a box only as tall as the picture at other widths, up to its cell's height
// (State of Sage's press logos at 1024 px, 2026-11-30); a picture that fills its box still takes the cell's height.
// Usage: node test-image-fit-box.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FLUID_IMAGE_SCRIPT } from './build.mjs';
const cell = (cls, ratio) => `<div class="fe-block" style="height:85px;width:155px"><div class="${cls}" style="height:100%;display:flex;align-items:flex-end;--image-component-native-aspect-ratio:${ratio};--image-component-container-height:80px"><div class="fluid-image-container" style="width:100%;height:var(--image-component-container-height)"></div></div></div>`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1024, height: 700 } });
await p.setContent(cell('fit image-component-container-fit', 2.5) + cell('fill', 2.5) + cell('tall image-component-container-fit', 1) + FLUID_IMAGE_SCRIPT(1280));
await p.waitForTimeout(200);
const h = await p.evaluate(() => ['fit', 'fill', 'tall'].map((c) => Math.round(document.querySelector('.' + c + ' .fluid-image-container').getBoundingClientRect().height)));
assert.deepEqual(h, [62, 85, 85]);
await b.close();
console.log('image-fit-box: ok');
