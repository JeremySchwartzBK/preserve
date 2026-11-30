// Our film grain never shows the same picture twice: stepping through six frames in turn repeated every 540 ms, and
// pictures taken two seconds apart caught the same frame (Field Theory, 2026-11-30).
// Usage: node test-grain-varies.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { GRAIN_SCRIPT } from './build.mjs';
const b = await launch();
const p = await b.newPage();
await p.setContent('<div style="position:relative;width:300px;height:200px"><img data-pv-fx="film-grain" style="position:absolute;left:0;top:0;width:100%;height:100%" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="></div>' + GRAIN_SCRIPT);
const states = await p.evaluate(async () => {
  const d = document.querySelector('[data-pv-fx]').nextElementSibling, seen = [];
  for (let i = 0; i < 40; i++) { seen.push(d.style.backgroundImage.length + '|' + d.style.backgroundImage.slice(100, 160) + '|' + d.style.backgroundPosition); await new Promise((r) => setTimeout(r, 95)); }
  return seen;
});
const changes = states.filter((s, i) => i && s !== states[i - 1]);
assert.ok(changes.length > 20, 'grain steps');
assert.equal(new Set(changes).size, changes.length, 'no picture comes back');
await b.close();
console.log('grain-varies: ok');
