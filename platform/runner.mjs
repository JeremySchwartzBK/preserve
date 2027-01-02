// Copy runner: takes queued copy jobs from the database, runs the copy job (harness/make-copy.mjs), uploads the result
// to R2 as a new version, and records it for review. It keeps the original capture of each page (capture-store.mjs)
// while the copy is being built or refined, and deletes it when the retention rules say so (sweepCaptures). It also keeps the edge lookup (KV) in step with the database, so
// approving, renaming, archiving or deleting in the app reaches visitors within a few seconds.
//
// Any number of runners can run at once, on one machine or several (schema-runner.sql): each job is claimed with a
// lease the runner renews while it works, so a runner that dies or is redeployed hands its job to another one. On
// SIGTERM a runner stops its jobs and gives them straight back to the queue.
//
// Usage: node runner.mjs [--once]
// Env: SUPABASE_PROJECT (ref), HARNESS (default ../harness in this checkout), RUN_DIR (default /root/runs),
//      RUNNER_SLOTS (jobs at a time, default 1), RUNNER_IDLE_EXIT (seconds with nothing to do before exiting; unset =
//      run forever). v1 hosting sleeps when idle to keep costs down (Jeremy, 2026-10-18): a new copy request starts a
//      runner, which exits once the queue has been empty this long; a once-a-minute check is the safety net.
// Database access goes through the Supabase management API with the access token (injected by the proxy here); a
// production runner would use a direct database connection instead.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cloudflareStore, uploadPages, setCopy, setNames, deleteCopyFiles } from './worker/copy-store.mjs';
import { storeCapture, deleteCapture, capturePrefix } from './capture-store.mjs';
import { backupStore, backupCopy, purgeBackup } from './backup.mjs';
import { refuseAddress, jobEnv } from './address-guard.mjs';
import { mintReviewToken } from './review-token.mjs';
import { spotMessage, pageMessage, groupMessage, MOVES, HIDDEN } from '../app/review-messages.js';
import { adobe, ensureKit, syncFamilies, checkConnection, settle, SETTLE_MIN, LIVE_SRC, adobeLive } from './adobe.mjs';
import { resolveBrandFonts, resolveBrandIcon } from './brand-fonts.mjs';
import { createHash } from 'node:crypto';
import { MOVE_FAMILY, codeOf } from '../harness/fix-menu.mjs';
import { knownFrom } from '../harness/fix-known.mjs';
import { oneItemPerIssue, carryAnswers, sameKind } from './finding-items.mjs';
import { assemblePages } from './add-pages.mjs';

// Our findings and the person's pins come back each round; a fix tried on one in an earlier round is never tried on it
// again (fix-menu.mjs). A finding is the same issue as an earlier one on the same part when its kind is the same, or of
// the same movement family (a drag found by two different tests).
const triedFor = (rows, code, blockId) => [...new Set(rows.filter((r) => r.block_id === blockId && sameKind(r.code, code)).flatMap((r) => r.tried || []))];

if (!process.env.NODE_USE_ENV_PROXY) {
  const r = spawn(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => r.kill(sig));
  r.on('close', (c) => process.exit(c));
} else {
  await main();
}

async function main() {
  const REF = process.env.SUPABASE_PROJECT || 'uzgprpbhhrctklzumikn';
  const HARNESS = process.env.HARNESS || new URL('../harness', import.meta.url).pathname;
  const RUN = process.env.RUN_DIR || '/root/runs';
  // Where review pages are served; AI for refinements (harness/ai-pins.mjs) looks at the version under review there.
  const VIEW_BASE = process.env.PRESERVE_VIEW_URL || 'https://view.preserve.studio';
  const once = process.argv.includes('--once');
  const store = cloudflareStore({ account: '1dcf2dbf05caa4963ed872ff035bc9db', bucket: 'preserve-copies', kvNamespace: 'c67307a470e44d529efa87933c42942f' });
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  // The code that makes each version is recorded with it, so a copy can be traced to the commit that built it.
  const git = (...a) => { try { return execFileSync('git', ['-C', HARNESS, ...a], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
  const PIPELINE = process.env.PIPELINE_VERSION || (git('rev-parse', '--short=12', 'HEAD') || 'unknown') + (git('status', '--porcelain', '--untracked-files=no') ? '+dirty' : '');

  const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  // With DATABASE_URL (a dedicated database role; how the hosted runner connects) queries go straight to Postgres.
  // Without it they go through the Supabase management API with the access token the proxy injects (this workspace).
  const db = { ok: null, error: null, errorAt: null };  // the last database success and failure, shown on /health
  // Timeouts so a connection that never answers (a network block, a pooler problem) shows up as an error the slots retry
  // and /health reports, instead of every slot waiting on it silently forever.
  const pool = process.env.DATABASE_URL ? new (await import('pg')).default.Pool({ connectionString: process.env.DATABASE_URL, max: 4, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 20e3, query_timeout: 10 * 60e3, keepAlive: true }) : null;  // Supabase's certificate isn't from a public CA; still encrypted
  pool?.on('error', (e) => { db.error = e.message; db.errorAt = new Date().toISOString(); log('database connection error', e.message); });
  async function sql(query) {
    if (pool) {
      try {
        const r = await pool.query(query);
        db.ok = new Date().toISOString();
        return (Array.isArray(r) ? r.at(-1) : r).rows || [];
      } catch (e) { db.error = e.message; db.errorAt = new Date().toISOString(); throw e; }
    }
    for (let i = 0; ; i++) {
      const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer injected-by-proxy' }, body: JSON.stringify({ query }) });
      if (r.ok) return r.json();
      const t = await r.text();
      if (i < 3 && (r.status === 429 || r.status >= 500)) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw new Error(`database ${r.status}: ${t.slice(0, 300)}`);
    }
  }

  // What the review screen says for each suspected issue: app/review-messages.js, shared with the app.
  // What a finding is on, from the block's Squarespace class in the built page (the block id is the same in both
  // layouts). One place for every kind of finding, whichever part of the check placed it.
  const NOUNS = [[/\b(?:(?:sqs|ps)-block-image|image-block)\b/, 'Image'], [/\b(?:(?:sqs|ps)-block-(?:html|markdown|code)|html-block|markdown-block)\b/, 'Text'],
    [/\b(?:(?:sqs|ps)-block-button|button-block)\b/, 'Button'], [/\b(?:(?:sqs|ps)-block-(?:gallery|slideshow)|gallery-block|sqs-gallery)\b/, 'Gallery'],
    [/\b(?:(?:sqs|ps)-block-video|video-block)\b/, 'Video'], [/\b(?:(?:sqs|ps)-block-(?:form|newsletter)|form-block|newsletter-block)\b/, 'Form']];
  const nounOf = (html, blockId) => {
    if (!blockId || blockId === 'el:body') return 'Content';
    if (blockId === 'el:header') return 'Header';
    if (blockId === 'el:footer') return 'Footer';
    if (blockId.startsWith('section:')) return 'Section';
    const id = blockId.replace(/^el:/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`<[a-z]+[^>]*\\b(?:id|data-block-id)="${id}"[^>]*>`, 'i').exec(html || '');
    if (!m) return 'Content';
    // The block's own classes (the build renames sqs-block to ps-block), else those of the next two tags inside it (a
    // Fluid Engine cell wraps the Squarespace block). Never further, so a neighbouring block can't lend its kind.
    const inner = (html.slice(m.index + m[0].length, m.index + m[0].length + 2000).match(/<[a-z][^>]*>/gi) || []).slice(0, 2).join('');
    for (const tags of [m[0], inner]) for (const [re, n] of NOUNS) if (re.test(tags)) return n;
    return /<section\b/i.test(m[0]) ? 'Section' : 'Content';
  };
  const FAILED = {
    // No platform named (Jeremy, 2026-11-24); not-squarespace is the older code for the same thing.
    'not-supported': 'We can’t preserve this site yet. We’ll let you know when we’ve expanded coverage to this site.',
    'not-squarespace': 'We can’t preserve this site yet. We’ll let you know when we’ve expanded coverage to this site.',
    'page-unreachable': 'We couldn’t open this page. Check the address and that the site is public.',
    'password-protected': 'This page is password protected, so we couldn’t copy it.',
  };
  const GENERIC = 'This site contains elements our system can’t process yet. We’ve logged the gap and will be in touch when we can handle this site.';
  const STEP = { 'check-url': 'check-url', 'capture-and-build': 'capture-and-build', export: 'export', 'own-stylesheet': 'export', 'subset-fonts': 'fonts', scrub: 'scrub', steady: 'scrub', 'quality-check': 'quality-check', 'vet-findings': 'quality-check', 'auto-fix': 'quality-check', 'link-pages': 'quality-check', 'shared-files': 'quality-check' };

  // The review's Fonts step (schema-fonts.sql): one row per font family that needs the person's look, from the quality
  // check's font record (google-fonts.py, gate.mjs). Open fonts never do, nor fonts no layout shows.
  const fontKey = (fam) => String(fam).toLowerCase().replace(/[^a-z0-9]/g, '');
  // The font's own name when it has one (an uploaded "malamocco-unlicensed-trial-bl0cl3" says "Malamocco"), without
  // trial wording or the random ending Squarespace adds to uploads.
  const fontName = (r) => {
    const raw = r.font_name || (/[A-Z ]/.test(r.family) ? String(r.family) : String(r.family).replace(/-[a-z0-9]{6}$/, '').split(/[-_]+/).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join(' '));
    return raw.replace(/\b(unlicen[sc]ed|trial|test|demo|personal use( only)?|for personal use)\b/gi, '').replace(/\s+/g, ' ').trim() || raw;
  };
  function fontRows(fonts) {
    const rows = new Map();
    for (const r of fonts || []) {
      if (r.holder === 'anyone' || r.action === 'open-equivalent' || !r.shown?.length) continue;
      const id = fontKey(fontName(r));
      const row = rows.get(id) || { id, name: fontName(r), holder: r.holder === 'platform' ? 'platform' : 'user', source: r.source, look: null, sample: null, text: null, block: null, fox: null, shown: [], faces: [], trial: false };
      row.look ||= (r.holder === 'platform' ? r.served_as : r.alt?.family) || null;
      if (r.sample && !row.sample) Object.assign(row, { sample: 'a/' + r.sample.file, text: r.sample.text, block: r.sample.block,
        fox: r.sample.fox ? { file: 'a/' + r.sample.fox, weight: String(r.sample.weight || r.weight), style: r.sample.style || r.style || 'normal', caps: !!r.sample.caps } : null });
      row.shown = [...new Set([...row.shown, ...r.shown])];
      // look: the weight the lookalike is drawn in for this face, chosen by how heavy it looks (google-fonts.py by_look),
      // and whether it draws capitals only, so the review shows the lookalike as the Preserve would.
      const lw = r.holder === 'platform' ? r.served_weight : r.alt?.weight;
      // live: where the live site loads an Adobe face (google-fonts.py live_src); the review shows it until the person
      // connects Adobe or says they have no Adobe account (adobe.mjs adobeLive).
      const live = r.holder === 'platform' && LIVE_SRC.test(r.live_src || '') ? r.live_src : null;
      row.faces.push({ family: r.family, weight: String(r.weight), style: r.style || 'normal', alt: r.alt?.file || null, ...(live ? { live } : {}),
        ...(lw ? { look: { weight: String(lw), caps: !!(r.holder === 'platform' ? r.caps_only : r.alt?.caps_only) } } : {}) });
      if (r.trial_hint) row.trial = true;
      rows.set(id, row);
    }
    return [...rows.values()];
  }
  // A tour stop moved on one layout keeps its own spot there (app meta.layouts); tour.js reads it as `at`.
  // What a stop is about (Jeremy, 2026-12-15): the parts of the page the owner selected, as selectors the tour script
  // looks up (app meta.area, and meta.layouts[layout].area once chosen again on one layout). Strings only, capped.
  function areaOf(area) {
    const list = Array.isArray(area) ? area.filter((s) => typeof s === 'string' && s.length < 400).slice(0, 24) : [];
    return list.length ? { area: list } : {};
  }
  function layoutSpots(layouts, sel) {
    const at = Object.fromEntries(Object.entries(layouts || {}).filter(([l, a]) => ['mobile', 'desktop'].includes(l) && a?.blockId)
      .map(([l, a]) => [l, { sel: sel(a.blockId), x: a.x, y: a.y, ...areaOf(a.area) }]));
    return Object.keys(at).length ? { at } : {};
  }
  // What the viewer draws in place of the fonts on the page (worker: fonts:<id>), from the person's choices: the
  // lookalike for a font they have no rights to, their checked upload for one they licensed (or one an earlier upload
  // in their studio covers). A same-named @font-face added after the page's own wins, so nothing is rebuilt.
  function fontSwaps(rows, choices, studioFonts) {
    const out = [];
    for (const row of rows || []) {
      const ch = (choices || []).find((x) => x.font_id === row.id);
      const ok = (sf) => sf && sf.state === 'ok' && sf.asset;
      const upload = ch?.decision === 'upload' ? (studioFonts || []).find((x) => x.id === ch.studio_font_id)
        : !ch ? (studioFonts || []).filter((x) => x.font_key === row.id && ok(x)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] : null;
      if (ok(upload)) for (const f of row.faces) out.push({ family: f.family, weight: f.weight, style: f.style, src: upload.asset, studioFont: upload.id });
      else if (ch?.decision === 'lookalike' && row.holder === 'user') for (const f of row.faces) if (f.alt) out.push({ family: f.family, weight: f.weight, style: f.style, src: f.alt });
    }
    return out;
  }

  async function notify(copyId, kind, body) {
    await sql(`insert into notification (person_id, kind, copy_id, body) select sm.person_id, ${lit(kind)}, c.id, ${lit(body)} from copy c join studio_member sm on sm.studio_id = c.studio_id where c.id = ${lit(copyId)}`);
  }

  // Unique per runner even when several containers share a hostname and process number: a lease belongs to one runner.
  const WORKER = `${os.hostname()}:${process.pid}:${Math.random().toString(36).slice(2, 6)}`;
  const SLOTS = Math.max(1, +process.env.RUNNER_SLOTS || 1);
  // Pages made side by side in a pages job (runPagesJob); 1 = one after another.
  const PAGES_TOGETHER = Math.max(1, +process.env.RUNNER_PAGES_TOGETHER || 2);
  const LEASE = 120;  // seconds; renewed every 30
  const running = new Map();  // job id -> { child }
  let stopping = false;
  const IDLE_EXIT = +process.env.RUNNER_IDLE_EXIT || 0;
  let lastBusy = Date.now();

  // A pages job (attempt 0, schema-add-pages.sql) is named by its id: a Preserve can have several.
  const logName = (j) => (j.attempt === 0 ? `pages-${String(j.id).slice(0, 8)}` : `a${j.attempt}`);
  const jobLogFile = (work, j) => path.join(work, `${j.copy_id}.${logName(j)}.log`);
  // logs/<copy>/a<attempt>-t<try>.log: what the job printed (the last 2 MB if it ran long), then its steps and result.
  async function saveJobLog(j, work, job, code) {
    const MAX = 2 * 1024 * 1024;
    let text = '';
    try {
      const f = jobLogFile(work, j), size = fs.statSync(f).size, fd = fs.openSync(f, 'r');
      const buf = Buffer.alloc(Math.min(size, MAX));
      fs.readSync(fd, buf, 0, buf.length, size - buf.length); fs.closeSync(fd);
      text = (size > MAX ? `[first ${size - MAX} bytes left out]\n` : '') + buf.toString('utf8');
    } catch {}
    const tail = { copy: j.copy_id, job: j.id, attempt: j.attempt, try: j.tries, url: j.url, worker: WORKER, pipeline: PIPELINE, exit: code, state: job.state, minutes: job.minutes ?? null, steps: job.steps || [], result: job.verdict?.result ?? null, reasons: (job.verdict?.reasons || []).map((r) => ({ code: r.code, detail: r.detail })) };
    const key = `logs/${j.copy_id}/${logName(j)}-t${j.tries}.log`;
    await store.put(key, `${text}\n--- job ---\n${JSON.stringify(tail, null, 1)}\n`, 'text/plain; charset=utf-8');
    return key;
  }

  // What the check found, as pins on the pages it found them on (done: [{path, dir}]); shown: the reasons the person
  // sees, each saying its page (r.page, '' or none for the entry page). Used for a new copy, a refinement and added pages.
  function findingPinsOf(shown, done) {
    const htmlOf = Object.fromEntries(done.map((pg) => [pg.path, Object.fromEntries(['desktop', 'mobile'].map((l) => { try { return [l, fs.readFileSync(path.join(pg.dir, `${l}.html`), 'utf8')]; } catch { return [l, '']; } }))]));
    const pageOf = (r) => (r.page && htmlOf[r.page] ? r.page : '');
    let findingPins = shown.flatMap((r) => (r.spots || []).map((p) => { const pageHtml = htmlOf[pageOf(r)]; const noun = nounOf(pageHtml[p.layout] || pageHtml.desktop, p.blockId); return { ...p, page: pageOf(r), code: r.code, noun, text: p.vet?.say || spotMessage(r.code, noun), ...(p.vet?.say ? { say: p.vet.say } : {}) }; }));
    // Everything about how one slideshow moves is one issue with one marker, placed on the part of it that shows
    // (Jeremy, 2026-11-23). Other kinds of finding on it (sizes, images) stay their own.
    { const groups = new Map(), rest = [];
      for (const p of findingPins) { const k = p.comp?.key && MOVES[p.code] ? p.page + '|' + p.layout + '|' + p.comp.key : null; if (!k) { rest.push(p); continue; } if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
      for (const list of groups.values()) {
        const codes = [...new Set(list.map((p) => p.code))], at = list.find((p) => p.comp.at)?.comp.at || list[0];
        rest.push({ ...list[0], blockId: at.blockId, x: at.x, y: at.y, pageY: at.pageY ?? list[0].pageY, code: codes[0], codes, noun: 'slideshow', text: groupMessage(codes) });
      }
      findingPins = rest.sort((a, b) => (a.layout || '').localeCompare(b.layout || '') || (a.pageY ?? 0) - (b.pageY ?? 0)); }
    // One issue is one item on both layouts (finding-items.mjs).
    // (on each page separately: the same block id on two pages is two parts).
    findingPins = done.flatMap((pg) => oneItemPerIssue(findingPins.filter((p) => p.page === pg.path)));
    // What the check couldn't place on the page is answered like any other suspected issue (Jeremy, 2026-11-21: all
    // issues under Suspected issues): a pin with no block and no layout, which the app lists in both views, unlettered.
    for (const r of shown) if (!r.spots?.length) findingPins.push({ page: pageOf(r), blockId: null, layout: null, code: r.code, text: pageMessage(r.code) });
    return findingPins;
  }

  // A finished page's title, from its desktop.html.
  const titleOf = (d) => (/<title[^>]*>([^<]*)<\/title>/i.exec(fs.readFileSync(path.join(d, 'desktop.html'), 'utf8'))?.[1] || '').trim().replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/\s*·\s*(Preview copy|Preserved version)$/i, '').split(/\s+[|–—-]\s+/)[0].replace(/\s*®\s*$/, '').slice(0, 120) || null;

  async function runJob(j) {
    log('job', j.copy_id, 'attempt', j.attempt, j.url);
    const ctl = running.get(j.id);
    const work = path.join(RUN, 'work'), out = path.join(RUN, 'ready');
    fs.mkdirSync(work, { recursive: true });
    const notesFile = path.join(work, `${j.copy_id}.user-notes.json`);
    const knownFile = path.join(work, `${j.copy_id}.known-fixes.json`);
    fs.rmSync(notesFile, { force: true });
    fs.rmSync(knownFile, { force: true });
    const keptFile = path.join(work, `${j.copy_id}.kept-fixes.json`);
    fs.rmSync(keptFile, { force: true });
    if (j.user_context?.length) {
      // What was already tried on each pin in earlier rounds, so this round tries something else.
      const rows = await sql(`select kind, block_id, coalesce((select g.path from copy_page g where g.copy_id = copy_pin.copy_id and g.page_id = copy_pin.page_id), '') as page, meta->>'code' as code, created_at, coalesce(meta->'tried', '[]'::jsonb) as tried, meta->'fix' as fix, meta->>'outcome' as outcome, coalesce(meta->'fix_tries', case when meta->'fix_round' is not null and meta->'fix' is null then jsonb_build_array(meta->'fix_round') else '[]'::jsonb end) as fix_tries from copy_pin
        where copy_id = ${lit(j.copy_id)} and kind in ('finding', 'issue')`).catch(() => []);
      const pins = j.user_context.map((p) => {
        const code = codeOf(p);
        const tried = code ? triedFor(rows.filter((r) => r.kind === 'finding'), code, p.block_id)
          : [...new Set(rows.filter((r) => r.kind === 'issue' && r.block_id === p.block_id && +new Date(r.created_at) === +new Date(p.at)).flatMap((r) => r.tried || []))];
        // A fix refinement wrote for this pin in an earlier round (fix-pins.mjs) is re-applied to the new capture first.
        const fix = rows.find((r) => r.block_id === p.block_id && +new Date(r.created_at) === +new Date(p.at) && r.fix)?.fix;
        // Attempts that weren't kept, so this round tries something different rather than the same thing again.
        // Our findings come back as new rows each round, so theirs are gathered from every earlier row of the same kind there.
        const fixTries = fix ? [] : code ? rows.filter((r) => r.kind === 'finding' && r.block_id === p.block_id && sameKind(r.code, code)).flatMap((r) => r.fix_tries || [])
          : rows.find((r) => r.block_id === p.block_id && +new Date(r.created_at) === +new Date(p.at))?.fix_tries || [];
        return { ...p, ...(tried.length ? { tried } : {}), ...(fix ? { fix } : {}), ...(fixTries.length ? { fix_tries: fixTries.map((x) => ({ summary: x.summary, why: x.why, code: x.code })) } : {}) };
      });
      fs.writeFileSync(notesFile, JSON.stringify(pins, null, 1));
      // Fixes refinement wrote for issues the person has since marked fixed: refine_copy leaves those pins out of the
      // round, so their fixes went with them and the next round's fresh capture lost what they had confirmed (Marine
      // Federal's dots and popups, fixed in version 2, were gone in version 3; 2026-12-04). They are re-applied as they are.
      const used = new Set(pins.map((p) => p.fix && JSON.stringify(p.fix)).filter(Boolean)), kept = [];
      for (const r of rows) {
        if (r.outcome !== 'fixed' || !r.fix || !(r.fix.edits || r.fix.adds)) continue;
        const key = JSON.stringify(r.fix); if (used.has(key)) continue; used.add(key);
        kept.push({ block_id: r.block_id, page: r.page, fix: r.fix });
      }
      if (kept.length) fs.writeFileSync(keptFile, JSON.stringify(kept, null, 1));
      // Fixes refinement kept on other Preserves, with their causes, for the fix step to look up before it writes a
      // new one (fix-pins.mjs earlier_fixes). Only the cause, the summary and the code we wrote: knownFrom leaves out
      // what a fix replaced on the other site's page. Without it the fix step works as before.
      const earlier = await sql(`select p.id, p.meta->'fix' as fix from copy_pin p
        where p.copy_id <> ${lit(j.copy_id)} and p.meta->'fix'->'cause' is not null and jsonb_typeof(p.meta->'fix'->'cause') = 'object'
        order by p.created_at desc limit 300`).catch(() => []);
      fs.writeFileSync(knownFile, JSON.stringify(knownFrom(earlier)));
    }
    // More pages of the same site the person chose (copy_page rows besides the entry page), captured after it
    // (inner-pages plan, step 1). Copies without any run exactly as before. A page the owner left out in review isn't
    // captured again by a refinement (schema-inner-pages.sql), so it is gone from the next version.
    const pagesFile = path.join(work, `${j.copy_id}.inner-pages.json`);
    fs.rmSync(pagesFile, { force: true });
    // Homepage first (schema-pages-later.sql): on a Preserve's first job its chosen pages wait, review opens on the
    // homepage, and a pages job makes them right after (queued below with the version).
    if (j.attempt === 1) await sql(`update copy_page set waiting = true where copy_id = ${lit(j.copy_id)} and path <> '' and left_out_at is null and not waiting
      and home_first(copy_id) and not exists (select 1 from copy_version v where v.copy_id = copy_page.copy_id)`).catch((e) => log('homepage first: not set', j.copy_id, e.message));
    const inner = await sql(`select page_id, path, source_url from copy_page where copy_id = ${lit(j.copy_id)} and path <> '' and left_out_at is null and not waiting order by sort, created_at`);
    if (inner.length) fs.writeFileSync(pagesFile, JSON.stringify(inner.map((p) => ({ path: p.path, url: p.source_url }))));
    const jobFile = path.join(work, j.copy_id, 'job.json');
    fs.rmSync(jobFile, { force: true });
    let lastStep = null;
    const watch = setInterval(async () => {
      try {
        const st = JSON.parse(fs.readFileSync(jobFile, 'utf8')).step;
        if (st && st !== lastStep) { lastStep = st; await sql(`update copy_job set step = ${lit(STEP[st] || st)} where id = ${lit(j.id)}`); }
      } catch {}
    }, 3000);
    // Keep the lease. If another runner has taken the job over (this one was unreachable too long), stop here.
    const beat = setInterval(async () => {
      try {
        const [r] = await sql(`select renew_copy_job(${lit(j.id)}, ${lit(WORKER)}, ${LEASE}) as ok`);
        if (!r?.ok) { ctl.lost = true; stopChild(ctl); }
      } catch (e) { log('lease renewal failed', j.copy_id, e.message); }
    }, 30e3);
    // An address that points back at this machine or its private network is never opened (address-guard.mjs).
    const refused = await refuseAddress(j.url);
    if (refused) {
      fs.mkdirSync(path.dirname(jobFile), { recursive: true });
      fs.writeFileSync(jobFile, JSON.stringify({ state: 'failed', steps: [], verdict: { result: 'fail', reasons: [{ code: 'page-unreachable', detail: `refused: ${refused}` }] } }));
      log('refused', j.copy_id, refused);
    }
    const code = refused ? 1 : await new Promise((res) => {
      // Own process group, so stopping the job also stops the browsers and servers it started.
      const p = spawn('node', ['make-copy.mjs', j.url, '--id', j.copy_id, '--work', work, '--out', out, ...(fs.existsSync(notesFile) ? ['--notes', notesFile] : []), ...(fs.existsSync(keptFile) ? ['--kept-fixes', keptFile] : []), ...(inner.length ? ['--pages', pagesFile] : [])], { cwd: HARNESS, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...jobEnv(), PRESERVE_VIEW_BASE: `${VIEW_BASE}/c/${j.copy_id}`, ...(fs.existsSync(knownFile) ? { PRESERVE_KNOWN_FIXES: knownFile } : {}), ...(process.env.REVIEW_SECRET ? { PRESERVE_REVIEW_TOKEN: mintReviewToken(process.env.REVIEW_SECRET, j.copy_id, 6 * 3600) } : {}) } });  // the job gets none of the runner's keys
      ctl.child = p;
      const jl = fs.createWriteStream(jobLogFile(work, j), { flags: 'a' });
      p.stdout.on('data', (d) => { process.stdout.write(d); jl.write(d); }); p.stderr.on('data', (d) => { process.stderr.write(d); jl.write(d); });
      p.on('exit', (c) => jl.end(() => res(c)));  // not 'close': a leftover browser holding the output pipe must not stall the runner
    });
    clearInterval(watch); clearInterval(beat);
    let job;
    try { job = JSON.parse(fs.readFileSync(jobFile, 'utf8')); } catch { job = { state: 'failed', verdict: { result: 'fail', reasons: [{ code: 'job-error', detail: `make-copy exited ${code} without a job file` }] } }; }
    // The job's own log is kept in storage (logs/, never served): the container's disk is wiped whenever the runner
    // sleeps, and the log is how a failure gets explained afterwards. Losing it doesn't stop the copy.
    const logKey = await saveJobLog(j, work, job, code).catch((e) => { log('job log not saved', j.copy_id, e.message); return null; });
    if (ctl.lost || stopping) throw Object.assign(new Error(ctl.lost ? 'lease lost to another runner' : 'runner stopping'), { quiet: true });
    // How long each step took and where the log is go with the verdict, so slow steps and failures can be looked up later.
    const v = { ...(job.verdict || { result: 'fail', reasons: [] }), steps: job.steps || [], minutes: job.minutes ?? null, log: logKey };

    if (job.state === 'failed') {
      const r0 = (v.reasons || [])[0] || {};
      const msg = FAILED[r0.code] || GENERIC;
      const why = ((v.reasons || []).map((r) => `${r.code}: ${r.detail || ''}`).join('; ') + ' | steps: ' + JSON.stringify(job.steps || [])).slice(0, 1000);
      // A failure on our side (a crash or a time limit, not the address) gets one more try before the person hears about
      // it: every such failure up to 2026-11-24 copied fine on another run (thread "Replace progress screen with dashboard
      // progress"). The claim counts tries; the second failure is reported.
      // A site on a platform we don't cover yet goes on the list, to hear when we do (schema-unsupported.sql).
      if (['not-supported', 'not-squarespace'].includes(r0.code)) {
        const host = new URL(j.url).hostname.replace(/^www\./, '');
        const seen = ((r0.detail || '').match(/\(seen: ([^)]*)\)/)?.[1] || '').split(', ').filter(Boolean);
        await sql(`insert into unsupported_site (person_id, studio_id, url, host, seen, source, copy_id)
          select c.created_by, c.studio_id, ${lit(j.url)}, ${lit(host)}, ${lit('{' + seen.join(',') + '}')}::text[], 'copy', c.id from copy c where c.id = ${lit(j.copy_id)} and c.created_by is not null
          on conflict (person_id, host) do nothing`).catch((e) => log('unsupported list not updated', j.copy_id, e.message));
      }
      if (!FAILED[r0.code] && j.tries < 2) {
        await sql(`update copy_job set state = 'queued', step = null, worker_id = null, lease_until = null, internal_error = ${lit('tried again after: ' + why)} where id = ${lit(j.id)} and worker_id = ${lit(WORKER)}`);
        log('trying again', j.copy_id, r0.code);
        return;
      }
      await sql(`update copy_job set state = 'failed', step = null, finished_at = now(), verdict = ${lit(JSON.stringify(v))}::jsonb, error = ${lit(msg)}, internal_error = ${lit(why)} where id = ${lit(j.id)};
        update copy set status = case when live_version is null and not exists (select 1 from copy_version where copy_id = ${lit(j.copy_id)}) then 'failed' else 'review' end, updated_at = now() where id = ${lit(j.copy_id)};`);
      await notify(j.copy_id, 'copy-failed', `We couldn’t copy ${new URL(j.url).hostname.replace(/^www\./, '')}.`);
      log('failed', j.copy_id, r0.code);
      return;
    }

    const dir = path.join(out, j.copy_id);
    // The version number was reserved when the job was queued (schema-pages-captures.sql).
    const next = j.version ?? (await sql(`select coalesce(max(version), 0) + 1 as next from copy_version where copy_id = ${lit(j.copy_id)}`))[0].next;
    // Page layout (storage format 2): shared files are uploaded once per copy, so a refinement only adds what changed.
    // Each page the job finished, with its page id: the entry page, then any inner pages it didn't leave out.
    const idOf = Object.fromEntries([['', j.page_id], ...inner.map((p) => [p.path, p.page_id])]);
    const done = (job.pages?.length ? job.pages : [{ path: '', dir }]).filter((p) => idOf[p.path] && p.dir && fs.existsSync(path.join(p.dir, 'desktop.html'))).map((p) => ({ page_id: idOf[p.path], path: p.path, dir: p.dir }));
    if (!done.some((p) => p.path === '')) done.unshift({ page_id: j.page_id, path: '', dir });
    const up = await uploadPages(store, { id: j.copy_id, version: next, pages: done });
    const title = titleOf(dir);
    // What the person can't see or judge in review (other window sizes, our own leftovers) stays in the verdict for our
    // triage and is left out here (Jeremy, 2026-11-20).
    const shown = (v.reasons || []).filter((r) => !HIDDEN.has(r.code) && !r.quiet);
    // A copy held only for what the person can't see has nothing to show them, so it counts as ready (Bowen Island
    // Kayaking, Dec 8: held with no findings). The verdict keeps the quiet reasons for our triage.
    const state = job.state === 'needs-review' && !shown.length ? 'ready' : job.state;
    const findings = shown.map((r) => ({ code: r.code, text: r.spots?.length ? spotMessage(r.code) : pageMessage(r.code), pinned: !!r.spots?.length }))
      .filter((f, i, a) => a.findIndex((x) => x.text === f.text) === i);
    // Findings become pins the person can mark (schema-findings.sql), placed on the page where the check could tell.
    // They replace the previous version's findings.
    // Lettered top to bottom within each layout (the app lists one layout at a time).
    // A finding on an inner page says which (r.page, make-copy.mjs mergeVerdicts) and goes on that page.
    let findingPins = findingPinsOf(shown, done);
    // The person's answers to last round's findings carry over to the same finding at the same spot, so a refinement
    // never asks again about something already answered (Jeremy, 2026-10-27). "Not an issue" is remembered from any
    // earlier round, and on phone and desktop alike: the same kind of finding on the same block (block ids are the same
    // in both layouts) stays dismissed (Jeremy, 2026-11-20). The app tucks those into a collapsed list.
    // Newest first. A carried pin whose answer was cleared means the person asked to see it again, so it ends the search.
    const answered = await sql(`select page_id, meta->>'code' as code, block_id, layout, coalesce(meta->>'verdict', '') as verdict, resolved_at is null as current,
        coalesce((meta->>'carried')::boolean, false) as carried from copy_pin
      where copy_id = ${lit(j.copy_id)} and page_id in (${done.map((pg) => lit(pg.page_id)).join(', ')}) and kind = 'finding' order by created_at desc, id desc`);
    // Answers carry to the same issue in later rounds (finding-items.mjs), on the same page.
    for (const pg of done) carryAnswers(findingPins.filter((p) => p.page === pg.path), answered.filter((a) => a.page_id === pg.page_id));
    // No "Your site" / "Preserve" pictures any more: the review relies on the markers and a short description
    // (Jeremy, 2026-11-23). finding-crops.mjs stays in the harness, unused.
    // How each of the person's pins came out this round (pins.mjs): shown on the pin in review. With AI on, also the fix
    // it picked and the kind of problem (ai-pins.mjs), kept on the pin so we can count which kinds come up.
    const aiMeta = (a) => (!a ? {} : a.error ? { ai_error: a.error } : { ai_kind: a.kind, ai_action: a.action, ai_by_design: a.by_design === 'none' ? null : a.by_design, ai_confidence: a.confidence, ai_reason: a.reason, ai_model: a.model, ai_tokens: a.tokens, ...(a.moves ? { ai_moves: true } : {}), ...(a.look_error ? { ai_look_error: a.look_error } : {}) });
    const pinResults = (v.info?.pins || []).filter((r) => r.from === 'person' && r.at);
    // The fixes tried so far on each finding, carried to this round's row for the same issue (with this round's own).
    { const rows = await sql(`select block_id, meta->>'code' as code, coalesce(meta->'tried', '[]'::jsonb) as tried from copy_pin
        where copy_id = ${lit(j.copy_id)} and kind = 'finding'`).catch(() => []);
      const now = (v.info?.pins || []).filter((r) => codeOf(r) && r.ai?.action && r.ai.action !== 'none').map((r) => ({ block_id: r.block_id, code: codeOf(r), tried: [r.ai.action] }));
      for (const p of findingPins) { const t = triedFor([...rows, ...now], p.code, p.blockId); if (t.length) p.tried = t; } }
    const notes = (v.notes || []).map((n) => ({ limitation: n.limitation, text: n.text }));
    const resultOf = Object.fromEntries((job.pages || []).map((p) => [p.path, p.result]));
    const pages = done.map((pg) => pg.path === '' ? { page_id: pg.page_id, path: '', verdict: done.length > 1 ? resultOf[''] || v.result : v.result, findings: done.length > 1 ? findingPins.filter((p) => p.page === '').length : findings.length, files: up.files }
      : { page_id: pg.page_id, path: pg.path, verdict: resultOf[pg.path] || null, findings: findingPins.filter((p) => p.page === pg.path).length });
    const fonts = fontRows(v.info?.fonts || v.pages?.[0]?.info?.fonts);
    // In the pin updates below, the list of tried actions is built under the alias t(action): copy_pin has its own column
    // x, so a bare x would name the pin's column and Postgres refuses the update ("aggregate functions are not allowed in
    // UPDATE"). Comments go here, never inside the SQL text: Postgres reads // as an error.
    // Each pin's fix this round; an attempt that wasn't kept is added to the pin's list of tries (fix_tries), so the next
    // round is told what not to repeat.
    // A marker's place lies between 0 and 1 (the database refuses anything else, which would lose the whole version):
    // whatever a check hands over is pulled into that range.
    const unit = (n) => Math.min(1, Math.max(0, +n || 0));
    const fixRows = (job.pinFixes || []).filter((r) => r.at).map((r) => ({ ...r, tries: r.fix || !r.fixed || r.fixed.reapplied ? [] : [{ summary: r.fixed.summary || r.fixed.error || '', why: r.fixed.why || null, code: r.fixed.tried_code || null, version: next }] }));
    await sql(`insert into copy_version (copy_id, version, job_id, verdict, findings, notes, file_count, bytes, pages, pipeline_version, storage_format, fonts)
        values (${lit(j.copy_id)}, ${next}, ${lit(j.id)}, ${lit(v.result)}, ${lit(JSON.stringify(findings))}::jsonb, ${lit(JSON.stringify(notes))}::jsonb, ${up.files}, ${up.bytes}, ${lit(JSON.stringify(pages))}::jsonb, ${lit(PIPELINE)}, 2, ${lit(JSON.stringify(fonts))}::jsonb);
      update copy_job set state = ${lit(state)}, step = null, finished_at = now(), version = ${next}, verdict = ${lit(JSON.stringify(v))}::jsonb where id = ${lit(j.id)};
      update copy set status = 'review', title = coalesce(title, ${lit(title)}), updated_at = now() where id = ${lit(j.copy_id)};
      insert into copy_job (copy_id, attempt, url, kind) select ${lit(j.copy_id)}, 0, ${lit(j.url)}, 'pages'
        where exists (select 1 from copy_page where copy_id = ${lit(j.copy_id)} and waiting)
          and not exists (select 1 from copy_job where copy_id = ${lit(j.copy_id)} and kind = 'pages' and state in ('queued', 'working'));
      ${done.map((pg) => `update copy_page set title = coalesce(title, ${lit(pg.path === '' ? title : titleOf(pg.dir))}) where copy_id = ${lit(j.copy_id)} and page_id = ${lit(pg.page_id)};`).join('\n')}
      update copy_pin set resolved_at = now() where copy_id = ${lit(j.copy_id)} and kind = 'finding' and resolved_at is null;
      ${findingPins.map((p, i) => `insert into copy_pin (copy_id, page_id, kind, block_id, x, y, layout, body, meta, version, sort)
        values (${lit(j.copy_id)}, ${lit(idOf[p.page || ''])}, 'finding', ${lit(p.blockId)}, ${unit(p.x)}, ${unit(p.y)}, ${lit(p.layout)}, ${lit(p.text)}, ${lit(JSON.stringify({ code: p.code, ...(p.codes?.length > 1 ? { codes: p.codes } : {}), pageY: p.pageY ?? null, noun: p.noun, ...(p.crop ? { crop: p.crop } : {}), ...(p.verdict ? { verdict: p.verdict, carried: true } : {}), ...(p.tried ? { tried: p.tried } : {}), ...(p.spots ? { spots: p.spots } : {}), ...(p.say && !p.codes ? { say: p.say } : {}), ...(p.autoTry ? { fix_tries: [{ ...p.autoTry, version: next, by: 'first-copy' }] } : {}) }))}::jsonb, ${next}, ${i});`).join('\n')}
      ${pinResults.map((r) => `update copy_pin set meta = coalesce(meta, '{}'::jsonb) || ${lit(JSON.stringify({ round_result: r.result, round_diff: r.diff ?? null, round_version: next, ...aiMeta(r.ai) }))}::jsonb
          || jsonb_build_object('tried', (select coalesce(jsonb_agg(distinct t.action), '[]'::jsonb) from jsonb_array_elements_text(coalesce(meta->'tried', '[]'::jsonb) || ${lit(JSON.stringify(r.ai?.action && !['none', 'fonts', 'by-design', 'live-same'].includes(r.ai.action) ? [r.ai.action] : []))}::jsonb) as t(action)))
        where copy_id = ${lit(j.copy_id)} and kind = 'issue' and block_id = ${lit(r.block_id)} and created_at = ${lit(r.at)}::timestamptz;`).join('\n')}
      ${fixRows.map((r) => `update copy_pin set meta = coalesce(meta, '{}'::jsonb) || ${lit(JSON.stringify({ fix: r.fix, fix_round: { ...r.fixed, version: next } }))}::jsonb || jsonb_build_object('fix_tries', coalesce(meta->'fix_tries', '[]'::jsonb) || ${lit(JSON.stringify(r.tries))}::jsonb)
        where copy_id = ${lit(j.copy_id)} and kind in ('issue', 'finding') and block_id is not distinct from ${lit(r.block_id)} and created_at = ${lit(r.at)}::timestamptz;`).join('\n')}`);
    await notify(j.copy_id, 'copy-needs-review', j.attempt >= 2 ? `Refinement ${j.attempt - 1} of ${title || 'your copy'} is ready to review.` : `Your copy of ${title || new URL(j.url).hostname} is ready to review.`);
    log('ready for review', j.copy_id, 'v' + next, v.result, up.files, 'files');
    // Keep the original capture for refinements. Losing it doesn't stop the copy, so a failure here is only logged.
    // Each page's capture is its own work folder: make-copy.mjs names an inner page's <copy>--p<n>, n counting the
    // inner pages it was given, in order.
    for (const pg of done) {
      const n = inner.findIndex((p) => p.path === pg.path) + 1;
      const prefix = capturePrefix({ copyId: j.copy_id, pageId: pg.page_id, attempt: j.attempt });
      try {
        const k = await storeCapture(store, { dir: path.join(work, pg.path === '' ? j.copy_id : `${j.copy_id}--p${n}`), prefix });
        await sql(`insert into copy_capture (copy_id, page_id, job_id, attempt, prefix, parts, bytes, files)
          values (${lit(j.copy_id)}, ${lit(pg.page_id)}, ${lit(j.id)}, ${j.attempt}, ${lit(prefix)}, ${k.parts}, ${k.bytes}, ${k.files})
          on conflict (prefix) do update set parts = excluded.parts, bytes = excluded.bytes, files = excluded.files, job_id = excluded.job_id, created_at = now(), deleted_at = null, deleted_why = null`);
        log('capture stored', prefix, (k.bytes / 1e6).toFixed(1) + ' MB', k.parts, 'parts');
      } catch (e) { log('capture not stored', prefix, e.message); }
    }
  }

  // Retention for stored captures (Jeremy, 2026-10-18): gone once the copy is accepted or deleted, or after six months
  // (was 30 days until 2026-12-19) with no activity if it never is. The capture_due view decides; this only deletes and records it.
  async function sweepCaptures() {
    for (const k of await sql(`select id, prefix, parts, why from capture_due limit 50`)) {
      await deleteCapture(store, k);
      await sql(`update copy_capture set deleted_at = now(), deleted_why = ${lit(k.why)} where id = ${lit(k.id)}`);
      log('capture deleted', k.prefix, k.why);
    }
  }

  // The second copy of accepted Preserves (backup.mjs), once PRESERVE_BACKUP_BUCKET names its bucket: each accepted
  // version is copied there once, a few Preserves a pass, and a deleted Preserve's backup goes 30 days after the delete.
  // One that fails is logged and tried again next pass; it never holds up the others.
  const backups = backupStore();
  async function backupAccepted() {
    if (!backups) return;
    for (const c of await sql(`select id, live_version from copy where live_version is not null and backed_up_version is distinct from live_version order by updated_at limit 5`)) {
      try {
        const r = await backupCopy(store, backups, { id: c.id, version: c.live_version });
        await sql(`update copy set backed_up_version = ${lit(c.live_version)}, backed_up_at = now() where id = ${lit(c.id)} and live_version = ${lit(c.live_version)}`);
        log('backup made', c.id, `v${c.live_version}`, `${r.copied} of ${r.files} files copied`);
      } catch (e) { log('backup failed', c.id, e.message); }
    }
    for (const t of await sql(`select copy_id from copy_tombstone where backup_cleared_at is null and deleted_at < now() - interval '30 days' limit 20`)) {
      try {
        const n = await purgeBackup(backups, t.copy_id);
        await sql(`update copy_tombstone set backup_cleared_at = now() where copy_id = ${lit(t.copy_id)}`);
        if (n) log('backup removed', t.copy_id, `${n} files`);
      } catch (e) { log('backup not removed', t.copy_id, e.message); }
    }
  }

  // Keep KV in step: one record per copy, plus friendly names once a copy has been approved.
  // Adobe Fonts connection (schema-adobe.sql, adobe.mjs): the studio's kit is loaded on top of this Preserve when the
  // connection is working, the version uses an Adobe font the kit has, and the Preserve is in review, was accepted
  // after connecting, or the person said yes to switching earlier ones too. Otherwise its lookalikes show.
  const adobeFamilies = (fonts) => [...new Set((fonts || []).filter((f) => f.holder === 'platform').flatMap((f) => (f.faces || []).map((x) => x.family)).filter(Boolean))];
  // Returns { kit, names: { page font name: its name in the kit's stylesheet } }, or null.
  function adobeKit(r, status, fonts) {
    const a = r.adobe;
    if (!a || a.state !== 'ok' || !a.kit) return null;
    const names = Object.fromEntries(adobeFamilies(fonts).map((f) => [f, a.families?.[f]?.css]).filter(([, c]) => c));
    if (!Object.keys(names).length) return null;
    if (status === 'review' || a.accepted_too || a.accepted_after) return { kit: a.kit, names };
    return null;
  }

  // Each pass: a new or changed key is tried and the studio's kit made or found; fonts the studio's Preserves use are
  // added to it. Once a day per studio: the key and the kit's fonts are checked (a lapse shows as a refused key or
  // fonts that stop loading). A network problem on our side changes nothing; the next pass tries again.
  async function adobeUpkeep() {
    const rows = await sql(`select a.studio_id, a.kit_id, a.state, a.families, a.checked_at,
        a.state = 'checking' or a.checked_at is null or a.checked_at < now() - interval '1 day' as due,
        coalesce(a.published_at > now() - interval '1 minute' * ${SETTLE_MIN}, false) as settling,
        coalesce((select jsonb_agg(v.fonts) from copy c join copy_version v on v.copy_id = c.id where c.studio_id = a.studio_id and c.status <> 'failed' and v.fonts is not null), '[]') as fonts,
        coalesce((select jsonb_agg(f.value->>'family') from studio_brand b, jsonb_each(coalesce(b.applied->'fonts', '{}')) f where b.studio_id = a.studio_id and f.value->>'use' = 'adobe'), '[]') as brand_fonts
      from studio_adobe a where a.secret_id is not null`);
    for (const a of rows) {
      // The studio's brand fonts from Adobe (schema-brand-fonts.sql) go in the kit too, used on a Preserve or not.
      const wanted = [...new Set([...adobeFamilies(a.fonts.flat()), ...a.brand_fonts])];
      const missing = wanted.filter((f) => !(f in (a.families || {})));
      if (!a.due && !missing.length) continue;
      try {
        const [{ k }] = await sql(`select adobe_key(${lit(a.studio_id)}) as k`);
        if (!k) continue;
        const api = adobe(k);
        let kit, families = a.families || {}, check, added = 0;
        try {
          kit = await ensureKit(api, a.kit_id);
          ({ families, added } = await syncFamilies(api, kit, wanted, families));
          // A kit published this pass or a few minutes ago may not be served yet: a 404 then isn't a lapse (settle).
          check = a.due ? settle(await checkConnection(api, kit), { prev: a.state, settling: added > 0 || a.settling }) : { state: a.state, problem: null, judged: false };
        } catch (e) { if (!e.refused) throw e; check = { state: 'key-refused', problem: e.message, judged: true }; }
        await sql(`update studio_adobe set kit_id = coalesce(${lit(kit)}, kit_id), families = ${lit(JSON.stringify(families))}::jsonb, state = ${lit(check.state)}, problem = ${lit(check.problem)}${check.judged ? ', checked_at = now()' : ''}${added ? ', published_at = now()' : ''} where studio_id = ${lit(a.studio_id)} and secret_id is not null`);
        log('adobe', a.studio_id, check.state, kit || '', `${Object.values(families).filter(Boolean).length} families`);
      } catch (e) { log('adobe check failed', a.studio_id, e.message); }
    }
  }

  async function syncServing(ids = null) {
    const rows = ids?.length === 0 ? [] : await sql(`select c.id, c.status, c.live_version, c.served, c.tour_start, s.slug,
        (select max(version) from copy_version v where v.copy_id = c.id) as latest,
        (select jsonb_object_agg(version, jsonb_build_object('fmt', storage_format, 'pages', pages, 'fonts', fonts)) from copy_version v where v.copy_id = c.id) as stored,
        coalesce((select jsonb_agg(jsonb_build_object('font_id', f.font_id, 'decision', f.decision, 'studio_font_id', f.studio_font_id)) from copy_font f where f.copy_id = c.id), '[]') as font_choices,
        coalesce((select jsonb_agg(jsonb_build_object('id', sf.id, 'font_key', sf.font_key, 'state', sf.state, 'asset', sf.asset, 'created_at', sf.created_at)) from studio_font sf where sf.studio_id = c.studio_id), '[]') as studio_fonts,
        (select name from copy_name n where n.copy_id = c.id and n.is_current) as name,
        (select jsonb_build_object('state', a.state, 'kit', a.kit_id, 'families', a.families, 'accepted_too', a.accepted_too,
            'accepted_after', exists (select 1 from copy_version v where v.copy_id = c.id and v.version = c.live_version and v.approved_at >= a.connected_at))
          from studio_adobe a where a.studio_id = c.studio_id and a.secret_id is not null) as adobe,
        (select case when b.applied is null then jsonb_build_object('on', false) else b.applied || jsonb_build_object('on', true) end
          from studio_brand b where b.studio_id = c.studio_id) as brand,  -- what was applied, not the picks being made (schema-brand-apply.sql)
        coalesce((select array_agg(name) from copy_name n where n.copy_id = c.id and not n.is_current), '{}') as old,
        coalesce((select array_agg(page_id) from copy_page g where g.copy_id = c.id and g.left_out_at is not null), '{}') as left_out,
        coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'page', p.page_id, 'block', p.block_id, 'x', p.x, 'y', p.y, 'title', coalesce(p.meta->>'title', ''), 'body', p.body, 'layouts', p.meta->'layouts', 'area', p.meta->'area') order by p.sort, p.created_at)
          from copy_pin p where p.copy_id = c.id and p.kind = 'tour' and p.block_id is not null), '[]') as spots,
        (select jsonb_build_object('title', coalesce(p.meta->>'title', ''), 'body', p.body)
          from copy_pin p where p.copy_id = c.id and p.kind = 'tour' and p.block_id is null and p.meta->>'intro' = 'true' order by p.created_at limit 1) as intro,
        coalesce((select jsonb_agg(jsonb_build_object('role', coalesce(p.meta->>'role', ''), 'name', p.body, 'url', p.meta->>'url', 'type', p.meta->>'type') order by p.sort, p.created_at)
          from copy_pin p where p.copy_id = c.id and p.kind = 'credit' and coalesce(p.meta->>'type', '') <> 'cta'), '[]') as credits,
        (select b.applied from studio_cta b where b.studio_id = c.studio_id) as studio_cta
      from copy c join studio s on s.id = c.studio_id ${ids ? `where c.id in (${ids.map(lit).join(',')})` : ''}`);
    let stills = 0;
    const brandsSent = new Set();  // a studio's brand is one record (schema-brand.sql): written once a pass, however many of its Preserves changed
    const brandFonts = new Map();  // studio -> its brand fonts as served, worked out once a pass
    const brandIcons = new Map();  // studio -> its pill icon as served, fetched once a pass
    for (const r of rows) {
      if (!r.latest) continue;
      const status = r.status === 'ready' ? 'live' : ['paused', 'archived'].includes(r.status) && r.live_version ? 'paused' : 'review';
      // Tour stops are pinned by block; the tour script finds the block by its id or Squarespace block id.
      const sel = (id) => (id.startsWith('el:') ? id.slice(3) : id.startsWith('section:') ? `section[data-section-id="${id.slice(8)}"]` : `[id="${id}"],[data-block-id="${id}"]`);
      const tour = { site: r.id, spots: r.spots.map((p) => ({ id: p.id, page: p.page, sel: sel(p.block), x: p.x, y: p.y, ...areaOf(p.area), ...layoutSpots(p.layouts, sel), title: p.title, body: p.body })), credits: r.credits.map((c) => ({ role: c.role, name: c.name, ...(c.url ? { url: c.url } : {}), ...(c.type === 'tool' ? { type: 'tool' } : {}) })), ...(r.studio_cta?.url ? { cta: { label: r.studio_cta.label, url: r.studio_cta.url } } : {}),  // one CTA per studio (schema-cta-global.sql)
        // The kept intro card (schema-tour-draft.sql), shown above the stops; only with stops to lead into.
        ...(r.intro && r.spots.length ? { intro: r.intro } : {}),
        // Views where the panel starts closed (schema-tour-start.sql); left out when it starts open everywhere.
        ...(r.tour_start && Object.keys(r.tour_start).length ? { start: r.tour_start } : {}) };
      const v = status === 'review' ? r.latest : r.live_version || r.latest;
      // A version in the page layout tells the viewer where its pages are.
      const sv = r.stored?.[v] || {};
      // Once accepted, a page the owner left out in review isn't served, nor its Tour stops (schema-inner-pages.sql);
      // in review it stays, so it can be put back. The home page is never left out.
      const out = new Set(status === 'review' ? [] : r.left_out || []);
      const layout = sv.fmt === 2 ? { fmt: 2, pages: Object.fromEntries((sv.pages || []).filter((p) => !out.has(p.page_id) || p.path === '').map((p) => [p.path, p.page_id])) } : {};
      if (out.size) tour.spots = tour.spots.filter((p) => !out.has(p.page));
      const swaps = fontSwaps(sv.fonts, r.font_choices, r.studio_fonts);
      const live = adobeLive(status, r.adobe, sv.fonts, r.font_choices);
      const kit = adobeKit(r, status, sv.fonts) || (live ? { live } : null);
      // The studio's brand, when it is on (schema-brand.sql). Kept on each Preserve's record only to notice a change.
      const brand = r.brand?.on ? { panel: r.brand.panel, ink: r.brand.ink, accent: r.brand.accent, onAccent: r.brand.onAccent, shape: r.brand.shape } : null;
      // Its fonts (schema-brand-fonts.sql, brand-fonts.mjs): files fetched and kept only when the choice (or the Adobe kit
      // behind it) changed since this Preserve's record was written; fontKey records which choice the files are for. A
      // failed fetch writes no fontKey, so the next pass tries again.
      if (brand && r.brand.fonts && Object.keys(r.brand.fonts).length) {
        const key = createHash('sha1').update(JSON.stringify([r.brand.fonts, r.adobe?.state === 'ok' ? [r.adobe.kit, r.adobe.families] : null])).digest('hex').slice(0, 12);
        if (!brandFonts.has(r.slug)) {
          if (r.served?.brand?.fontKey === key) brandFonts.set(r.slug, { fonts: r.served.brand.fonts, fontKey: key });
          else {
            try { brandFonts.set(r.slug, { fonts: await resolveBrandFonts(r.brand.fonts, r.adobe, { store }), fontKey: key }); }
            catch (e) { log('brand fonts failed', r.slug, String(e.message).slice(0, 160)); brandFonts.set(r.slug, {}); }
          }
        }
        const got = brandFonts.get(r.slug);
        if (got.fonts) brand.fonts = got.fonts;
        if (got.fontKey) brand.fontKey = got.fontKey;
      }
      // Its icon for the Tour pill (schema-brand-icon.sql): fetched again only when the picked address changes. iconSrc
      // records which address the file is for; a failed fetch leaves the pill's dot and tries again next pass.
      if (brand && r.brand.icon) {
        if (!brandIcons.has(r.slug)) {
          if (r.served?.brand?.iconSrc === r.brand.icon && r.served.brand.icon) brandIcons.set(r.slug, { icon: r.served.brand.icon, iconSrc: r.brand.icon });
          else {
            try { brandIcons.set(r.slug, { icon: await resolveBrandIcon(r.brand.icon, { store }), iconSrc: r.brand.icon }); }
            catch (e) { log('brand icon failed', r.slug, String(e.message).slice(0, 160)); brandIcons.set(r.slug, {}); }
          }
        }
        const got = brandIcons.get(r.slug);
        if (got.icon) Object.assign(brand, got);
      }
      const want = { v, status, studio: r.slug, name: r.name, old: r.old, ...layout, tour: tour.spots.length + tour.credits.length ? tour : null, fonts: swaps.length ? swaps : null, still: r.served?.still, ...(kit ? { adobe: kit } : {}), ...(brand ? { brand } : {}) };
      const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((m, kk) => ((m[kk] = v[kk]), m), {}) : v));  // key order differs once stored as jsonb
      // A Preserve needs its desktop still: what the Desktop embed shows on phones, and the dashboard's thumbnail. Made
      // once per version in review (so a refinement gets a new one) and again when it goes live (fonts as chosen), a few
      // per pass, so the hourly sweep also fills in Preserves made before stills existed. Live keeps the bare version
      // number, as stills made before review thumbnails existed recorded it.
      const stillKey = status === 'live' ? v : status === 'review' ? `review-${v}` : null;
      // Not while shutting down: an idle runner that has decided to exit must not hold on for minutes of stills, since
      // jobs queued meanwhile wait for the next start.
      const needStill = stillKey !== null && want.still !== stillKey && stills < 10 && !stopping;
      if (canon(want) === canon(r.served) && !needStill) continue;
      await setCopy(store, { id: r.id, version: want.v, status, studio: r.slug, name: r.name, ...layout });
      if (r.live_version && r.name) await setNames(store, { studio: r.slug, id: r.id, current: r.name, old: r.old });
      if (canon(want.adobe ?? null) !== canon(r.served?.adobe ?? null)) await (want.adobe ? store.kvPut(`adobe:${r.id}`, want.adobe) : store.kvDel(`adobe:${r.id}`).catch(() => {}));
      if (canon(want.brand ?? null) !== canon(r.served?.brand ?? null) && !brandsSent.has(r.slug)) {
        await (want.brand ? store.kvPut(`brand:${r.slug}`, want.brand) : store.kvDel(`brand:${r.slug}`).catch(() => {}));
        brandsSent.add(r.slug);
      }
      if (canon(want.tour) !== canon(r.served?.tour ?? null)) await (want.tour ? store.kvPut(`tour:${r.id}`, want.tour) : store.kvDel(`tour:${r.id}`).catch(() => {}));
      if (canon(want.fonts) !== canon(r.served?.fonts ?? null)) {
        // An uploaded font goes beside the Preserve first (shared files never change, so it is written once).
        const have = new Set(await store.list(`copies/${r.id}/a/`));
        for (const f of new Set((want.fonts || []).filter((x) => x.studioFont && !have.has(`copies/${r.id}/a/${x.src}`)).map((x) => x.studioFont))) {
          const [row] = await sql(`select asset, encode(web, 'base64') as b64 from studio_font where id = ${lit(f)}`);
          if (row?.b64) await store.put(`copies/${r.id}/a/${row.asset}`, Buffer.from(row.b64, 'base64'), 'font/woff2');
        }
        await (want.fonts ? store.kvPut(`fonts:${r.id}`, want.fonts.map(({ studioFont, ...x }) => x)) : store.kvDel(`fonts:${r.id}`).catch(() => {}));
      }
      if (needStill) {
        stills++;
        try {
          const tmp = path.join(os.tmpdir(), `still-${r.id}.webp`);
          if (layout.fmt === 2 && !layout.pages['']) throw new Error('no entry page');
          const review = status === 'review' ? `?review=${process.env.REVIEW_SECRET ? mintReviewToken(process.env.REVIEW_SECRET, r.id, 600) : 1}` : '';
          await promisify(execFile)('node', ['desktop-still.mjs', `${VIEW_BASE}/c/${r.id}/desktop${review}`, tmp], { cwd: HARNESS, timeout: 120e3, env: jobEnv() });
          await store.put(layout.fmt === 2 ? `copies/${r.id}/v${v}/p/${layout.pages['']}/desktop-still.webp` : `copies/${r.id}/v${v}/desktop-still.webp`, fs.readFileSync(tmp), 'image/webp');
          fs.rmSync(tmp, { force: true });
          want.still = stillKey;
        } catch (e) { log('still-failed', r.id, String(e.message).slice(0, 200)); }
        lastBusy = Date.now();  // making stills is work: don't count it as idle time and exit in the middle of a pass
      }
      await sql(`update copy set served = ${lit(JSON.stringify(want))}::jsonb where id = ${lit(r.id)}`);
      log('served', r.id, status, 'v' + want.v, r.name || '');
    }
    const gone = await sql(`select copy_id, studio_slug, names from copy_tombstone where cleared_at is null`);
    for (const t of gone) {
      await store.kvPut(`copy:${t.copy_id}`, { status: 'deleted' });
      for (const n of t.names || []) await store.kvDel(`name:${t.studio_slug}/${n}`).catch(() => {});
      // Deleting is permanent: the link is off (above) and the files go too. If this is cut off, the tombstone stays
      // uncleared and the next pass finishes the job.
      const removed = await deleteCopyFiles(store, t.copy_id);
      await sql(`update copy_tombstone set cleared_at = now() where copy_id = ${lit(t.copy_id)}`);
      log('deleted', t.copy_id, removed, 'files removed');
    }
  }

  // Font files people uploaded at review (schema-fonts.sql): check each is the font it replaces and make its web file.
  // A checked file is served from beside each Preserve that uses it (syncServing); a wrong one is turned down with why.
  async function checkStudioFonts() {
    for (const f of await sql(`select id, name, file_name, encode(data, 'base64') as b64 from studio_font where state = 'checking' order by created_at limit 5`)) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'font-'));
      try {
        const src = path.join(dir, 'upload' + path.extname(f.file_name).toLowerCase()), out = path.join(dir, 'web.woff2');
        fs.writeFileSync(src, Buffer.from(f.b64, 'base64'));
        const r = JSON.parse(execFileSync('python3', [path.join(HARNESS, 'check-font.py'), src, f.name, out], { timeout: 60e3 }).toString());
        if (r.ok) {
          const web = fs.readFileSync(out);
          const asset = 'uf-' + (await import('node:crypto')).createHash('sha1').update(web).digest('hex').slice(0, 12) + '.woff2';
          await sql(`update studio_font set state = 'ok', web = decode(${lit(web.toString('base64'))}, 'base64'), asset = ${lit(asset)}, problem = null where id = ${lit(f.id)}`);
        } else await sql(`update studio_font set state = 'rejected', problem = ${lit(r.problem)} where id = ${lit(f.id)}`);
        log('font checked', f.name, f.file_name, r.ok ? 'ok' : 'rejected');
      } catch (e) {
        log('font check failed', f.file_name, e.message);
        await sql(`update studio_font set state = 'rejected', problem = ${lit('We couldn’t read that file. Upload a .woff2, .woff, .otf or .ttf file.')} where id = ${lit(f.id)}`).catch(() => {});
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    }
  }

  // Pages added during review (schema-add-pages.sql). Only the waiting pages are made, each on its own (a page that
  // can't be made is taken out again and the rest go ahead). Every page already in the Preserve goes into the next
  // version as it is, from storage: only its links change, now that more pages can be linked to. The review carries on
  // meanwhile; Accept waits for this job (offer_open).
  async function runPagesJob(j) {
    log('pages job', j.copy_id, j.url);
    const ctl = running.get(j.id);
    const [prev] = await sql(`select version, pages, fonts, verdict, findings, notes from copy_version where copy_id = ${lit(j.copy_id)} order by version desc limit 1`);
    if (!prev) throw new Error('no version to add pages to');
    const rows = await sql(`select page_id, path, source_url, waiting from copy_page where copy_id = ${lit(j.copy_id)} order by sort, created_at`);
    const inPrev = new Set((prev.pages || []).map((p) => p.page_id));
    const todo = rows.filter((p) => p.waiting && p.path !== '' && !inPrev.has(p.page_id));
    if (!todo.length) {
      await sql(`update copy_page set waiting = false where copy_id = ${lit(j.copy_id)} and waiting;
        update copy_job set state = 'ready', step = null, finished_at = now(), version = null, verdict = ${lit(JSON.stringify({ result: 'pass', added: [], dropped: [] }))}::jsonb where id = ${lit(j.id)};`);
      log('pages job: nothing waiting', j.copy_id);
      return;
    }
    const base = path.join(RUN, 'pages', j.copy_id), work = path.join(base, 'work'), out = path.join(base, 'ready');
    fs.rmSync(base, { recursive: true, force: true });
    fs.mkdirSync(work, { recursive: true });
    const beat = setInterval(async () => {
      try {
        const [r] = await sql(`select renew_copy_job(${lit(j.id)}, ${lit(WORKER)}, ${LEASE}) as ok`);
        if (!r?.ok) { ctl.lost = true; stopChild(ctl); }
      } catch (e) { log('lease renewal failed', j.copy_id, e.message); }
    }, 30e3);
    const made = [], dropped = [], steps = [], t0 = Date.now();
    let code = 0, failure = null;
    // Up to PAGES_TOGETHER pages are made side by side (2026-12-30: one after another, a homepage-first Preserve's five
    // other pages took over two hours). Each page is its own make-copy run; the first failure on our side stops the rest
    // and the whole job is tried again.
    ctl.children = new Set();
    const makePage = async (pg) => {
      const id = `${j.copy_id}-${pg.page_id}`, jobFile = path.join(work, id, 'job.json');
      let lastStep = null;
      const watch = setInterval(async () => {
        try {
          const st = JSON.parse(fs.readFileSync(jobFile, 'utf8')).step;
          if (st && st !== lastStep) { lastStep = st; await sql(`update copy_job set step = ${lit(STEP[st] || st)} where id = ${lit(j.id)}`); }
        } catch {}
      }, 3000);
      const refused = await refuseAddress(pg.source_url);
      const c = refused ? 1 : await new Promise((res) => {
        const p = spawn('node', ['make-copy.mjs', pg.source_url, '--id', id, '--work', work, '--out', out], { cwd: HARNESS, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...jobEnv(), PRESERVE_VIEW_BASE: `${VIEW_BASE}/c/${j.copy_id}/${pg.path}` } });
        ctl.child = p; ctl.children.add(p);
        const jl = fs.createWriteStream(jobLogFile(work, j), { flags: 'a' });
        const tag = (d) => String(d).replace(/^(?=.)/gm, `[${pg.path}] `);
        jl.write(`--- page ${pg.path} ${pg.source_url} ---\n`);
        p.stdout.on('data', (d) => { process.stdout.write(d); jl.write(tag(d)); }); p.stderr.on('data', (d) => { process.stderr.write(d); jl.write(tag(d)); });
        p.on('exit', (x) => { ctl.children.delete(p); jl.end(() => res(x)); });
      });
      clearInterval(watch);
      code = c;
      if (ctl.lost || stopping || failure) return;
      let pj = null; try { pj = JSON.parse(fs.readFileSync(jobFile, 'utf8')); } catch {}
      steps.push(...(pj?.steps || []).map((x) => ({ ...x, page: pg.path })));
      const dir = path.join(out, id);
      if (refused || !pj || pj.state === 'failed' || !fs.existsSync(path.join(dir, 'desktop.html'))) {
        const r0 = pj?.verdict?.reasons?.[0] || { code: refused ? 'page-unreachable' : 'job-error', detail: refused || `make-copy exited ${c}` };
        // A failure on our side gets the whole job one more try, as a new copy does (runJob).
        if (!FAILED[r0.code] && j.tries < 2) { failure = new Error(`page ${pg.path} failed on our side: ${r0.code}: ${String(r0.detail || '').slice(0, 300)}`); stopChild(ctl); return; }
        dropped.push({ page_id: pg.page_id, path: pg.path, why: `${r0.code}: ${String(r0.detail || '').slice(0, 300)}` });
        log('page left out', j.copy_id, pg.path, r0.code);
        return;
      }
      made.push({ page_id: pg.page_id, path: pg.path, source_url: pg.source_url, dir, work: path.join(work, id), job: pj });
    };
    try {
      const queue = [...todo];
      await Promise.all(Array.from({ length: Math.min(PAGES_TOGETHER, todo.length) }, async () => {
        while (queue.length && !failure && !ctl.lost && !stopping) await makePage(queue.shift());
      }));
      if (ctl.lost || stopping) throw Object.assign(new Error(ctl.lost ? 'lease lost to another runner' : 'runner stopping'), { quiet: true });
      if (failure) throw failure;
      const at = (m) => todo.findIndex((pg) => pg.page_id === m.page_id);
      made.sort((a, b) => at(a) - at(b));
    } finally { clearInterval(beat); }

    const verdictOf = { result: made.length ? 'pass' : 'fail', added: made.map((m) => ({ path: m.path, result: m.job.verdict?.result ?? null })), dropped, steps, minutes: +((Date.now() - t0) / 60e3).toFixed(1) };
    const logKey = await saveJobLog(j, work, { state: made.length ? 'ready' : 'failed', steps, minutes: verdictOf.minutes, verdict: verdictOf }, code).catch((e) => { log('job log not saved', j.copy_id, e.message); return null; });
    verdictOf.log = logKey;
    if (!made.length) {
      await sql(`delete from copy_page where copy_id = ${lit(j.copy_id)} and waiting;
        update copy_job set state = 'failed', step = null, finished_at = now(), version = null, pages_left_out = ${lit('{' + dropped.map((d) => d.path).join(',') + '}')}::text[], verdict = ${lit(JSON.stringify(verdictOf))}::jsonb, error = ${lit('We couldn’t add those pages.')}, internal_error = ${lit(JSON.stringify(dropped).slice(0, 1000))} where id = ${lit(j.id)};`);
      log('pages job: none made', j.copy_id);
      return;
    }

    // The pages already in the Preserve, from storage, with the new ones, linked to each other (add-pages.mjs).
    const { all, renamed, linked } = await assemblePages({ store, copyId: j.copy_id, prev, rows, made, base, harness: HARNESS, env: jobEnv(), fallbackUrl: j.url, log: (...a) => log(j.copy_id, ...a) });
    verdictOf.renamed = renamed; verdictOf.linked = linked;
    const have = all.filter((p) => p.entry);
    // A version number taken now, not the one reserved at queueing: a refinement queued after this job may have run
    // first (it goes ahead in the queue), and the version in review is the highest.
    const [{ v: next }] = await sql(`update copy set next_version = next_version + 1 where id = ${lit(j.copy_id)} returning next_version - 1 as v`);
    const up = await uploadPages(store, { id: j.copy_id, version: next, pages: all.map((p) => ({ page_id: p.page_id, path: p.path, dir: p.dir })) });
    // The new pages' findings, on their own pages; the other pages' findings stay as they are.
    const shown = made.flatMap((m) => (m.job.verdict?.reasons || []).filter((r) => !HIDDEN.has(r.code) && !r.quiet).map((r) => ({ ...r, page: m.path })));
    const findingPins = findingPinsOf(shown, made);
    const idOf = Object.fromEntries(made.map((m) => [m.path, m.page_id]));
    const order = ['pass', 'ship-with-note', 'fail'];
    const result = [prev.verdict, ...made.map((m) => m.job.verdict?.result)].filter(Boolean).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] || 'pass';
    const findings = [...(prev.findings || []), ...shown.map((r) => ({ code: r.code, text: r.spots?.length ? spotMessage(r.code) : pageMessage(r.code), pinned: !!r.spots?.length }))]
      .filter((f, i, a) => a.findIndex((x) => x.text === f.text) === i);
    const notes = [...(prev.notes || []), ...made.flatMap((m) => (m.job.verdict?.notes || []).map((n) => ({ limitation: n.limitation, text: n.text })))]
      .filter((n, i, a) => a.findIndex((x) => x.text === n.text) === i);
    const fonts = [...(prev.fonts || [])];
    for (const f of fontRows(made.flatMap((m) => m.job.verdict?.info?.fonts || []))) if (!fonts.some((x) => x.id === f.id)) fonts.push(f);
    const pages = [...have.map((p) => p.entry), ...made.map((m) => ({ page_id: m.page_id, path: m.path, verdict: m.job.verdict?.result ?? null, findings: findingPins.filter((p) => p.page === m.path).length }))];
    const unit = (n) => Math.min(1, Math.max(0, +n || 0));
    await sql(`insert into copy_version (copy_id, version, job_id, verdict, findings, notes, file_count, bytes, pages, pipeline_version, storage_format, fonts)
        values (${lit(j.copy_id)}, ${next}, ${lit(j.id)}, ${lit(result)}, ${lit(JSON.stringify(findings))}::jsonb, ${lit(JSON.stringify(notes))}::jsonb, ${up.files}, ${up.bytes}, ${lit(JSON.stringify(pages))}::jsonb, ${lit(PIPELINE)}, 2, ${lit(JSON.stringify(fonts))}::jsonb);
      update copy_job set state = 'ready', step = null, finished_at = now(), version = ${next}, pages_left_out = ${lit('{' + dropped.map((d) => d.path).join(',') + '}')}::text[], verdict = ${lit(JSON.stringify(verdictOf))}::jsonb where id = ${lit(j.id)};
      update copy set updated_at = now() where id = ${lit(j.copy_id)};
      ${made.map((pg) => `update copy_page set waiting = false, title = coalesce(title, ${lit(titleOf(pg.dir))}) where copy_id = ${lit(j.copy_id)} and page_id = ${lit(pg.page_id)};`).join('\n')}
      ${dropped.map((pg) => `delete from copy_page where copy_id = ${lit(j.copy_id)} and page_id = ${lit(pg.page_id)} and waiting;`).join('\n')}
      ${findingPins.map((p, i) => `insert into copy_pin (copy_id, page_id, kind, block_id, x, y, layout, body, meta, version, sort)
        values (${lit(j.copy_id)}, ${lit(idOf[p.page || ''])}, 'finding', ${lit(p.blockId)}, ${unit(p.x)}, ${unit(p.y)}, ${lit(p.layout)}, ${lit(p.text)}, ${lit(JSON.stringify({ code: p.code, ...(p.codes?.length > 1 ? { codes: p.codes } : {}), pageY: p.pageY ?? null, noun: p.noun, ...(p.crop ? { crop: p.crop } : {}), ...(p.spots ? { spots: p.spots } : {}), ...(p.say && !p.codes ? { say: p.say } : {}), ...(p.autoTry ? { fix_tries: [{ ...p.autoTry, version: next, by: 'first-copy' }] } : {}) }))}::jsonb, ${next}, ${i});`).join('\n')}`);
    log('pages added', j.copy_id, 'v' + next, made.map((m) => m.path).join(', '), dropped.length ? `(left out: ${dropped.map((d) => d.path).join(', ')})` : '');
    // Keep each new page's original capture, as for any page (runJob).
    for (const m of made) {
      const prefix = capturePrefix({ copyId: j.copy_id, pageId: m.page_id, attempt: 0 });
      try {
        const k = await storeCapture(store, { dir: m.work, prefix });
        await sql(`insert into copy_capture (copy_id, page_id, job_id, attempt, prefix, parts, bytes, files)
          values (${lit(j.copy_id)}, ${lit(m.page_id)}, ${lit(j.id)}, ${j.attempt}, ${lit(prefix)}, ${k.parts}, ${k.bytes}, ${k.files})
          on conflict (prefix) do update set parts = excluded.parts, bytes = excluded.bytes, files = excluded.files, job_id = excluded.job_id, created_at = now(), deleted_at = null, deleted_why = null`);
      } catch (e) { log('capture not stored', prefix, e.message); }
    }
    fs.rmSync(base, { recursive: true, force: true });
  }

  function stopChild(ctl) {
    for (const c of new Set([ctl.child, ...(ctl.children || [])])) { try { if (c) process.kill(-c.pid, 'SIGKILL'); } catch {} }
  }

  // One slot: claim a job, run it, repeat. A job that fails on our side (storage, database, a crash) goes back in the
  // queue; the claim counts tries, and the third failure is reported to the person with the real cause kept for triage.
  async function slot() {
    while (!stopping) {
      let j;
      try { [j] = await sql(`select * from claim_copy_job(${lit(WORKER)}, ${LEASE})`); } catch (e) { log('claim failed', e.message); }
      if (!j) {
        if (once) return;
        if (IDLE_EXIT && !running.size && Date.now() - lastBusy > IDLE_EXIT * 1000) { stopping = true; log('idle, exiting'); return; }
        await new Promise((s) => setTimeout(s, 4000)); continue;
      }
      running.set(j.id, {}); lastBusy = Date.now();
      try { await (j.attempt === 0 ? runPagesJob(j) : runJob(j)); } catch (e) {
        if (e.quiet) { if (!stopping) log('job dropped', j.copy_id, e.message); }
        else {
          log('runner error', j.copy_id, e.message);
          const msg = lit(String(e.message).slice(0, 1000));
          await (j.tries < 3
            ? sql(`update copy_job set state = 'queued', step = null, worker_id = null, lease_until = null, internal_error = ${msg} where id = ${lit(j.id)} and worker_id = ${lit(WORKER)}`)
            : sql(`update copy_job set state = 'failed', step = null, finished_at = now(), worker_id = null, lease_until = null, error = ${lit('Something went wrong on our side while making this copy. We’ve logged it and will try again.')}, internal_error = ${msg} where id = ${lit(j.id)};
                update copy set status = case when exists (select 1 from copy_version where copy_id = ${lit(j.copy_id)}) then 'review' else 'failed' end, updated_at = now() where id = ${lit(j.copy_id)} and (${j.attempt} > 0 or status = 'review');
                delete from copy_page where copy_id = ${lit(j.copy_id)} and waiting and ${j.attempt} = 0;`)).catch(() => {});
        }
      } finally { running.delete(j.id); lastBusy = Date.now(); }
      if (once) return;
    }
  }

  // AI-written Tour drafts (schema-tour-draft.sql, harness/tour-draft.mjs): one at a time, beside the copy jobs. The
  // draft is saved as suggestions (copy_pin kind 'tour-draft') that visitors never see; the designer keeps or discards
  // each in the app. The draft step gets the AI key but none of the runner's own keys (jobEnv).
  let draftsMissing = false;
  async function runDraft(d) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `draft-${d.copy_id}-`));
    try {
      const existing = await sql(`select coalesce(meta->>'title', '') as title, body from copy_pin where copy_id = ${lit(d.copy_id)} and kind = 'tour' and block_id is not null order by sort, created_at`);
      fs.writeFileSync(path.join(dir, 'source.txt'), d.source || '');
      fs.writeFileSync(path.join(dir, 'existing.json'), JSON.stringify(existing));
      // The two upload slots (schema-tour-draft.sql): the voice copied into this ask, and the brief as text or PDF.
      const [up] = await sql(`select voice, brief, brief_name, encode(brief_pdf, 'base64') as brief_pdf from tour_draft where copy_id = ${lit(d.copy_id)}`);
      const extra = [];
      if (up?.voice) { fs.writeFileSync(path.join(dir, 'voice.txt'), up.voice); extra.push('--voice', path.join(dir, 'voice.txt')); }
      if (up?.brief) { fs.writeFileSync(path.join(dir, 'brief.txt'), up.brief); extra.push('--brief', path.join(dir, 'brief.txt')); }
      else if (up?.brief_pdf) { fs.writeFileSync(path.join(dir, 'brief.pdf'), Buffer.from(up.brief_pdf.replace(/\s+/g, ''), 'base64')); extra.push('--brief-pdf', path.join(dir, 'brief.pdf')); }
      if (up?.brief_name) extra.push('--brief-name', up.brief_name);
      const review = process.env.REVIEW_SECRET ? mintReviewToken(process.env.REVIEW_SECRET, d.copy_id, 1800) : '1';
      const ctl = running.get(`draft:${d.copy_id}`);
      const beat = setInterval(() => sql(`update tour_draft set lease_until = now() + interval '600 seconds' where copy_id = ${lit(d.copy_id)} and worker_id = ${lit(WORKER)}`).catch(() => {}), 60e3);
      let stdout = '';
      const code = await new Promise((res) => {
        const p = spawn('node', ['tour-draft.mjs', `${VIEW_BASE}/c/${d.copy_id}`, path.join(dir, 'out'), '--source', path.join(dir, 'source.txt'), '--existing', path.join(dir, 'existing.json'), '--review', review, ...extra],
          { cwd: HARNESS, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: jobEnv() });
        ctl.child = p;
        const kill = setTimeout(() => stopChild(ctl), 15 * 60e3);
        p.stdout.on('data', (b) => { stdout += b; }); p.stderr.on('data', (b) => process.stderr.write(b));
        p.on('exit', (c) => { clearTimeout(kill); res(c); });
      });
      clearInterval(beat);
      const lines = stdout.trim().split('\n');
      let draft = null; try { draft = JSON.parse(lines[lines.length - 1]); } catch {}
      if (code !== 0 || !draft || draft.error || !draft.stops?.length) throw Object.assign(new Error(draft?.error || `draft step exited ${code}`), { final: !!draft?.error });
      const page = d.page_id ? lit(d.page_id) : 'null';
      const [who] = await sql(`select c.created_by, (select max(v.version) from copy_version v where v.copy_id = c.id) as version from copy c where c.id = ${lit(d.copy_id)}`);
      const tail = `${lit(who?.created_by ?? null)}, ${who?.version == null ? 'null' : +who.version}`;
      const intro = draft.intro;
      const rows = [
        `(${lit(d.copy_id)}, ${page}, 'tour-draft', null, null, null, ${lit(intro.body)}, ${lit(JSON.stringify({ intro: true, title: intro.title, goals: intro.goals, basis: intro.basis }))}::jsonb, 0, ${tail})`,
        ...draft.stops.map((s, i) => `(${lit(d.copy_id)}, ${page}, 'tour-draft', ${lit(s.blockId)}, ${+s.x}, ${+s.y}, ${lit(s.body)}, ${lit(JSON.stringify({ title: s.title, goal: s.goal, layouts: { desktop: { blockId: s.blockId, x: +s.x, y: +s.y }, mobile: s.mobile } }))}::jsonb, ${i + 1}, ${tail})`),
      ];
      await sql(`insert into copy_pin (copy_id, page_id, kind, block_id, x, y, body, meta, sort, created_by, version) values ${rows.join(',\n')};
        update tour_draft set state = 'done', finished_at = now(), worker_id = null, lease_until = null, error = null, meta = ${lit(JSON.stringify(draft.meta || {}))}::jsonb where copy_id = ${lit(d.copy_id)};`);
      log('tour draft', d.copy_id, draft.stops.length, 'stops', `$${draft.meta?.cost ?? '?'}`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  async function drafts() {
    while (!stopping) {
      let d = null;
      try { [d] = await sql(`select * from claim_tour_draft(${lit(WORKER)}, 600)`); draftsMissing = false; }
      catch (e) { if (!draftsMissing) log('tour drafts unavailable', String(e.message).slice(0, 120)); draftsMissing = true; }
      if (!d) { if (once) return; await new Promise((s) => setTimeout(s, draftsMissing ? 60e3 : 5000)); continue; }
      const key = `draft:${d.copy_id}`;
      running.set(key, {}); lastBusy = Date.now();
      try { await runDraft(d); } catch (e) {
        log('tour draft failed', d.copy_id, e.message);
        const final = e.final || d.tries >= 3;
        const why = lit(JSON.stringify({ internal_error: String(e.message).slice(0, 500) }));
        if (final) await sql(`update tour_draft set state = 'failed', finished_at = now(), worker_id = null, lease_until = null, error = ${lit('We couldn’t draft this Tour. We’ve logged it and will look into it.')}, meta = meta || ${why}::jsonb where copy_id = ${lit(d.copy_id)}`).catch(() => {});
        else await sql(`update tour_draft set state = 'queued', worker_id = null, lease_until = null, meta = meta || ${why}::jsonb where copy_id = ${lit(d.copy_id)}`).catch(() => {});
      } finally { running.delete(key); lastBusy = Date.now(); }
      if (once) return;
    }
  }

  // Brand reader (schema-brand-audit.sql, harness/brand-audit.mjs): the owner pasted their own site's address in
  // Account settings; open it once, write back the colors, fonts and shape found and a best guess for each slot. A few
  // seconds each, one at a time, beside everything else.
  let auditsMissing = false;
  async function audits() {
    while (!stopping) {
      let a = null;
      try { [a] = await sql(`select * from claim_brand_audit(${lit(WORKER)}, 120)`); auditsMissing = false; }
      catch (e) { if (!auditsMissing) log('brand reader unavailable', String(e.message).slice(0, 120)); auditsMissing = true; }
      if (!a) { if (once) return; await new Promise((s) => setTimeout(s, auditsMissing ? 60e3 : 2000)); continue; }
      const key = `audit:${a.studio_id}`;
      running.set(key, {}); lastBusy = Date.now();
      try {
        // The database only takes public-looking addresses; this also turns away a name that points somewhere private.
        const why = await refuseAddress(a.url);
        if (why) {
          await sql(`update brand_audit set state = 'failed', finished_at = now(), worker_id = null, lease_until = null, error = 'We can’t read that address. Use your site’s public address.' where studio_id = ${lit(a.studio_id)}`);
          log('brand reader refused', a.url, why);
          continue;
        }
        const { stdout } = await promisify(execFile)('node', ['brand-audit.mjs', a.url], { cwd: HARNESS, timeout: 90e3, env: jobEnv(), maxBuffer: 4e6 });
        const out = JSON.parse(stdout.trim().split('\n').pop());
        if (out.ok) await sql(`update brand_audit set state = 'done', finished_at = now(), worker_id = null, lease_until = null, result = ${lit(JSON.stringify(out))}::jsonb, error = null where studio_id = ${lit(a.studio_id)}`);
        else await sql(`update brand_audit set state = 'failed', finished_at = now(), worker_id = null, lease_until = null, error = ${lit(out.error || 'We couldn’t read that site. Try again, or pick your colors by hand.')} where studio_id = ${lit(a.studio_id)}`);
        log('brand reader', a.url, out.ok ? 'ok' : out.error);
      } catch (e) {
        log('brand reader failed', a.url, String(e.message).slice(0, 200));
        if (a.tries >= 2) await sql(`update brand_audit set state = 'failed', finished_at = now(), worker_id = null, lease_until = null, error = 'We couldn’t read that site. Try again, or pick your colors by hand.' where studio_id = ${lit(a.studio_id)}`).catch(() => {});
        else await sql(`update brand_audit set state = 'queued', worker_id = null, lease_until = null where studio_id = ${lit(a.studio_id)}`).catch(() => {});
      } finally { running.delete(key); lastBusy = Date.now(); }
      if (once) return;
    }
  }

  // Free Portfolio Audit (schema-portfolio-audit.sql, harness/portfolio-audit.mjs): a stranger's portfolio address
  // from the website form; every request the audit's browser makes is checked (harness/net-guard.mjs), and it gets
  // none of our keys but the API's. A few minutes each, one at a time, beside everything else. Pictures go to R2
  // under audits/<id>/ for the report page; the record keeps the result without them.
  let portfolioMissing = false;
  async function portfolioAudits() {
    while (!stopping) {
      let a = null;
      try { [a] = await sql(`select * from claim_portfolio_audit(${lit(WORKER)}, 900)`); portfolioMissing = false; }
      catch (e) { if (!portfolioMissing) log('portfolio audits unavailable', String(e.message).slice(0, 120)); portfolioMissing = true; }
      if (!a) { if (once) return; await new Promise((s) => setTimeout(s, portfolioMissing ? 60e3 : 5000)); continue; }
      const key = `portfolio:${a.id}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-'));
      running.set(key, {}); lastBusy = Date.now();
      const fail = (error, internal) => sql(`update portfolio_audit set state = 'failed', finished_at = now(), worker_id = null, lease_until = null, error = ${lit(error)}, internal = ${lit(String(internal || '').slice(0, 500))} where id = ${lit(a.id)}`);
      try {
        const why = await refuseAddress(a.portfolio);
        if (why) { await fail('We can’t open that address. Use your portfolio’s public address.', why); log('portfolio audit refused', a.portfolio, why); continue; }
        const { stdout } = await promisify(execFile)('node', ['portfolio-audit.mjs', a.portfolio, '--out', dir], { cwd: HARNESS, timeout: 12 * 60e3, env: jobEnv(), maxBuffer: 2e7 });
        const out = JSON.parse(stdout.trim().split('\n').pop());
        if (!out.ok) { await fail(out.error, out.internal); log('portfolio audit', a.portfolio, out.error); continue; }
        for (const f of fs.readdirSync(dir).filter((n) => /^(launch|live)-\d+\.jpg$/.test(n))) await store.put(`audits/${a.id}/${f}`, fs.readFileSync(path.join(dir, f)), 'image/jpeg');
        const result = { portfolio: out.portfolio, projects: out.projects.map((p) => ({ client: p.client, caseUrl: p.caseUrl, liveUrl: p.liveUrl, finalUrl: p.check?.finalUrl || null, platform: p.check?.platform || null, category: p.decision.category, reason: p.decision.reason, basis: p.decision.basis, launch: p.launch ? { file: p.launch.file, source: p.launch.source, device: p.launch.device, at: p.launch.at || null } : null, live: p.check?.file || null, look: p.look || null, second: p.second || null })), ms: out.ms };
        await sql(`update portfolio_audit set state = case when (select review_first from audit_settings) then 'review' else 'ready' end, finished_at = now(), worker_id = null, lease_until = null,
          result = ${lit(JSON.stringify(result))}::jsonb, counts = ${lit(JSON.stringify(out.counts))}::jsonb, cost = ${+out.cost || 0}, error = null where id = ${lit(a.id)}`);
        log('portfolio audit', a.portfolio, JSON.stringify(out.counts), `$${out.cost}`, `${Math.round(out.ms / 1000)}s`);
        // The audit's one Preserve (make_audit_preserve picks the site); its build joins the usual queue.
        const [made] = await sql(`select make_audit_preserve(${lit(a.id)}) as copy`).catch((e) => { log('audit Preserve not made', String(e.message).slice(0, 120)); return []; });
        if (made?.copy) log('audit Preserve queued', a.id, made.copy);
      } catch (e) {
        log('portfolio audit failed', a.portfolio, String(e.message).slice(0, 200));
        if (a.tries >= 2) await fail('We couldn’t finish your audit. We’ve logged it and will look into it.', e.message).catch(() => {});
        else await sql(`update portfolio_audit set state = 'queued', worker_id = null, lease_until = null where id = ${lit(a.id)}`).catch(() => {});
      } finally { running.delete(key); lastBusy = Date.now(); fs.rmSync(dir, { recursive: true, force: true }); }
      if (once) return;
    }
  }

  // Visitors' view: copies whose records changed (serving_outbox, filled by triggers) every few seconds, plus a full
  // pass every hour as a safety net. Capture retention every 15 minutes.
  // With several hosted runners, only the first does the upkeep; the host tells the others (lead=0 on /health, right
  // as they start), so each waits a moment to hear before beginning.
  let upkeepOff = false;
  async function upkeep() {
    let full = 0, swept = 0, adobeAt = 0, backedAt = 0;
    if (process.env.PORT && !once) await new Promise((s) => setTimeout(s, 5000));
    while (!stopping) {
      if (upkeepOff) { await new Promise((s) => setTimeout(s, 3000)); continue; }
      try {
        // The full pass reads every Preserve once, then can spend minutes making stills; anything queued after that read
        // (an accept, a rename) was not seen by it, so only entries queued before the pass started are cleared.
        if (Date.now() - full > 60 * 60e3) {
          full = Date.now();
          const [{ t }] = await sql(`select now()::text as t`);
          await syncServing();
          await sql(`delete from serving_outbox where queued_at < ${lit(t)}::timestamptz`);
        }
        await checkStudioFonts().catch((e) => log('font checks failed', e.message));
        const ids = (await sql(`delete from serving_outbox where copy_id in (select copy_id from serving_outbox order by queued_at limit 50 for update skip locked) returning copy_id`)).map((r) => r.copy_id);
        if (ids.length) lastBusy = Date.now();
        await syncServing(ids);
        if (Date.now() - swept > 15 * 60e3) { swept = Date.now(); await sweepCaptures().catch((e) => log('capture sweep failed', e.message)); }
        if (Date.now() - backedAt > 5 * 60e3) { backedAt = Date.now(); await backupAccepted().catch((e) => log('backup pass failed', e.message)); }
        if (Date.now() - adobeAt > 60e3) { adobeAt = Date.now(); await adobeUpkeep().catch((e) => log('adobe upkeep failed', e.message)); }
      } catch (e) { log('upkeep error', e.message); }
      if (once) return;
      await new Promise((s) => setTimeout(s, 3000));
    }
  }

  // Shutting down (a deploy, a scale-down): stop the jobs and hand them straight back to the queue.
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    log('stopping;', running.size, 'job(s) back to the queue');
    for (const [id, ctl] of running) {
      if (ctl.child) stopChild(ctl);
      if (id.startsWith?.('audit:')) await sql(`update brand_audit set state = 'queued', worker_id = null, lease_until = null where studio_id = ${lit(id.slice(6))} and worker_id = ${lit(WORKER)}`).catch((e) => log('release failed', e.message));
      else if (id.startsWith?.('draft:')) await sql(`update tour_draft set state = 'queued', worker_id = null, lease_until = null where copy_id = ${lit(id.slice(6))} and worker_id = ${lit(WORKER)}`).catch((e) => log('release failed', e.message));
      else await sql(`select release_copy_job(${lit(id)}, ${lit(WORKER)})`).catch((e) => log('release failed', e.message));
    }
    process.exit(0);
  });

  // Hosted (PORT set): a small status page the host polls to decide whether this runner may be put to sleep.
  if (process.env.PORT) {
    const http = await import('node:http');
    http.createServer((req, res) => {
      if (/[?&]lead=0\b/.test(req.url || '')) { if (!upkeepOff) log('upkeep left to the first runner'); upkeepOff = true; }
      else if (/[?&]lead=1\b/.test(req.url || '')) upkeepOff = false;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ worker: WORKER, pipeline: PIPELINE, jobs: running.size, upkeep: !upkeepOff, idleSeconds: running.size ? 0 : Math.round((Date.now() - lastBusy) / 1000), stopping, db }));
    }).listen(+process.env.PORT);
  }

  log('runner', WORKER, 'slots', SLOTS, 'pipeline', PIPELINE);
  await Promise.all([upkeep(), drafts(), audits(), portfolioAudits(), ...Array.from({ length: SLOTS }, slot)]);
  if (once) await syncServing();
}
