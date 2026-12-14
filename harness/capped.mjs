// Runs a command with a time cap that holds: when the time is up, the command and everything it started (browsers
// included) are stopped together, and the caller gets an error that says which step ran out of time. The quality check
// used to run inside the copy job with no cap at all, so a check that hung held its runner until someone noticed
// (pipeline review, 2026-12-03).
import { spawn } from 'node:child_process';
import path from 'node:path';

// Resolves with what the command printed; its error output goes straight to ours (the job's log).
export function runCapped(cmd, argv, timeoutMs, { cwd, label, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { cwd, ...(env ? { env } : {}), stdio: ['ignore', 'pipe', 'inherit'], detached: true });
    const name = label || path.basename(argv[0] || cmd);
    let out = '', late = false;
    p.stdout.on('data', (d) => { out += d; });
    const stopAll = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { try { p.kill('SIGKILL'); } catch {} } };
    const t = setTimeout(() => { late = true; stopAll(); }, timeoutMs);
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => {
      clearTimeout(t);
      if (late) return reject(new Error(`${name} timed out after ${Math.round(timeoutMs / 1000)}s`));
      // Anything it left running goes with it.
      stopAll();
      code === 0 ? resolve(out) : reject(new Error(`${name} exited ${code}: ${out.trim().split('\n').slice(-3).join(' | ').slice(0, 400)}`));
    });
  });
}
