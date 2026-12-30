// The size check at other widths leaves out a widget the live page couldn't show us because its host's bot check
// stopped our browser (resize.mjs botCheckedBlocks; Colorize's sign-up form behind Vercel's Security Checkpoint, Nov 29
// showcase re-run): the live picture has a "verify your browser" box where the copy keeps the real form.
// Usage: node test-resize-botcheck.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from './gate.mjs';
import { resizeCheck } from './resize.mjs';
import { BOT_CHECK_RE } from './lib.mjs';

assert.ok(BOT_CHECK_RE.test("We couldn't verify the security of your connection."), "a film player's refusal is one too");
assert.ok(!BOT_CHECK_RE.test('We verify every booking. The security of your home matters.'), 'ordinary words are not');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rb-'));
const page = (inner) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#c9a;font:20px sans-serif}
#block-form{margin:40px auto;width:800px;max-width:90%;height:700px}</style><h1 style="margin:40px">Email sign-up</h1><div id="block-form" class="sqs-block">${inner}</div>`;
const check = `<iframe style="width:100%;height:700px;border:0;background:#fff" srcdoc="<body style='background:#fff;font:24px sans-serif'><h1>Failed to verify your browser</h1><p>Code 21</p><p>Vercel Security Checkpoint</p></body>"></iframe>`;
const form = `<form style="padding:200px 40px;background:#335;height:300px"><input placeholder="Email" style="width:60%;font-size:24px"><button style="font-size:24px">Sign up</button></form>`;
fs.mkdirSync(path.join(dir, 'live')); fs.mkdirSync(path.join(dir, 'c'));
fs.writeFileSync(path.join(dir, 'live', 'index.html'), page(check));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, 'c', l + '.html'), page(form));
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const r = (await resizeCheck(`${base}/live/index.html`, `${base}/c`, path.join(dir, 'out'), { widths: { desktop: [1024] } })).desktop[0];
srv.close();
assert.equal(r.botCheckedLeftOut, 1, `the blocked widget is left out (${JSON.stringify(r)})`);
assert.ok(r.fullPage.pct < 3, `so the page reads as the same: ${r.fullPage.pct}%`);
console.log('resize botcheck: ok');
process.exit(0);
