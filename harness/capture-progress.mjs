// Where a capture had got to when it was stopped. The capture writes capture-steps.json as it goes (each finished
// part, with the seconds since it began); a copy job that stops it at the time limit used to say only "timed out",
// so a site that never finishes on the live runner but copies fine elsewhere gave no clue where it sat (two
// competition winners, spot check 4, 2026-12-19). This reads that file and says the last part that finished.
import fs from 'node:fs';
import path from 'node:path';

export function captureProgress(siteDir) {
  let steps;
  try { steps = JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-steps.json'), 'utf8')); } catch { return 'no part of the capture had finished'; }
  const done = Object.entries(steps || {}).filter(([, s]) => typeof s === 'number').sort((a, b) => a[1] - b[1]);
  if (!done.length) return 'no part of the capture had finished';
  const [name, s] = done[done.length - 1];
  // The slowest single part so far: the gap between one finished part and the one before it.
  let slow = null; for (let i = 1; i < done.length; i++) { const d = done[i][1] - done[i - 1][1]; if (!slow || d > slow[1]) slow = [done[i][0], d]; }
  return `${done.length} parts of the capture had finished, the last "${name}" at ${Math.round(s)}s` + (slow && slow[1] >= 30 ? `; the slowest was "${slow[0]}", ${Math.round(slow[1])}s` : '');
}
