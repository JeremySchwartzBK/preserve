// Text the site's code split into lines is set back to how the page was sent wherever the copy keeps code of the
// site's, for that code to split it again (test-split-text.mjs). But the code kept is not always the code that splits:
// Fondation Rilke's copy keeps a few small scripts of the owner's and not the one that splits its quote, so the quote
// stood there unsplit, without the blue bands behind its lines (2026-12-12). The split form as saved is carried along
// and written back where nothing has split the text once the page has settled. Usage: node test-split-back.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as cheerio from 'cheerio';
import { splitText } from './build.mjs';
import { splitBack } from './own-css.mjs';

const splitter = `<script>document.querySelectorAll('.kept').forEach(function (el) { var t = el.textContent; el.textContent = ''; var s = document.createElement('span'); s.className = 'line'; s.textContent = t; el.appendChild(s); });</script>`;
const other = `<script>document.querySelector('.year').textContent = '2026';</script>`;
// As saved by the capture: both texts split, each with the text as sent noted.
const saved = `<!doctype html><html><body><p class="quote" data-pv-split0="<b>Being here</b> is glorious."><span class="line"><b>Being here</b></span><span class="line">is glorious.</span></p>`
  + `<p class="kept" data-pv-split0="Split by kept code"><span class="line">Split by kept code</span></p><p class="year"></p>${splitter}${other}</body></html>`;
const $ = cheerio.load(saved);
assert.equal(splitText($), 2, 'both texts start as sent');
assert.equal($('.quote').html(), '<b>Being here</b> is glorious.');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-split-')); const file = path.join(dir, 'desktop.html'); fs.writeFileSync(file, $.html());
try {
  // Before our stylesheet is made: the quote, which nothing splits, has its lines back.
  const report = {};
  await splitBack(file, 'desktop', report);
  let out = cheerio.load(fs.readFileSync(file, 'utf8'));
  assert.equal(out('.quote .line').length, 2, 'the quote nobody splits has its lines back');
  assert.equal(out('.quote').attr('data-pv-split'), undefined, 'and is no longer marked as split by kept code');
  assert.equal(out('.kept').html(), 'Split by kept code', 'the text the kept code splits still starts as sent');
  assert.equal(out('.kept').attr('data-pv-split'), '', 'and keeps its mark');
  assert.ok(out('.kept').attr('data-pv-split1'), 'with its split form still carried, in case that code is taken out later');
  assert.equal(report.splitBack, 1);
  // Last of all, the kept code stays: the text is left to it, and nothing carried is left in the file.
  const kept = fs.readFileSync(file, 'utf8');
  await splitBack(file, 'desktop', null, { final: true });
  out = cheerio.load(fs.readFileSync(file, 'utf8'));
  assert.equal(out('.kept').html(), 'Split by kept code');
  assert.equal(out('[data-pv-split1],[data-pv-splitn]').length, 0, 'nothing of the carried text is left in the file');
  // Or the splitting code was taken out (the steady step froze it): the split form comes back, mark kept for its rules.
  fs.writeFileSync(file, kept.replace(splitter, ''));
  assert.equal(await splitBack(file, 'desktop', null, { final: true }), 1);
  out = cheerio.load(fs.readFileSync(file, 'utf8'));
  assert.equal(out('.kept .line').length, 1, 'the text whose splitting code was taken out has its line back');
  assert.equal(out('.kept').attr('data-pv-split'), '', 'still marked, for the rules kept for its boxes');
  assert.equal(out('[data-pv-split1],[data-pv-splitn]').length, 0);
  console.log('split back: ok');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
