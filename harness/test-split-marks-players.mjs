// Text the site's own code splits into letters, each letter fading in by scroll (data-pv-scroll): where the copy keeps
// site code, the build sets the text back to how it was sent (build.mjs splitText) and carries the split form along
// for the stylesheet step to put back. It did so before choosing its players, so with the letters' marks only inside
// that carried form no scroll player was added, and the letters came back marked and stood still (Tarakshlaw's
// headline, Webflow, 2026-12-25). Now the text is set back once the players are chosen. Usage: node test-split-marks-players.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as cheerio from 'cheerio';
import { buildVariant } from './build.mjs';

const letters = [...'Fade'].map((c, i) => `<div class="char" style="opacity: 0.2" data-pv-scroll='[[${i * 10},0.2],[${300 + i * 10},1]]'>${c}</div>`).join('');
const page = `<!doctype html><html><head></head><body><div style="height:2000px"></div><h2 class="split" data-pv-split0="Fade">${letters}</h2><div style="height:2000px"></div>`
  + `<script>window.siteSplit = 1;</script></body></html>`;
const run = (off) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-split-marks-'));
  for (const f of ['rendered-desktop.html', 'rendered-mobile.html']) fs.writeFileSync(path.join(dir, f), page);
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
  const env = { ...process.env }; process.env.PRESERVE_PLATFORM = 'webflow'; if (off) process.env.PRESERVE_OFF = 'splitAfterPlayers'; else delete process.env.PRESERVE_OFF;
  try { buildVariant(dir, 'frozen-opt', { hosts: new Set(), siteHost: 'example.com' }); } finally { process.env = env; }
  const built = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', 'desktop.html'), 'utf8');
  fs.rmSync(dir, { recursive: true, force: true }); return built;
};
const on = run(false);
const h = cheerio.load(on)('h2.split');
assert.equal(h.html(), 'Fade', 'the text is set back to how it was sent');
assert.equal(cheerio.load(h.attr('data-pv-split1'))('[data-pv-scroll]').length, 4, 'the split letters travel along with their marks');
assert.match(on, /id="preserve-scroll-fx"/, 'the scroll player is added for the marks the letters carry');
const off = run(true);
assert.doesNotMatch(off, /id="preserve-scroll-fx"/, 'switched off, the player is left out as before');
console.log('split marks players: ok');
process.exit(0);
