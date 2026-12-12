// Text the site's code split into lines is set back to how the page was sent wherever the copy keeps code of the
// site's, for that code to split it again (test-split-text.mjs). But the code kept is not always the code that splits:
// Fondation Rilke's copy keeps a few small scripts of the owner's and not the one that splits its quote, so the quote
// stood there unsplit, without the blue bands behind its lines (2026-12-12). The split form as saved is carried along
// and written back where nothing has split the text once the page has settled. Usage: node test-split-back.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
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
const srv = http.createServer((q, r) => { fs.readFile(path.join(dir, q.url.split('?')[0]), (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': 'text/html' }); r.end(b); } }); }).listen(0);
try {
  const report = {};
  await splitBack(`http://127.0.0.1:${srv.address().port}`, file, 'desktop', report);
  const out = cheerio.load(fs.readFileSync(file, 'utf8'));
  assert.equal(out('.quote .line').length, 2, 'the quote nobody splits has its lines back');
  assert.equal(out('.quote').attr('data-pv-split'), undefined, 'and is no longer marked as split by kept code');
  assert.equal(out('.kept').html(), 'Split by kept code', 'the text the kept code splits still starts as sent');
  assert.equal(out('.kept').attr('data-pv-split'), '', 'and keeps its mark');
  assert.equal(out('[data-pv-split1],[data-pv-splitn]').length, 0, 'nothing of the carried text is left in the file');
  assert.equal(report.splitBack, 1);
  console.log('split back: ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
