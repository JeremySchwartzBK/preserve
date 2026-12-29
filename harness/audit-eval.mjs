// Measures the portfolio audit against projects people already judged by eye. The bar before any designer sees a
// report: no project a person judged intact or slightly changed may come out "redesigned".
//
//   node audit-eval.mjs <labels.json> <out dir> [--only id,id] [--jobs 3]
// labels.json: [{ id, case, live?, label }] with label one of intact, small_changes, redesigned, redesigned_or_small,
// gone_or_redesigned, not_comparable. `live` is the address a hand audit found when the page has none.
// Writes <out>/results.json (one record per project, pictures beside it) and prints the tally.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './lib.mjs';
import { auditProject } from './portfolio-audit.mjs';

const [labelsFile, outDir, ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
const only = opt('--only')?.split(','), jobs = +(opt('--jobs') || 3);
let labels = JSON.parse(fs.readFileSync(labelsFile, 'utf8'));
if (only) labels = labels.filter((l) => only.includes(l.id));
fs.mkdirSync(outDir, { recursive: true });
const resFile = path.join(outDir, 'results.json');
const done = fs.existsSync(resFile) ? JSON.parse(fs.readFileSync(resFile, 'utf8')) : {};

// Which system answers count as agreeing with each hand label.
export const OK = {
  intact: ['intact', 'small_changes'], small_changes: ['small_changes', 'intact'], redesigned: ['redesigned'],
  redesigned_or_small: ['redesigned', 'small_changes'], gone_or_redesigned: ['gone', 'redesigned'], not_comparable: ['unclear'],
};
const FALSE_ALARM = (label, cat) => ['intact', 'small_changes'].includes(label) && ['redesigned', 'gone'].includes(cat);

const browser = await launch();
const todo = labels.filter((l) => !done[l.id]);
let n = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (todo.length) {
    const l = todo.shift();
    const dir = path.join(outDir, l.id); fs.mkdirSync(dir, { recursive: true });
    const cost = { ai: 0 }, t0 = Date.now();
    const rec = await auditProject(browser, { href: l.case, live: l.live || undefined }, cost, dir, 0).catch((e) => ({ internal: e.message, decision: { category: 'error' } }));
    done[l.id] = { label: l.label, ...rec, cost: +cost.ai.toFixed(4), ms: Date.now() - t0 };
    fs.writeFileSync(resFile, JSON.stringify(done, null, 1));
    console.error(`${++n}/${labels.length} ${l.id} ${l.label} -> ${rec.decision?.category} $${cost.ai.toFixed(3)}`);
  }
}));
await browser.close();

const rows = labels.map((l) => ({ id: l.id, label: l.label, cat: done[l.id]?.decision?.category, cost: done[l.id]?.cost || 0, ms: done[l.id]?.ms || 0 }));
const tally = {
  projects: rows.length,
  agree: rows.filter((r) => OK[r.label]?.includes(r.cat)).length,
  false_alarms: rows.filter((r) => FALSE_ALARM(r.label, r.cat)).map((r) => r.id),
  changes_caught: `${rows.filter((r) => ['redesigned', 'gone_or_redesigned'].includes(r.label) && ['redesigned', 'gone'].includes(r.cat)).length} of ${rows.filter((r) => ['redesigned', 'gone_or_redesigned'].includes(r.label)).length}`,
  unclear: rows.filter((r) => r.cat === 'unclear').length,
  cost_avg: +(rows.reduce((s, r) => s + r.cost, 0) / rows.length).toFixed(4),
  sec_avg: Math.round(rows.reduce((s, r) => s + r.ms, 0) / rows.length / 1000),
};
console.log(JSON.stringify(tally));
for (const r of rows) if (!OK[r.label]?.includes(r.cat)) console.log(`  ${r.id}: hand ${r.label}, audit ${r.cat}`);
