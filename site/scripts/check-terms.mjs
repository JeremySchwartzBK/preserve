// Fails when a retired product term (site/src/data/terms.json) is still in anything users read: the website and Help
// Center, the app, and the words shown on Preserves. Code comments are skipped, and so are code-only names, since
// only what users read has to follow a rename. Run: node site/scripts/check-terms.mjs (from anywhere).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const { terms } = JSON.parse(readFileSync(join(root, 'site/src/data/terms.json'), 'utf8'));

// Where user-facing words live. Add a place here when it starts holding text users read (email templates, for one).
const PLACES = [
  { dir: 'site/src', exts: ['.md', '.astro', '.json'], skip: ['site/src/data/terms.json'] },
  { dir: 'app', exts: ['.js', '.html'], skip: ['app/demo'] },
  { dir: 'platform/tour', exts: ['.js'] },
];

const files = (dir, exts, skip = []) => {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n), rel = relative(root, p);
      if (skip.some((s) => rel === s || rel.startsWith(s + '/'))) continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (exts.includes(extname(n))) out.push(p);
    }
  };
  walk(join(root, dir));
  return out;
};

// Blank out comments but keep line numbers. Good enough for our own files: a "//" inside a string such as a URL is
// left alone because it follows ':' (https://).
const stripComments = (src, ext) => {
  if (ext === '.md' || ext === '.json') return src;
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, pre) => pre + ' '.repeat(m.length - pre.length));
};

const retired = terms.flatMap((t) => t.retired.map((r) => ({ old: r, now: t.name })));
const hits = [];
for (const place of PLACES) {
  for (const f of files(place.dir, place.exts, place.skip)) {
    const text = stripComments(readFileSync(f, 'utf8'), extname(f));
    text.split('\n').forEach((line, i) => {
      for (const { old, now } of retired) {
        // Whole words only, and exact case: "Talent" the label is retired, "talent" in a code name is not.
        // A string that is exactly the term ('lookalike') is a code value, not words users read, so it is skipped.
        const re = new RegExp(`(?<![\\w-])${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g');
        const prose = [...line.matchAll(re)].some((m) => {
          const before = line[m.index - 1], after = line[m.index + old.length];
          return !(before && before === after && `'"\``.includes(before));
        });
        if (prose) hits.push(`${relative(root, f)}:${i + 1}  "${old}" (now "${now}")  ${line.trim().slice(0, 120)}`);
      }
    });
  }
}
if (hits.length) {
  console.log(`${hits.length} retired term${hits.length === 1 ? '' : 's'} still in text users read:\n` + hits.join('\n'));
  process.exit(1);
}
console.log(`No retired terms found (${retired.length} retired terms checked).`);
