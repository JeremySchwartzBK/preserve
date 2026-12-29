// When a content file was first published and last changed, from git (falls back to today when git has no record).
import { execFileSync } from 'node:child_process';
function git(args) {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; }
}
export function fileDates(file) {
  const all = git(['log', '--follow', '--format=%cI', '--', file]).split('\n').filter(Boolean);
  const now = new Date().toISOString();
  return { published: all.at(-1) || now, modified: all[0] || now };
}
