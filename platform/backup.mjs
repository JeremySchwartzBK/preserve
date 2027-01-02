// A second copy of every accepted Preserve, in a bucket nothing else writes to (code review, 2027-01-02: accepted
// Preserves sat in one bucket with no protection, their capture is deleted on Accept and the site changes, so a lost
// one could not be made again).
//
// What is kept: the accepted version's pages (copies/<id>/v<version>/) and the files its pages share
// (copies/<id>/a/), under the same names, plus copies/<id>/backup.json saying which version and when. A file already
// in the backup is never written again and nothing here deletes from the backup while the Preserve exists, so a
// mistake in the main bucket cannot travel. Thirty days after a Preserve is deleted by its owner, its backup goes too.
//
// The runner does this in its upkeep once PRESERVE_BACKUP_BUCKET names the bucket (runner.mjs); off without it.
// By hand, from this folder (the bucket names are the main one and the backup):
//   node backup.mjs status  <id> <version>          what the backup lacks
//   node backup.mjs backup  <id> <version> --yes    copy what it lacks
//   node backup.mjs restore <id> <version> --yes    put back into the main bucket what is missing there
//   (restore never overwrites a file that is there; add --replace to put the backup's files over them)
import { cloudflareStore } from './worker/copy-store.mjs';

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript', json: 'application/json', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', ico: 'image/x-icon', txt: 'text/plain; charset=utf-8' };
const typeOf = (key) => TYPES[key.split('.').pop().toLowerCase()] || 'application/octet-stream';
const okId = (id) => { if (!/^[a-z0-9]{8}$/.test(String(id))) throw new Error(`not a copy id: ${id}`); return id; };
const okVersion = (v) => { if (!Number.isInteger(+v) || +v < 1) throw new Error(`not a version: ${v}`); return +v; };
const prefixes = (id, version) => [`copies/${okId(id)}/a/`, `copies/${id}/v${okVersion(version)}/`];
const marker = (id) => `copies/${id}/backup.json`;

// The files of one accepted version that `to` lacks.
export async function missing(from, to, { id, version }) {
  const out = [];
  for (const p of prefixes(id, version)) {
    const have = new Set(await to.list(p));
    for (const k of await from.list(p)) { if (!k.startsWith(p)) throw new Error(`listing ${p} returned ${k}`); if (!have.has(k)) out.push(k); }
  }
  return out;
}

async function copyKeys(from, to, keys, together = 6) {
  const q = [...keys];
  await Promise.all(Array.from({ length: Math.min(together, q.length) }, async () => { for (let k; (k = q.shift());) await to.put(k, await from.get(k), typeOf(k)); }));
}

// Main bucket -> backup. Returns how many files were copied and how many the version has. A version with no files
// in the main bucket is an error, not an empty backup.
export async function backupCopy(main, backup, { id, version, now = () => new Date() }) {
  const all = (await Promise.all(prefixes(id, version).map((p) => main.list(p)))).flat();
  if (!all.some((k) => k.startsWith(`copies/${id}/v${version}/`))) throw new Error(`nothing stored for ${id} v${version}`);
  const todo = await missing(main, backup, { id, version });
  await copyKeys(main, backup, todo);
  const left = await missing(main, backup, { id, version });
  if (left.length) throw new Error(`${left.length} files did not reach the backup (first: ${left[0]})`);
  await backup.put(marker(id), JSON.stringify({ id, version, files: all.length, at: now().toISOString() }), 'application/json');
  return { copied: todo.length, files: all.length };
}

// Backup -> main bucket: what is missing there, or with replace every file of the version.
export async function restoreCopy(main, backup, { id, version, replace = false }) {
  const keys = replace ? (await Promise.all(prefixes(id, version).map((p) => backup.list(p)))).flat() : await missing(backup, main, { id, version });
  await copyKeys(backup, main, keys);
  return { restored: keys.length };
}

// A deleted Preserve's backup, removed. Only ever under copies/<id>/.
export async function purgeBackup(backup, id) {
  const p = `copies/${okId(id)}/`;
  const keys = await backup.list(p);
  for (const k of keys) { if (!k.startsWith(p)) throw new Error(`listing ${p} returned ${k}`); await backup.del(k).catch((e) => { if (!/: 404 /.test(e.message)) throw e; }); }
  return keys.length;
}

export const ACCOUNT = '1dcf2dbf05caa4963ed872ff035bc9db';
export const backupStore = (bucket = process.env.PRESERVE_BACKUP_BUCKET) => (bucket ? cloudflareStore({ account: ACCOUNT, bucket }) : null);

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, id, version, ...rest] = process.argv.slice(2);
  const bucket = process.env.PRESERVE_BACKUP_BUCKET;
  if (!['status', 'backup', 'restore'].includes(cmd) || !id || !version || !bucket) { console.error('Usage: PRESERVE_BACKUP_BUCKET=<bucket> node backup.mjs status|backup|restore <id> <version> [--yes] [--replace]'); process.exit(1); }
  const main = cloudflareStore({ account: ACCOUNT, bucket: 'preserve-copies' }), backup = backupStore(bucket);
  if (cmd === 'status') { const m = await missing(main, backup, { id, version }); const r = await missing(backup, main, { id, version }); console.log(`${id} v${version}: the backup lacks ${m.length} files, the main bucket lacks ${r.length} that the backup has`); for (const k of [...m, ...r].slice(0, 20)) console.log('  ' + k); process.exit(m.length || r.length ? 2 : 0); }
  if (!rest.includes('--yes')) { console.error(`${cmd} ${id} v${version} with backup bucket ${bucket}: nothing done. Add --yes to go ahead.`); process.exit(1); }
  console.log(cmd === 'backup' ? await backupCopy(main, backup, { id, version }) : await restoreCopy(main, backup, { id, version, replace: rest.includes('--replace') }));
}
