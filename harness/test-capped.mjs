// A step given a time cap is stopped when the time is up, along with everything it started, and the error names the
// step (capped.mjs; the quality check had no cap).
// Usage: node test-capped.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { runCapped } from './capped.mjs';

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
