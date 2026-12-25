// A script the copy keeps writes a stylesheet link into the page when it runs. The copy has our one stylesheet and no
// file for that link, and the text alone had the copy held as carrying a stylesheet of the site's (Capital Group,
// 2026-12-23). The own-styles step rewrites such links in the script files beside the page so they ask for nothing.
// No browser needed. Usage: node test-own-css-late-stylesheet.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { lateStylesheetsOff } from './own-css.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-late-')); fs.mkdirSync(path.join(stage, 'a'));
const GATE = /<link\b[^>]*rel="?stylesheet[^>]*>/gi; // the gate's own test for a stylesheet left in the copy
const lib = `(() => { let r = document.head, i = '<link rel="stylesheet" href="/frozen-opt/x/cdn.example.net/npm/lib/dist/lib.css">'; r.innerHTML += i;
  const j = "<link href=\\"/x.css\\" rel=\\"stylesheet\\">"; const k = '<link rel=stylesheet href=/y.css>'; const icon = '<link rel="icon" href="/i.png">';
  const s = document.createElement('link'); s.rel = 'stylesheet'; return [i, j, k, icon, s]; })();`;
fs.writeFileSync(path.join(stage, 'a', 'lib.js'), lib);
fs.writeFileSync(path.join(stage, 'a', 'plain.js'), 'var stylesheet = 1; /* no link here */');
fs.writeFileSync(path.join(stage, 'a', 'data.b64.js'), '__pvFile("a/x","<link rel=\\"stylesheet\\">")');
assert.equal((lib.match(GATE) || []).length, 2, 'the gate sees the links before');
const n = lateStylesheetsOff(stage);
const out = fs.readFileSync(path.join(stage, 'a', 'lib.js'), 'utf8');
assert.equal(n, 3, 'three written links are changed: ' + n);
assert.equal((out.match(GATE) || []).length, 0, 'the gate finds no stylesheet link after');
assert.ok(out.includes(`'<link rel="preserve-off" href="/frozen-opt/x/cdn.example.net/npm/lib/dist/lib.css">'`), 'the link keeps its shape and asks for nothing');
assert.ok(out.includes('<link href=\\"/x.css\\" rel=\\"preserve-off\\">') && out.includes('<link rel=preserve-off href=/y.css>'), 'escaped and unquoted forms too');
assert.ok(out.includes(`'<link rel="icon" href="/i.png">'`) && out.includes(`s.rel = 'stylesheet'`), 'other links and other code are left alone');
assert.equal(out.length, lib.length + 3 * ('preserve-off'.length - 'stylesheet'.length), 'nothing else changed');
new Function(out); // still parses
assert.equal(fs.readFileSync(path.join(stage, 'a', 'plain.js'), 'utf8'), 'var stylesheet = 1; /* no link here */', 'a file with no link is untouched');
assert.ok(fs.readFileSync(path.join(stage, 'a', 'data.b64.js'), 'utf8').includes('stylesheet'), 'a file that only carries another file\'s bytes is untouched');
fs.rmSync(stage, { recursive: true, force: true });
console.log('ok: a stylesheet link a kept script writes at run time asks for nothing');
