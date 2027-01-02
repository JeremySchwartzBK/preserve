// What is live right now, read from Cloudflare and the database instead of from notes (code review, 2027-01-02: the
// notes said a go-live had happened that a second one, six seconds later, had overwritten). Reads only.
//   node whats-live.mjs            needs CLOUDFLARE_API_TOKEN (or the cloud workspace's proxy); add SUPABASE_PROJECT_REF
//                                  for the database line
// Prints, per piece: when it last went live, from which commit (as far as the deploy said), and how far main is ahead.
import { execFileSync } from 'node:child_process';
import { order, target, readApplied, statusOf, checkOf, notLive } from './db.mjs';

const ACCOUNT = '1dcf2dbf05caa4963ed872ff035bc9db';
const api = async (p) => {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}${p}`, { headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN || 'injected-by-proxy'}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(`${p}: ${r.status} ${JSON.stringify(j.errors || '').slice(0, 200)}`);
  return j.result;
};
const git = (...a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
// How many commits on main touch these paths since a commit; null when the commit isn't known here.
export const behind = (sha, paths) => (sha && git('cat-file', '-t', sha) === 'commit' ? +git('rev-list', '--count', `${sha}..origin/main`, '--', ...paths) : null);
// A commit named in a deploy's message or metadata: "main 8abb3c4, image 8abb3c4" or a bare hash.
export const shaIn = (text) => (String(text || '').match(/\b[0-9a-f]{7,40}\b/) || [])[0] || null;
const line = (what, when, sha, note, paths) => {
  const n = behind(sha, paths);
  console.log(`${what.padEnd(8)} ${String(when || '?').slice(0, 16).replace('T', ' ')}Z  ${sha ? `commit ${sha.slice(0, 7)}` : 'commit not recorded'}${n === null ? '' : n ? `, main is ${n} commit${n === 1 ? '' : 's'} ahead for this piece` : ', same as main'}${note ? `  (${note})` : ''}`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  git('fetch', '-q', 'origin', 'main');
  const dep = (await api('/workers/scripts/preserve-runner/deployments')).deployments || [];
  const ver = dep[0] ? await api(`/workers/scripts/preserve-runner/versions/${dep[0].versions[0].version_id}`) : null;
  const msg = dep[0]?.annotations?.['workers/message'] || '';
  line('host', dep[0]?.created_on, shaIn(msg), `version ${dep[0]?.versions[0].version_id.slice(0, 8)}${/^Automatic/.test(msg) || !msg ? ', deployed by hand with no note' : ''}; RUNNERS_MAX ${ver?.resources?.bindings?.find((b) => b.name === 'RUNNERS_MAX')?.text ?? '?'}`, ['platform/host']);
  if (dep[1] && Date.parse(dep[0].created_on) - Date.parse(dep[1].created_on) < 10 * 60e3) console.log(`         note: the deploy before it (${dep[1].versions[0].version_id.slice(0, 8)}) was only ${Math.round((Date.parse(dep[0].created_on) - Date.parse(dep[1].created_on)) / 1000)} s earlier; check that it was not overwritten by mistake`);
  const app = ((await api('/containers/applications')) || []).find((a) => a.name === 'preserve-runner-runner');
  const tag = app?.configuration?.image?.split(':').pop();
  line('runner', app?.updated_at, shaIn(tag), `image ${tag}`, ['harness', 'platform/runner.mjs', 'Dockerfile']);
  for (const [what, project, paths] of [['viewer', 'preserve-view', ['platform/worker/src']], ['app', 'preserve-app', ['app']], ['website', 'preserve-site', ['site']]]) {
    const d = (await api(`/pages/projects/${project}`)).canonical_deployment || {};
    const m = d.deployment_trigger?.metadata || {};
    // A "dirty" deploy was made from files that were not exactly a commit: the hash is where they started from at best.
    line(what, d.created_on, m.commit_hash || null, `${m.commit_dirty ? 'not exactly this commit' : 'exactly this commit'}${m.commit_message ? `: ${m.commit_message.split('\n')[0].slice(0, 70)}` : ''}`, paths);
  }
  if (process.env.SUPABASE_PROJECT_REF || process.env.PGHOST) {
    const faults = checkOf(statusOf(order(), await readApplied(target())), notLive());
    console.log(`database ${faults.length ? `${faults.length} file(s) out of step with the code:` : 'in step with the code'}`);
    for (const f of faults) console.log(`         ${f}`);
  }
}
