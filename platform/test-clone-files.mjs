// A claimed gift gets the giver's files for the accepted version, under its own id. Run: node test-clone-files.mjs
import assert from 'node:assert/strict';
import { cloneCopyFiles } from './worker/copy-store.mjs';

const files = new Map([
  ['copies/k7f2qx9m/a/abc.webp', 'img'], ['copies/k7f2qx9m/v1/p/ab12/desktop.html', 'old'], ['copies/k7f2qx9m/v2/p/ab12/desktop.html', 'new'],
  ['copies/k7f2qx9m/v2/p/ab12/mobile.html', 'new-m'], ['copies/k7f2qx9m/v12/x.html', 'v12'], ['copies/k7f2qx9n/a/zzz.webp', 'other'], ['lookup/tour/k7f2qx9m.json', '{}'],
]);
const store = {
  list: async (prefix) => [...files.keys()].filter((k) => k.startsWith(prefix)),
  copy: async (a, b) => { if (!files.has(a)) throw new Error(`GET ${a}: 404`); files.set(b, files.get(a)); },
};
assert.equal(await cloneCopyFiles(store, { from: 'k7f2qx9m', to: 'pqrs2345', version: 2 }), 3);
assert.deepEqual([...files.keys()].filter((k) => k.startsWith('copies/pqrs2345/')).sort(),
  ['copies/pqrs2345/a/abc.webp', 'copies/pqrs2345/v2/p/ab12/desktop.html', 'copies/pqrs2345/v2/p/ab12/mobile.html'], 'the accepted version and shared files only');
assert.equal(files.get('copies/pqrs2345/v2/p/ab12/desktop.html'), 'new');
assert.equal(await cloneCopyFiles(store, { from: 'k7f2qx9m', to: 'pqrs2345', version: 2 }), 3, 'running it again is harmless');
await assert.rejects(cloneCopyFiles(store, { from: 'k7f2qx9m', to: 'pqrs2346', version: 3 }), /no files/);
for (const bad of ['', '../x', 'K7F2QX9M']) await assert.rejects(cloneCopyFiles(store, { from: bad, to: 'pqrs2345', version: 1 }), /not a copy id/);
console.log('clone files: all checks pass');
