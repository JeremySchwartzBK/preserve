// Runs a command with a time cap that holds: when the time is up, the command and everything it started (browsers
// included) are stopped together, and the caller gets an error that says which step ran out of time. The quality check
// used to run inside the copy job with no cap at all, so a check that hung held its runner until someone noticed
// (pipeline review, 2026-12-03).
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

// What the machine had left, for a step that crashed: four checks of one job crashed within seconds of starting, with
// nothing in the error to say why, and two more hung until their time ran out (Bon Vivant Cakes, 2026-12-29).
const memoryLeft = () => { try { return +/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1] * 1024; } catch { return os.freemem(); } };
function machineLeft() {
  const gb = (n) => (n / 2 ** 30).toFixed(1) + ' GB';
  let disk = '', procs = '';
  try { const s = fs.statfsSync(os.tmpdir()); disk = `, disk ${gb(s.bavail * s.bsize)}`; } catch {}
  try { procs = `, ${fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x)).length} processes`; } catch {}
  return `free: memory ${gb(memoryLeft())}${disk}${procs}`;
}

// Resolves with what the command printed; its error output goes straight to ours (the job's log), and its last lines
// are kept for the error a crash is reported with.
export function runCapped(cmd, argv, timeoutMs, { cwd, label, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { cwd, ...(env ? { env } : {}), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const name = label || path.basename(argv[0] || cmd);
    let out = '', err = '', late = false;
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { process.stderr.write(d); err = (err + d).slice(-4000); });
    const stopAll = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { try { p.kill('SIGKILL'); } catch {} } };
    const t = setTimeout(() => { late = true; stopAll(); }, timeoutMs);
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    // Something it started may still hold its output open once it has gone: that goes with it too, and is not waited for.
    p.on('exit', () => { stopAll(); setTimeout(() => { p.stdout.destroy(); p.stderr.destroy(); }, 3000).unref(); });
    p.on('close', (code) => {
      clearTimeout(t);
      const fail = (m, more) => reject(Object.assign(new Error(m), more));
      if (late) return fail(`${name} timed out after ${Math.round(timeoutMs / 1000)}s`, { timedOut: true });
      // Anything it left running goes with it.
      stopAll();
      if (code === 0) return resolve(out);
      const words = (out.trim() || err.split('\n').filter((l) => l.trim() && !/^\s*(at |check: |\(Use `node|Node\.js v)|^\(node:\d+\)/.test(l)).join('\n')).trim().split('\n').slice(-3).join(' | ').slice(-400);
      fail(`${name} exited ${code ?? 'on a signal'}: ${words} (${machineLeft()})`, { crashed: true });
    });
  });
}

// Runs one check per page, up to `together` side by side; `check(page)` rejects when a check could not be finished.
// `lost(page, error)` is told of a page that got no check, and throws when the copy cannot go on without it.
// A check that crashed (not one that judged) is tried once more when the others are done, one page at a time, the
// submitted page first: when the machine runs short, every check started from then on crashes within seconds and the
// ones under way hang until their time is up, and a whole copy was lost with pages nothing was wrong with
// (2026-12-29). One that ran out of time is tried again only where another check crashed meanwhile.
// `room`: { free, settle, every } holds a page's check back while others run and less than `free` bytes of memory are
// left; a check takes a while to reach its size, so each start is given `settle` ms before the next is weighed. One
// check always runs, however little is left.
export async function checkPages(pages, { together = 3, check, lost, again = true, main = () => false, log = () => {}, room = null, left = memoryLeft }) {
  const waiting = [...pages], second = []; let crashes = 0, stopped = null, running = 0, last = 0, turn = Promise.resolve();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const place = () => (turn = turn.then(async () => {
    let said = false;
    while (room && running && waiting.length && !stopped && (Date.now() - last < room.settle || left() < room.free)) {
      if (!said && Date.now() - last >= room.settle) { said = true; log('next check waits for memory', `${(left() / 2 ** 30).toFixed(1)} GB left, ${running} running`); }
      await wait(room.every || 5000);
    }
    running++; last = Date.now();
  }));
  const give = (p, e) => { try { lost(p, e); } catch (x) { stopped ||= x; } };
  // Every check that started is waited for, so none is left running behind a job that has already failed.
  await Promise.all(Array.from({ length: Math.min(together, waiting.length) }, async () => {
    while (waiting.length && !stopped) {
      await place();
      if (stopped || !waiting.length) { running--; break; }
      const p = waiting.shift();
      try { await check(p); } catch (e) { if (e.crashed) crashes++; if (again && (e.crashed || e.timedOut)) second.push([p, e]); else give(p, e); }
      running--;
    }
  }));
  for (const [p, e] of second.sort((a, b) => main(b[0]) - main(a[0]))) {
    if (stopped) break;
    if (!e.crashed && !crashes) { give(p, e); continue; }
    log('check tried again', p.path, e.message);
    try { await check(p); } catch (x) { give(p, x); }
  }
  if (stopped) throw stopped;
}
