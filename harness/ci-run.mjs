// Runs one part of the browser tests (.github/workflows/test.yml). The list is ci-browser-tests.json: a name a person
// can read, the test's file, and about how many seconds it takes. Tests are shared out longest first to whichever part
// has the least so far, so the parts take about as long as each other and the same list always splits the same way.
// Every test in the part runs even after one fails, and the failures are listed together at the end.
// Usage: node ci-run.mjs <part> <of>     run that part
//        node ci-run.mjs --plan <of>     print which tests land in which part
//        node ci-run.mjs --listed        fail if a test-*.mjs file here is run by nothing
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tests = JSON.parse(fs.readFileSync(path.join(HERE, 'ci-browser-tests.json'), 'utf8'));
// Test files no automatic run starts, each with why. Anything else unlisted is a mistake.
const NOT_RUN = { 'test-owner.mjs': 'a hand tool: needs a capture folder given to it', 'test-vet.mjs': 'needs a served copy and a live page given to it' };

export function plan(of) {
  const parts = Array.from({ length: of }, () => ({ secs: 0, tests: [] }));
  for (const t of [...tests].sort((a, b) => (b.secs || 20) - (a.secs || 20) || a.file.localeCompare(b.file))) {
    const p = parts.reduce((m, x) => (x.secs < m.secs ? x : m));
    p.tests.push(t); p.secs += t.secs || 20;
  }
  return parts;
}

const [a, b] = process.argv.slice(2);
if (a === '--listed') {
  const yml = fs.readFileSync(path.join(HERE, '..', '.github', 'workflows', 'test.yml'), 'utf8');
  const listed = new Set(tests.map((t) => t.file));
  const twice = tests.map((t) => t.file).filter((f, i, all) => all.indexOf(f) !== i);
  const gone = [...listed].filter((f) => !fs.existsSync(path.join(HERE, f)));
  const lost = fs.readdirSync(HERE).filter((f) => /^test-.*\.mjs$/.test(f) && !listed.has(f) && !(f in NOT_RUN) && !yml.includes(f));
  if (twice.length) console.error('Listed twice in ci-browser-tests.json: ' + twice.join(', '));
  if (gone.length) console.error('Listed in ci-browser-tests.json but not here: ' + gone.join(', '));
  if (lost.length) console.error('Run by nothing (add to ci-browser-tests.json, or to test.yml if it needs no browser): ' + lost.join(', '));
  process.exit(twice.length || gone.length || lost.length ? 1 : 0);
} else if (a === '--plan') {
  plan(+b || 5).forEach((p, i) => console.log(`part ${i + 1}: about ${Math.round(p.secs / 60)} min, ${p.tests.length} tests\n` + p.tests.map((t) => `  ${String(t.secs).padStart(4)}s  ${t.file}`).join('\n')));
} else if (a) {
  const of = +b || 1, mine = plan(of)[+a - 1];
  if (!mine) { console.error(`no part ${a} of ${of}`); process.exit(2); }
  const failed = [];
  for (const t of mine.tests) {
    console.log(`::group::${t.name} (${t.file})`);
    const t0 = Date.now(), r = spawnSync(process.execPath, [t.file], { cwd: HERE, stdio: 'inherit' });
    console.log('::endgroup::');
    const secs = Math.round((Date.now() - t0) / 1000);
    if (r.status === 0) console.log(`ok    ${String(secs).padStart(4)}s  ${t.name}`);
    else { failed.push(t); console.log(`::error title=${t.file}::${t.name}`); console.log(`FAIL  ${String(secs).padStart(4)}s  ${t.name}`); }
  }
  console.log(`\n${mine.tests.length - failed.length} of ${mine.tests.length} passed` + (failed.length ? `; failed:\n` + failed.map((t) => `  ${t.file}: ${t.name}`).join('\n') : ''));
  process.exit(failed.length ? 1 : 0);
}
