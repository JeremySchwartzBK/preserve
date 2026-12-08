// Shared files across the pages of one copy (inner-pages plan, step 1).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Every page's a/ files are stored once per copy, by name (copy-store.mjs uploadPages), so one name must mean the same
// bytes on every page. Export names files by their content, but later steps rewrite some in place (scrub, a refinement's
// fix), and the same file can come out differently on two pages. A page whose file differs from the one an earlier
// page has under that name gets its own name for it, with every mention on that page updated (the whole name only,
// so a.css can't touch data.css).
const TEXT = /\.(html|css|js|mjs|json|svg|txt)$/;
export function shareFiles(list) {
  const hashOf = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
  const seen = new Map();
  let renamed = 0;
  for (const p of list) {
    const dir = path.join(p.stage, 'a');
    if (!fs.existsSync(dir)) continue;
    // Renaming a file rewrites the files that mention it, which can make one of those differ from its namesake on an
    // earlier page in turn: go round until nothing on this page clashes, then add its files to what's been seen.
    for (let round = 0; ; round++) {
      if (round > 20) throw new Error(`shared files on page '${p.path ?? ''}' keep clashing`);
      const moves = [];
      for (const f of fs.readdirSync(dir)) {
        const h = hashOf(path.join(dir, f));
        if (!seen.has(f) || seen.get(f) === h) continue;
        const dot = f.lastIndexOf('.'), to = `${dot > 0 ? f.slice(0, dot) : f}-${h.slice(0, 8)}${dot > 0 ? f.slice(dot) : ''}`;
        fs.renameSync(path.join(dir, f), path.join(dir, to));
        moves.push([f, to]);
      }
      if (!moves.length) break;
      renamed += moves.length;
      const files = [...fs.readdirSync(p.stage).filter((f) => f.endsWith('.html')).map((f) => path.join(p.stage, f)), ...fs.readdirSync(dir).filter((f) => TEXT.test(f)).map((f) => path.join(dir, f))];
      for (const file of files) {
        const s = fs.readFileSync(file, 'utf8');
        let t = s;
        for (const [from, to] of moves) t = t.replace(new RegExp(`(?<![\\w.-])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.-])`, 'g'), to);
        if (t !== s) fs.writeFileSync(file, t);
      }
    }
    for (const f of fs.readdirSync(dir)) if (!seen.has(f)) seen.set(f, hashOf(path.join(dir, f)));
  }
  return { renamed };
}
