// A step given a time cap is stopped when the time is up, along with everything it started, and the error names the
// step (capped.mjs; the quality check had no cap).
// Usage: node test-capped.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { runCapped, checkPages } from './capped.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-capped-'));
// Stopped but not yet cleared from the process table (a zombie) counts as stopped.
const alive = (pid) => { try { process.kill(pid, 0); } catch { return false; } try { return !/^State:\s+Z/m.test(fs.readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return true; } };
// A step that starts a helper of its own and then hangs, as a check with a stuck browser does.
const hang = path.join(dir, 'hang.mjs');
fs.writeFileSync(hang, `import { spawn } from 'node:child_process'; import fs from 'node:fs';
const c = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
fs.writeFileSync(process.argv[2], process.pid + ' ' + c.pid); setInterval(() => {}, 1000);`);
const pids = path.join(dir, 'pids');
const t0 = Date.now();
await assert.rejects(runCapped(process.execPath, [hang, pids], 1500, { label: 'quality-check' }), /quality-check timed out after 2s/);
assert.ok(Date.now() - t0 < 5000, 'stopped when the time was up');
await new Promise((r) => setTimeout(r, 300));
const [step, helper] = fs.readFileSync(pids, 'utf8').split(' ').map(Number);
assert.ok(!alive(step), 'the step is stopped'); assert.ok(!alive(helper), 'and so is what it started');
// A step that finishes in time hands back what it printed; one that fails says how.
assert.equal((await runCapped(process.execPath, ['-e', 'console.log("done")'], 5000)).trim(), 'done');
await assert.rejects(runCapped(process.execPath, ['-e', 'console.log("why"); process.exit(3)'], 5000, { label: 'x' }), /x exited 3: why/);
fs.rmSync(dir, { recursive: true, force: true });
console.log('capped: ok');

// A step can be handed its own environment (pages checked side by side each get their own pins file).
assert.equal((await runCapped(process.execPath, ['-e', 'console.log(process.env.PV_T || "none")'], 5000, { env: { ...process.env, PV_T: 'mine' } })).trim(), 'mine');
assert.equal((await runCapped(process.execPath, ['-e', 'console.log(process.env.PV_T || "none")'], 5000)).trim(), 'none');

// A crash is reported with the last thing the step said and what the machine had left.
await assert.rejects(runCapped(process.execPath, ['-e', 'console.error("no space left"); process.exit(1)'], 5000, { label: 'quality-check' }), (e) => e.crashed && /quality-check exited 1: no space left \(free: memory [\d.]+ GB, disk [\d.]+ GB/.test(e.message));
await assert.rejects(runCapped(process.execPath, ['-e', 'setInterval(()=>{},1e3)'], 300, { label: 'x' }), (e) => e.timedOut === true);
// A helper that keeps the step's output open after it has gone is not waited for.
{ const t = Date.now(); await runCapped(process.execPath, ['-e', 'require("child_process").spawn(process.execPath,["-e","setTimeout(()=>{},15000)"],{stdio:"inherit",detached:true}).unref();setTimeout(()=>process.exit(0),200)'], 20000); assert.ok(Date.now() - t < 8000, 'not held up by a helper'); }

// Pages checked side by side. bad: how each page's first and second try end.
const run = async (bad, opts = {}) => {
  const tries = [], dropped = [], left = Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, [...v]])); let now = 0, most = 0, late = 0;
  const pages = ['', 'a', 'b', 'c', 'd'].map((path) => ({ path }));
  const check = async (p) => { const n = tries.filter((x) => x === p.path).length; tries.push(p.path); now++; most = Math.max(most, now); if (n) late = Math.max(late, now); await new Promise((r) => setTimeout(r, 5)); now--; const how = left[p.path]?.shift(); if (how) throw Object.assign(new Error(how), { [how]: true }); };
  let error = null; try { await checkPages(pages, { check, main: (p) => p.path === '', lost: (p, e) => { if (p.path === '') throw e; dropped.push(p.path); }, ...opts }); } catch (e) { error = e.message; }
  return { tries: tries.length, order: tries.slice(5), dropped, error, most, late };
};
assert.deepEqual(await run({}), { tries: 5, order: [], dropped: [], error: null, most: 3, late: 0 }, 'all well: one check each, three at a time');
assert.deepEqual(await run({ '': ['timedOut'], a: ['timedOut'], b: ['crashed'], c: ['crashed'] }), { tries: 9, order: ['', 'a', 'b', 'c'], dropped: [], error: null, most: 3, late: 1 }, 'the machine ran short: each again, one at a time, the submitted page first');
assert.deepEqual(await run({ a: ['timedOut'] }), { tries: 5, order: [], dropped: ['a'], error: null, most: 3, late: 0 }, 'a page that is simply too slow is not tried again');
assert.equal((await run({ '': ['timedOut'] })).error, 'timedOut', 'and the submitted page ends the job, as before');
assert.deepEqual((await run({ b: ['crashed', 'crashed'] })).dropped, ['b'], 'one that crashes twice is left out');
{ const r = await run({ '': ['crashed', 'crashed'], b: ['crashed'] }); assert.equal(r.error, 'crashed'); assert.equal(r.tries, 6, 'and once the submitted page is lost nothing more is tried'); }
assert.deepEqual((await run({ b: ['crashed'] }, { again: false })).dropped, ['b'], 'rule off: as before');
// Memory: with 12 GB and checks of 4 GB each, two run side by side and the third waits; with plenty, three; one always runs.
{
  const G = 2 ** 30, side = async (each, total, room) => { let now = 0, most = 0, done = 0; await checkPages(['', 'a', 'b', 'c', 'd'], { room, left: () => (total - now * each) * G, lost: () => {}, check: async () => { now++; most = Math.max(most, now); await new Promise((r) => setTimeout(r, 60)); now--; done++; } }); return [most, done]; };
  const room = { free: 5 * G, settle: 5, every: 5 };
  assert.deepEqual(await side(4, 12, room), [2, 5], 'two of the heavy ones');
  assert.deepEqual(await side(2, 12, room), [3, 5], 'three of the light ones');
  assert.deepEqual(await side(9, 4, room), [1, 5], 'one at a time on a full machine, and all are done');
  assert.deepEqual(await side(4, 12, null), [3, 5], 'no limit given: as before');
}
console.log('capped, again: ok');
