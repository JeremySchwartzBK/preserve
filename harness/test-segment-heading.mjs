// A heading Squarespace's word-by-word entrance still held hidden when the capture saw it (Strong Sites' "Get a quote
// in 1 day." card, which waits for the visitor's first scroll; gap row 124) shows in the copy, since that code is gone.
// Usage: node test-segment-heading.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { buildVariant } from './build.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-seg-'));
fs.mkdirSync(path.join(dir, 'raw'));
fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
const page = `<html><head><style>.animation-segment-parent-hidden{opacity:0}</style></head><body>
<aside class="card"><h2 class="animation-segment-parent-hidden">Get a quote</h2><p class="preFlex flexIn">Words</p></aside></body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `rendered-${l}.html`), page);
fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://www.site.com/', finalUrl: 'https://www.site.com/' }));
buildVariant(dir, 'frozen-opt', { hosts: [], siteHost: 'www.site.com' });
for (const l of ['desktop', 'mobile']) {
  const out = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', `${l}.html`), 'utf8');
  assert.ok(/<h2[^>]*>Get a quote<\/h2>/.test(out), 'the heading is there');
  assert.ok(!/<h2[^>]*animation-segment-parent-hidden/.test(out), 'the heading is no longer held hidden');
  assert.ok(/<p class="preFlex"/.test(out), 'other entrances still start hidden for our motion script');
}
console.log('segment heading: ok');
process.exit(0);
