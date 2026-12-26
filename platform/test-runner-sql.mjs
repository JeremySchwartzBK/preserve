// Every database statement the runner can send, checked against the real tables and functions on the local test
// database. Run by test-db.sh. The runner builds its statements as text (runner.mjs sql(`...`)); a statement that names
// a column that isn't there, or is cut short by a stray comment, only failed once a job reached it (2026-11-25: a
// comment inside a statement took the runner down). Here each one is read out of runner.mjs, its values are replaced
// with empty ones, and Postgres is asked to plan it without running it (PREPARE), which fails on anything it could
// not run: unknown tables, columns and functions, wrong numbers of values, text that is not a statement.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const src = fs.readFileSync(new URL('./runner.mjs', import.meta.url), 'utf8');

// Reads a template literal's text starting just after its opening backtick: the plain pieces and the ${...} parts
// between them, each part kept as written (strings, nested templates and braces inside a part are stepped over).
function readTemplate(text, start) {
  const parts = []; let s = '', j = start;
  const skipString = (q) => { for (j++; j < text.length && text[j] !== q; j++) if (text[j] === '\\') j++; };
  for (; j < text.length; j++) {
    const c = text[j];
    if (c === '\\') { s += c + text[++j]; continue; }
    if (c === '`') break;
    if (c === '$' && text[j + 1] === '{') {
      parts.push(s); s = '';
      const from = j + 2; let depth = 1;
      for (j = from; j < text.length; j++) {
        const d = text[j];
        if (d === "'" || d === '"') { skipString(d); continue; }
        if (d === '`') { j = readTemplate(text, j + 1).end; continue; }
        if (d === '{') depth++;
        if (d === '}' && !--depth) break;
      }
      parts.push({ hole: text.slice(from, j).trim(), at: from });
      continue;
    }
    s += c;
  }
  parts.push(s);
  return { parts, end: j };
}
// The template of every sql(`...`) call in the runner.
function statements(text) {
  const out = []; let i = 0;
  while ((i = text.indexOf('sql(`', i)) >= 0) { const t = readTemplate(text, i + 5); out.push({ line: text.slice(0, i).split('\n').length, parts: t.parts }); i = t.end; }
  return out;
}

// What stands in for each ${...}. A value written with lit(...) becomes null, which fits any column. A list written as
// rows.map((r) => `...`).join(...) becomes one round of its inner statement. Anything else must be listed here by its
// exact text, so a new kind of value is looked at by a person once rather than guessed at.
const NUMBERS = new Set(['+out.cost || 0', 'LEASE', 'next', 'up.files', 'up.bytes', 'unit(p.x)', 'unit(p.y)', 'i', 'j.attempt', 'k.parts', 'k.bytes', 'k.files', 'SETTLE_MIN']);
const OTHER = {
  'msg': ['null'],
  'why': ['null'],                                                    // a lit(...) made a line earlier
  'page': ['null'],                                                   // lit(page id) or null
  "rows.join(',\\n')": ["('x', null, 'tour-draft', null, null, null, 'b', '{}'::jsonb, 0, null, 1),\n('x', null, 'tour-draft', 'b1', 0.5, 0.5, 'b', '{}'::jsonb, 1, null, 1)"],  // tour draft rows (runDraft)
  "check.judged ? ', checked_at = now()' : ''": ['', ', checked_at = now()'],
  "added ? ', published_at = now()' : ''": ['', ', published_at = now()'],
  "done.map((pg) => lit(pg.page_id)).join(', ')": ['null', 'null, null'],  // the page ids a job finished (one, or several)
  "ids ? `where c.id in (${ids.map(lit).join(',')})` : ''": ['', 'where c.id in (null,null)'],
};
function fill(parts, where) {
  let versions = [''];
  for (const p of parts) {
    let subs;
    if (typeof p === 'string') subs = [p.replace(/\\`/g, '`').replace(/\\\\/g, '\\')];
    else if (/^lit\(/.test(p.hole)) subs = ['null'];
    else if (NUMBERS.has(p.hole)) subs = ['1'];
    else if (OTHER[p.hole]) subs = OTHER[p.hole];
    else if (/^\w+\.map\(\([^)]*\) => `/.test(p.hole) && /`\)\.join\((['"]).*\1\)$/.test(p.hole)) subs = fill(readTemplate(p.hole, p.hole.indexOf('`') + 1).parts, where);
    else throw new Error(`runner.mjs line ${where}: test-runner-sql.mjs does not know what to put for \${${p.hole.slice(0, 80)}}; add it to NUMBERS or OTHER`);
    versions = versions.flatMap((v) => subs.map((x) => v + x));
  }
  return versions;
}

const found = statements(src);
const failures = []; let checked = 0;
for (const s of found) {
  // One call can send several statements, each ending its line with a semicolon; each is planned by itself.
  for (const q of fill(s.parts, s.line).flatMap((t) => t.split(/;[ \t]*(?:\n|$)/)).map((t) => t.trim()).filter(Boolean)) {
    checked++;
    const r = spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', `prepare runner_stmt as ${q}`], { encoding: 'utf8' });
    if (r.status !== 0) failures.push(`runner.mjs line ${s.line}: ${(r.stderr || r.error?.message || '').trim().split('\n').slice(0, 2).join(' ')}\n    ${q.replace(/\s+/g, ' ').slice(0, 160)}`);
  }
}
if (found.length < 25) failures.push(`only ${found.length} statements found in runner.mjs: has the way it sends them changed?`);
if (failures.length) { console.log(failures.join('\n')); console.log(`${failures.length} of ${checked} runner statements would not run`); process.exit(1); }
console.log(`runner sql: ok (${checked} statements from ${found.length} places)`);
