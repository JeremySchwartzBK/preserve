// The pages of one copy share their a/ files (inner-pages plan, step 1): one name must mean the same bytes on every
// page (share-files.mjs), and a font shared by two pages keeps the characters of both (subset-fonts.py with several
// folders). Run: node test-share-files.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { shareFiles } from './share-files.mjs';

let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
const page = (name, files) => {
  const stage = path.join(T, name);
  fs.mkdirSync(path.join(stage, 'a'), { recursive: true });
  for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(stage, f), s);
  return { stage };
};

// Same name, same bytes: left alone. Same name, other bytes: the later page gets its own name, mentioned everywhere on
// that page and nowhere else; a longer name that ends the same way is untouched. A stylesheet that mentions the renamed
// file now differs from its namesake on the first page, so it is renamed too.
const html = '<link rel="stylesheet" href="a/x.css"><link href="a/data.x.css"><img src="a/pic.webp">';
const one = page('one', { 'desktop.html': html, 'mobile.html': html, 'a/x.css': 'body{color:red}', 'a/data.x.css': 'p{}', 'a/pic.webp': 'P', 'a/f.css': '@import "x.css";' });
const two = page('two', { 'desktop.html': html, 'mobile.html': html, 'a/x.css': 'body{color:blue}', 'a/data.x.css': 'p{}', 'a/pic.webp': 'P', 'a/f.css': '@import "x.css";' });
const r = shareFiles([one, two]);
ok(r.renamed === 2, `two files renamed (${r.renamed})`);
const moved = fs.readdirSync(path.join(two.stage, 'a')).find((f) => /^x-[0-9a-f]{8}\.css$/.test(f));
ok(!!moved && !fs.existsSync(path.join(two.stage, 'a', 'x.css')), `second page's x.css has its own name (${moved})`);
ok(fs.readFileSync(path.join(two.stage, 'a', moved), 'utf8') === 'body{color:blue}', 'with its own bytes');
for (const f of ['desktop.html', 'mobile.html']) {
  const s = fs.readFileSync(path.join(two.stage, f), 'utf8');
  ok(s.includes(`a/${moved}`) && s.includes('a/data.x.css') && !s.includes('"a/x.css"'), `${f} on the second page points at it, data.x.css untouched`);
}
const f2 = fs.readdirSync(path.join(two.stage, 'a')).find((f) => /^f-[0-9a-f]{8}\.css$/.test(f));
ok(!!f2 && fs.readFileSync(path.join(two.stage, 'a', f2), 'utf8') === `@import "${moved}";`, `the stylesheet that imports it points at it, under its own name too (${f2})`);
ok(fs.readFileSync(path.join(one.stage, 'desktop.html'), 'utf8') === html && fs.existsSync(path.join(one.stage, 'a', 'x.css')), 'first page unchanged');
ok(shareFiles([one, two]).renamed === 0, 'run again: nothing left to rename');

// A font on two pages is cut to the text of both, and comes out the same on each.
const font = new URL('../platform/fonts/inter.woff2', import.meta.url);
const fa = page('fa', { 'desktop.html': '<p>Quokka</p>' }), fb = page('fb', { 'desktop.html': '<p>Zebra 東</p>' });
for (const p of [fa, fb]) fs.copyFileSync(font, path.join(p.stage, 'a', 'f1.woff2'));
const sub = spawnSync('python3', [new URL('./subset-fonts.py', import.meta.url).pathname, fa.stage, fb.stage], { encoding: 'utf8' });
ok(sub.status === 0, 'subset-fonts runs on two folders' + (sub.status ? ': ' + sub.stderr.slice(-300) : ''));
const A = fs.readFileSync(path.join(fa.stage, 'a', 'f1.woff2')), B = fs.readFileSync(path.join(fb.stage, 'a', 'f1.woff2'));
ok(A.equals(B), 'the shared font is the same file on both pages');
const before = fs.statSync(font).size;
ok(A.length < before, `and smaller (${before} -> ${A.length} bytes)`);
const cmap = spawnSync('python3', ['-c', 'import sys; from fontTools.ttLib import TTFont; c=TTFont(sys.argv[1]).getBestCmap(); print(int(ord("Q") in c), int(ord("Z") in c))', path.join(fa.stage, 'a', 'f1.woff2')], { encoding: 'utf8' });
ok(cmap.stdout.trim() === '1 1', `it has letters from both pages (Q, Z: ${cmap.stdout.trim()})`);

fs.rmSync(T, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
