// The review panel's Brand step tries colors and button shape on the Tour in the review frame (app/brand-css.js). They
// must match what visitors get once the brand is applied (brandCss in the viewer), so the two are compared here.
import assert from 'node:assert/strict';
import { brandCss } from './worker/src/index.js';
import { brandColorCss } from '../app/brand-css.js';

for (const b of [
  { panel: '#f6efe4', ink: '#1d1a24', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill' },
  { panel: '#000000', ink: '#FFFFFF', accent: '#00ff88', onAccent: '#111111', shape: 'square' },
  { panel: '#ffffff', ink: '#222222', accent: '#3355ff', onAccent: '#ffffff', shape: 'rounded' },
]) assert.equal(`<style id="preserve-brand">${brandColorCss(b)}</style>`, brandCss({ ...b, fonts: {}, icon: null }), `same CSS for ${b.shape}`);
assert.equal(brandColorCss({ panel: 'red', ink: '#000000', accent: '#000000', onAccent: '#ffffff', shape: 'pill' }), '', 'bad colors give nothing');
assert.equal(brandColorCss({ panel: '#ffffff', ink: '#000000', accent: '#000000', onAccent: '#ffffff', shape: 'blob' }), '', 'unknown shape gives nothing');
console.log('brand preview css: ok');
