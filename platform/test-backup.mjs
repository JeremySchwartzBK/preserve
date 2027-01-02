// The second copy of accepted Preserves (backup.mjs). Run: node test-backup.mjs
import assert from 'node:assert/strict';
import { backupCopy, restoreCopy, purgeBackup, missing } from './backup.mjs';

function fakeStore(files = {}) {
  const have = new Map(Object.entries(files)); const puts = [];
  return { have, puts,
    list: async (prefix) => [...have.keys()].filter((k) => k.startsWith(prefix)),
    get: async (k) => { if (!have.has(k)) throw new Error(`GET ${k}: 404 not found`); return have.get(k); },
    put: async (k, body, type) => { have.set(k, body); puts.push([k, type]); },
    del: async (k) => { if (!have.delete(k)) throw new Error(`DELETE ${k}: 404 not found`); } };
}
const id = 'k7f2qx9m';
const main = fakeStore({ [`copies/${id}/a/abc.webp`]: 'A', [`copies/${id}/a/f.woff2`]: 'F', [`copies/${id}/v1/manifest.json`]: 'old', [`copies/${id}/v2/manifest.json`]: 'M', [`copies/${id}/v2/p/ab12/desktop.html`]: 'D',
  [`copies/${id}/v2/p/ab12/mobile.html`]: 'P', 'copies/zzzzzzzz/v2/manifest.json': 'other', [`logs/${id}/a1-t1.log`]: 'log', [`lookup/copy/${id}.json`]: '{}' });
const backup = fakeStore();
const at = () => new Date('2027-01-02T00:00:00Z');

assert.deepEqual(await backupCopy(main, backup, { id, version: 2, now: at }), { copied: 5, files: 5 });
assert.deepEqual([...backup.have.keys()].sort(), [`copies/${id}/a/abc.webp`, `copies/${id}/a/f.woff2`, `copies/${id}/backup.json`, `copies/${id}/v2/manifest.json`, `copies/${id}/v2/p/ab12/desktop.html`, `copies/${id}/v2/p/ab12/mobile.html`],
  'the accepted version and its shared files, and nothing else: no other version, Preserve, log or lookup record');
assert.deepEqual(JSON.parse(backup.have.get(`copies/${id}/backup.json`)), { id, version: 2, files: 5, at: '2027-01-02T00:00:00.000Z' });
assert.equal(backup.puts.find((p) => p[0].endsWith('desktop.html'))[1], 'text/html; charset=utf-8');
assert.equal(backup.puts.find((p) => p[0].endsWith('f.woff2'))[1], 'font/woff2');

// A file changed in the main bucket afterwards does not travel: the backup keeps the accepted one.
main.have.set(`copies/${id}/v2/p/ab12/desktop.html`, 'BROKEN');
assert.deepEqual(await backupCopy(main, backup, { id, version: 2, now: at }), { copied: 0, files: 5 });
assert.equal(backup.have.get(`copies/${id}/v2/p/ab12/desktop.html`), 'D');

// Files lost from the main bucket come back; one that is there is left alone unless asked.
main.have.delete(`copies/${id}/v2/p/ab12/mobile.html`); main.have.delete(`copies/${id}/a/abc.webp`);
assert.deepEqual((await missing(backup, main, { id, version: 2 })).sort(), [`copies/${id}/a/abc.webp`, `copies/${id}/v2/p/ab12/mobile.html`]);
assert.deepEqual(await restoreCopy(main, backup, { id, version: 2 }), { restored: 2 });
assert.equal(main.have.get(`copies/${id}/v2/p/ab12/mobile.html`), 'P');
assert.equal(main.have.get(`copies/${id}/v2/p/ab12/desktop.html`), 'BROKEN', 'not overwritten by a plain restore');
assert.deepEqual(await restoreCopy(main, backup, { id, version: 2, replace: true }), { restored: 5 });
assert.equal(main.have.get(`copies/${id}/v2/p/ab12/desktop.html`), 'D');
assert.equal(main.have.get(`copies/${id}/v1/manifest.json`), 'old', 'other versions untouched');

// Nothing stored is an error, never an empty backup marked done.
await assert.rejects(backupCopy(main, backup, { id, version: 7 }), /nothing stored/);
await assert.rejects(backupCopy(fakeStore({ [`copies/${id}/a/abc.webp`]: 'A' }), fakeStore(), { id, version: 2 }), /nothing stored/);
// A copy that does not arrive is an error.
const deaf = fakeStore(); deaf.put = async () => {};
await assert.rejects(backupCopy(main, deaf, { id, version: 2 }), /did not reach the backup/);
for (const bad of ['', 'k7f2', '../zzzzzzzz', 'K7F2QX9M', undefined]) { await assert.rejects(backupCopy(main, backup, { id: bad, version: 2 }), /not a copy id/); await assert.rejects(purgeBackup(backup, bad), /not a copy id/); }
await assert.rejects(backupCopy(main, backup, { id, version: '2/../..' }), /not a version/);

// A deleted Preserve's backup goes, and only its own.
backup.have.set('copies/zzzzzzzz/v2/manifest.json', 'other');
assert.equal(await purgeBackup(backup, id), 6);
assert.deepEqual([...backup.have.keys()], ['copies/zzzzzzzz/v2/manifest.json']);
assert.equal(await purgeBackup(backup, id), 0, 'running it again is harmless');
console.log('backup: all checks pass');
