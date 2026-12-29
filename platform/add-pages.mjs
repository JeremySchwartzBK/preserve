// Pages added during review (schema-add-pages.sql): putting the next version together from the pages already in the
// Preserve and the pages just made. Used by runner.mjs (runPagesJob); test-add-pages.mjs checks it on a small example.
//
// The pages already in the Preserve come from storage as the last version has them (their two layouts; their shared
// files are stored once per copy and stay where they are). Only their links change: a link to a page that is now part
// of the Preserve opens it there (link-pages.mjs). A link wired before stays as it is.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { shareFiles } from '../harness/share-files.mjs';

const LAYOUTS = ['desktop', 'mobile'];

// prev: the last version ({ version, pages: [{page_id, path, ...}] }); rows: the copy's copy_page rows (for each
// page's live address); made: [{ page_id, path, source_url, dir }], each dir a finished page (desktop.html,
// mobile.html, a/). base: an empty work folder. Returns every page, old then new, as [{ page_id, path, source_url, dir }],
// ready for uploadPages; old pages also carry entry, their row in prev.pages.
export async function assemblePages({ store, copyId, prev, rows, made, base, harness, env = process.env, fallbackUrl, log = () => {} }) {
  const have = [];
  for (const p of prev.pages || []) {
    const dir = path.join(base, 'have', p.page_id);
    fs.mkdirSync(path.join(dir, 'a'), { recursive: true });
    for (const l of LAYOUTS) fs.writeFileSync(path.join(dir, `${l}.html`), await store.get(`copies/${copyId}/v${prev.version}/p/${p.page_id}/${l}.html`));
    have.push({ page_id: p.page_id, path: p.path, source_url: rows.find((r) => r.page_id === p.page_id)?.source_url || fallbackUrl, dir, entry: p });
  }
  // Shared files are stored once per copy by name (copy-store.mjs uploadPages), so a new page's file whose name is
  // taken by different bytes gets a name of its own (share-files.mjs): against what is stored, and between new pages.
  const storedDir = path.join(base, 'stored');
  fs.mkdirSync(path.join(storedDir, 'a'), { recursive: true });
  const stored = new Set(await store.list(`copies/${copyId}/a/`));
  const names = new Set(made.flatMap((m) => (fs.existsSync(path.join(m.dir, 'a')) ? fs.readdirSync(path.join(m.dir, 'a')) : [])));
  for (const f of names) if (stored.has(`copies/${copyId}/a/${f}`)) fs.writeFileSync(path.join(storedDir, 'a', f), await store.get(`copies/${copyId}/a/${f}`));
  const shared = shareFiles([{ path: '', stage: storedDir }, ...made.map((m) => ({ path: m.path, stage: m.dir }))]);
  const all = [...have, ...made.map(({ page_id, path: p, source_url, dir }) => ({ page_id, path: p, source_url, dir }))];
  // Links between all the pages. Not fatal: without it the pages are all there, the old ones just don't link to the new.
  let linked = null;
  if (all.length > 1) {
    const file = path.join(base, 'pages.json');
    fs.writeFileSync(file, JSON.stringify(all.map((p) => ({ path: p.path, source_url: p.source_url, dir: p.dir }))));
    try {
      const { stdout } = await promisify(execFile)('node', ['link-pages.mjs', file], { cwd: harness, timeout: 5 * 60e3, env });
      linked = JSON.parse(stdout.trim().split('\n').at(-1));
    } catch (e) { log('pages not linked', String(e.message).slice(0, 300)); }
  }
  return { all, renamed: shared.renamed, linked };
}
