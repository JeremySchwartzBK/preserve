// One job, URL in, finished copy out. No hand steps: capture -> build -> export -> shrink fonts -> scrub -> quality check
// -> (optionally) publish. Meant to be run by a queue worker; it writes its progress to <work>/<id>/job.json as it goes,
// which is what an app would poll to show "working" / "ready" / "can't process this site yet".
//
// Usage: node make-copy.mjs <url> [--id <copyId>] [--work <dir>] [--out <readyRoot>] [--publish <pagesProject>]
//   --id       folder name the copy is served under (default: derived from the URL)
//   --work     capture workspace (default ./work)
//   --out      where finished copies are written, one folder per copy (default ./ready)
//   --publish  after a pass or ship-with-note, deploy <out> to this Cloudflare Pages project
//   --notes    a refinement's open pins (JSON from the runner): the capture takes care there, the check compares them
//              (with PRESERVE_AI=on, ANTHROPIC_API_KEY and PRESERVE_VIEW_BASE set, a model first picks a fix for each: ai-pins.mjs)
//   --reuse-capture  build from the capture already in --work (same input, new code; for the test corpus)
//   --pages    more pages of the same site to put in the copy (JSON file: [{path, url}], path being the page's address
//              inside the copy, e.g. 'info'). Captured one after another after the submitted page (Jeremy, 2026-12-07).
//              An inner page that can't be copied is left out (job.dropped) rather than failing the copy.
//   --no-own-css  (or PRESERVE_OWN_CSS=0) keep Squarespace's stylesheets instead of our own (own-css.mjs). Our own is
//              the default for new copies since Jeremy's go-ahead 2026-10-19; turning it off is the rollback.
// Exit code: 0 copy ready (pass or ship-with-note), 2 ready but the check found problems (needs-review), 1 couldn't copy.
import { onceMoreIfStuck } from './page-watch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { passwordPage, lastWords, launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { runCapped, checkPages } from './capped.mjs';
import { stripOff, ruleOff } from './rules.mjs';
import { loadPins, loadAllPins, trustCheckedFixes, pressesNeedAFix } from './pins.mjs';
import { triagePins } from './ai-pins.mjs';
import { vetFindings } from './ai-vet.mjs';
import { autoFix, autoFixOn } from './autofix.mjs';
import { fixPins, keepFixes } from './fix-pins.mjs';
import { captureProgress } from './capture-progress.mjs';
import { shareFiles } from './share-files.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a));
if (!url) { console.error('usage: node make-copy.mjs <url> [--id x] [--work dir] [--out dir] [--publish project]'); process.exit(1); }
const id = opt('--id', new URL(url).hostname.replace(/^www\./, '').replace(/\.(squarespace\.com|com|net|org|co|io|nyc|live|studio|design|co\.uk)$/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 40));
const WORK = path.resolve(opt('--work', 'work'));
const OUT = path.resolve(opt('--out', 'ready'));
const OWN_CSS = !args.includes('--no-own-css') && process.env.PRESERVE_OWN_CSS !== '0';
// --reuse-capture: build from the capture already in the work folder instead of loading the live page again (test corpus).
if (args.includes('--reuse-capture')) process.env.PRESERVE_REUSE_CAPTURE = '1';
// --notes <file>: a refinement's open pins (written by the runner); capture and quality check use them (pins.mjs).
if (opt('--notes')) process.env.PRESERVE_PINS = path.resolve(opt('--notes'));
// --kept-fixes <file>: fixes from earlier rounds for issues the person marked fixed (written by the runner), re-applied.
const KEPT = opt('--kept-fixes') ? path.resolve(opt('--kept-fixes')) : null;
const siteDir = path.join(WORK, id);
const stage = path.join(WORK, '_stage', id); // export goes here first; moved to OUT only if it passes
fs.mkdirSync(siteDir, { recursive: true });

const job = { id, url, state: 'working', step: null, steps: [], startedAt: new Date().toISOString(), ownCss: OWN_CSS };
const save = () => fs.writeFileSync(path.join(siteDir, 'job.json'), JSON.stringify(job, null, 1));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), id, ...a);

// How long one page's check may take. Forty-five minutes until 2026-12-19: in the five days before, 103 checks ran on
// the live runner, one in ten took over 36 minutes, one finished 15 seconds short of the limit and two were stopped
// at it (one on both tries, so the site never got a copy). A long page with a lot of motion takes 44 minutes on a
// development machine with no part hanging: the live page, each layout and the other window widths all take long.
const CHECK_CAP_MIN = +process.env.PRESERVE_CHECK_CAP_MIN || 60;
// How long one page's capture and build may take. Twenty minutes until 2026-12-19: the slowest that finished in the
// five days before took 16, and two heavy sites were stopped at 20 on both tries and never got a copy at all.
// Thirty until 2026-12-23: a very long page (Curia Consulting, 25 screens on a desktop, more on a phone) takes each
// walk down the page two to three minutes a layout with nothing hanging, 33 minutes in all, was stopped at 30 and got
// no copy; given the time it came out ready. PRESERVE_CAPBUILD_CAP_MIN=30 restores the old limit.
const CAPBUILD_CAP_MIN = +process.env.PRESERVE_CAPBUILD_CAP_MIN || 45;
// How many pages of one copy are checked at the same time (1 = one after another, as before).
const CHECK_TOGETHER = Math.max(1, +process.env.PRESERVE_CHECK_TOGETHER || 3);
// How long the stylesheet step may take: twenty minutes, and more for a very large page, whose every reading takes that
// much longer (Milu Party Store and Sonari, 11,000 to 15,000 parts a layout, ran out of the twenty; Shopify held-back
// stores, 2026-12-30). A minute more for each 500 parts past 8,000 on the larger layout, forty minutes at most.
function ownCssRoom(stage) {
  let n = 0; for (const l of ['desktop', 'mobile']) try { n = Math.max(n, (fs.readFileSync(path.join(stage, `${l}.html`), 'utf8').match(/<[a-z]/gi) || []).length); } catch { /* one layout only */ }
  return Math.min(40, 20 + Math.max(0, Math.ceil((n - 8000) / 500))) * 60e3;
}
// And how much memory has to be free (GB) before another page's check starts beside one that is running: a film page's
// check took 4 GB on its own (2026-12-30), three of those are more than the runner's 12, and once memory is gone every
// check crashes or hangs. 0 = never wait.
const CHECK_ROOM_GB = +(process.env.PRESERVE_CHECK_ROOM_GB ?? 4.5);
function run(cmd, argv, timeoutMs) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error(`${path.basename(argv[0])} timed out after ${timeoutMs / 1000}s`)); }, timeoutMs);
    p.on('close', (code) => { clearTimeout(t); code === 0 ? resolve(out) : reject(new Error(`${path.basename(argv[0])} exited ${code}: ${lastWords(err || out)}`)); });
  });
}
// Steps that run for an inner page say which page (job.steps[].page); the submitted page's steps look as before.
let onPage = '';
async function step(name, fn, on = onPage) {
  job.step = name; save(); log(name, on ? `(${on})` : '');
  const t0 = Date.now(), page = on ? { page: on } : {};
  try { const r = await fn(); job.steps.push({ name, s: Math.round((Date.now() - t0) / 1000), ...page }); return r; }
  catch (e) { job.steps.push({ name, s: Math.round((Date.now() - t0) / 1000), ...page, error: String(e.message).slice(0, 500) }); throw e; }
}
// While a page's steps run, the refinement's pins are that page's own (p.pins, written below): capture, the check and
// the fix steps read them from PRESERVE_PINS (pins.mjs), child processes included.
async function forPage(p, fn) {
  const before = process.env.PRESERVE_PINS;
  onPage = p.path;
  if (p.pins) process.env.PRESERVE_PINS = p.pins; else delete process.env.PRESERVE_PINS;
  try { return await fn(); } finally { onPage = ''; if (before === undefined) delete process.env.PRESERVE_PINS; else process.env.PRESERVE_PINS = before; } }

// The copy is a set of pages (design A5). Each page is captured, built and exported on its own (pageTask); the
// finishing steps then run once over all of them (finish). Pages run one after another, the submitted page first
// (Jeremy, 2026-12-07: the owner waits for every page, and is told so up front). With one page, the submitted one,
// these are the same steps in the same order as before.
const PAGE_PATH = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;
const extra = opt('--pages') ? JSON.parse(fs.readFileSync(path.resolve(opt('--pages')), 'utf8')) : [];
const pages = [{ path: '', url, siteDir, stage }];
for (const [i, p] of extra.entries()) {
  if (!PAGE_PATH.test(p.path || '') || !/^https?:\/\//.test(p.url || '') || pages.some((q) => q.path === p.path)) throw new Error(`bad page in --pages: ${JSON.stringify(p)}`);
  const name = `${id}--p${i + 1}`;
  pages.push({ path: p.path, url: p.url, siteDir: path.join(WORK, name), stage: path.join(WORK, '_stage', name) });
  fs.mkdirSync(pages.at(-1).siteDir, { recursive: true });
}
job.pages = pages.map((p) => ({ path: p.path, url: p.url }));
// A refinement's pins say which page they're on (page: its path, '' or none for the submitted page). Each page gets
// its own file; the copy is being refined if any page has pins.
const REFINING = loadAllPins().length > 0;
if (process.env.PRESERVE_PINS) {
  let all = []; try { all = JSON.parse(fs.readFileSync(process.env.PRESERVE_PINS, 'utf8')) || []; } catch {}
  for (const p of pages) { p.pins = path.join(p.siteDir, 'pins.json'); fs.writeFileSync(p.pins, JSON.stringify(all.filter((x) => (x?.page || '') === p.path), null, 1)); }
}
// An inner page that can't be copied is left out, with why; the rest of the copy goes ahead (Jeremy, 2026-12-07: a
// page that won't come out right can be left out). The submitted page has no such way out.
job.dropped = [];
function drop(p, why) {
  pages.splice(pages.indexOf(p), 1);
  job.dropped.push({ path: p.path, url: p.url, why: String(why).slice(0, 300) });
  log('left out', p.path, why);
}

// 1. Is this a page we can copy at all? A reason not to is returned as a failed verdict. Which platforms we cover is a
// list (Jeremy, 2026-11-24: the check and its wording name no platform, so more can be added): Squarespace today.
// platform/host/src/page-check.js runs the same test the moment the address is submitted; keep the two in step.
const PLATFORM_SIGNS = {
  squarespace: /<!-- This is Squarespace\. -->|static1\.squarespace\.com|assets\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/i,
  shopify: /cdn\.shopify\.com|Shopify\.theme|shopify-features/i,
  webflow: /data-wf-site=|website-files\.com/i,
};
// Prototype (not for production): PRESERVE_PLATFORMS=shopify,webflow adds those to the covered list. "any" (custom-built
// sites, 2026-12-21) also takes a page that shows none of the signs above; the capture has no "custom" branch, so the page
// goes through the same platform-neutral steps as any other site that isn't Squarespace.
const ENV_PLATFORMS = (process.env.PRESERVE_PLATFORMS || '').split(',').map((x) => x.trim());
const COVERED = ['squarespace', ...ENV_PLATFORMS.filter((x) => PLATFORM_SIGNS[x])];
const ANY_PAGE = ENV_PLATFORMS.includes('any');
async function checkUrl(p) {
  const pre = await step('check-url', async () => {
    const r = await fetch(p.url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36' }, signal: AbortSignal.timeout(30000) });
    let html = await r.text(), status = r.status, finalUrl = r.url;
    // A refusal that isn't "not here" or "private" (403, 429, 5xx) can be the site turning away a plain request from a
    // server while it opens for a browser (angiemizzell.com, 2026-12-14): ask the way capture will, in the browser.
    if (status >= 400 && ![400, 401, 404, 410].includes(status)) {
      const b = await launch();
      try {
        const pg = await b.newPage();
        const res = await pg.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        log('check-url', `plain request answered ${status}; the browser got ${res?.status()}`);
        if (res) { status = res.status(); finalUrl = pg.url(); html = await pg.content(); }
      } catch (e) { log('check-url', 'browser look failed', String(e.message).slice(0, 200)); }
      finally { await b.close().catch(() => {}); }
    }
    const seen = Object.keys(PLATFORM_SIGNS).filter((k) => PLATFORM_SIGNS[k].test(html));
    return { status, finalUrl, seen, platform: COVERED.find((k) => seen.includes(k)) || (ANY_PAGE && !seen.length && /<html|<body/i.test(html) ? 'any' : null), passwordPage: passwordPage(html, finalUrl, seen) };
  });
  if (p.path === '') job.preflight = pre;
  if (pre.platform && pre.platform !== 'squarespace') process.env.PRESERVE_PLATFORM = pre.platform;
  // A lock screen answers HTTP 401 with the password form, so name the lock before the status code.
  if (pre.status >= 400 || !pre.platform || pre.passwordPage) return { result: 'fail', reasons: [{ code: pre.passwordPage ? 'password-protected' : pre.status >= 400 ? 'page-unreachable' : 'not-supported', limitation: pre.platform ? null : 13, detail: `HTTP ${pre.status} ${pre.finalUrl}${pre.seen.length ? ` (seen: ${pre.seen.join(', ')})` : ''}` }], notes: [], warnings: [] };
  return null;
}

// 2-4. One page: capture the live page at phone and desktop width, build the script-free fast copy, export it as plain
// files for a static host.
async function pageTask(p) {
  // Stopped at its limit, it says how far the capture had got, so a site that never finishes says where it sat.
  await step('capture-and-build', () => onceMoreIfStuck(() => run('node', ['capbuild.mjs', path.basename(p.siteDir), p.url, WORK], CAPBUILD_CAP_MIN * 60e3), (e) => { job.captureAgain = String(e.message).slice(0, 300); log('capture-again', job.captureAgain); })
    .catch((e) => { if (/timed out/.test(e.message)) e.message += ` (${captureProgress(p.siteDir)})`; throw e; }));
  fs.rmSync(p.stage, { recursive: true, force: true });
  p.exportReport = await step('export', async () => { const o = await run('node', ['export-static.mjs', p.siteDir, path.basename(p.stage), path.dirname(p.stage)], 15 * 60e3); const r = JSON.parse(o.slice(o.indexOf('{'))); fs.writeFileSync(path.join(p.siteDir, 'export-report.json'), JSON.stringify(r, null, 1)); return r; });
  // Our own stylesheet in place of Squarespace's: what each element displays, no Squarespace code or naming.
  if (OWN_CSS) p.ownCssReport = await step('own-stylesheet', async () => { const o = await run('node', ['own-css.mjs', p.stage], ownCssRoom(p.stage)); const r = JSON.parse(o.slice(o.indexOf('{'))); fs.writeFileSync(path.join(p.siteDir, 'own-css-report.json'), JSON.stringify(r, null, 1)); return r; });
}

// 5-6. Once per copy: shrink fonts to the characters any page uses, strip Squarespace leftovers,
// hide from search, replace contact details; then the quality check of each page (pass, ship with a note, or fail).
async function finish() {
  // Fonts are shared by every page (one copy of each file, by name), so they keep every character any page uses.
  if (pages.length > 1) await step('subset-fonts', () => run('python3', ['subset-fonts.py', ...pages.map((p) => p.stage)], 10 * 60e3));
  for (const p of pages) await forPage(p, async () => {
    if (pages.length === 1) await step('subset-fonts', () => run('python3', ['subset-fonts.py', p.stage], 10 * 60e3));
    p.scrub = await step('scrub', () => run('python3', ['scrub.py', p.stage, p.url], 5 * 60e3));
    fs.writeFileSync(path.join(p.siteDir, 'scrub-output.txt'), p.scrub);
    // Same on every load: owner code that isn't gets frozen (steady.mjs).
    p.steadyReport = await step('steady', async () => { const o = await run('node', ['steady.mjs', p.stage, p.siteDir], 10 * 60e3); const r = JSON.parse(o.slice(o.indexOf('{'))); fs.writeFileSync(path.join(p.siteDir, 'steady-report.json'), JSON.stringify(r, null, 1)); return r; });
  });
  // Refinement writes its own fix for each of the person's pins (fix-pins.mjs, Jeremy 2026-12-02), on the finished copy,
  // before the check, so this round's check judges the copy with the fix in it.
  // Fixes the person already confirmed in an earlier round go back in first, as they were (fix-pins.mjs keepFixes).
  // Each page gets its own fixes (kept ones and this round's say which page they're on).
  let kept = [];
  if (KEPT && fs.existsSync(KEPT)) { try { kept = JSON.parse(fs.readFileSync(KEPT, 'utf8')) || []; } catch {} }
  job.pinFixes = [];
  for (const p of pages) await forPage(p, async () => {
    const mine = kept.filter((k) => (k.page || '') === p.path);
    if (mine.length) { const r = await step('kept-fixes', () => keepFixes(mine, { copyDir: p.stage, log })); if (p.path === '') job.keptFixes = r; else (job.keptFixesPages ||= {})[p.path] = r; }
    if (loadAllPins().length) {
      const fixed = await step('fix-pins', () => fixPins(loadAllPins(), { liveUrl: p.url, copyDir: p.stage, dir: path.join(p.siteDir, 'pin-fix'), log, savedPages: pages.map((q) => q.url) }));
      job.pinFixes.push(...fixed.filter((x) => x.fixed).map((x) => ({ block_id: x.block_id, at: x.at, fix: x.fix || null, fixed: x.fixed, ...(p.path ? { page: p.path } : {}) })));
    }
  });
  if (pages.length > 1) job.sharedFiles = await step('shared-files', () => shareFiles(pages));
  // The check runs as its own process with a time cap, like every other step: a check that hangs is stopped, browsers
  // and all, and the job fails saying so instead of holding its runner (the usual check takes 15 to 20 minutes).
  // The pages of one copy are checked side by side, up to CHECK_TOGETHER at a time (2026-12-14: a check is mostly
  // waiting on pages, and one after another a three-page copy took over two hours). Each check is its own process and
  // is handed its own page's pins, so nothing is shared between them but the machine.
  const checkOne = async (p) => { p.verdict = await step('quality-check', async () => {
    // Scripts of ours switched off for this job (PRESERVE_OFF, rules.mjs) leave the copy before it is checked.
    if (process.env.PRESERVE_OFF) for (const f of ['desktop.html', 'mobile.html']) { const file = path.join(p.stage, f); if (fs.existsSync(file)) fs.writeFileSync(file, stripOff(fs.readFileSync(file, 'utf8'))); }
    const args = path.join(p.siteDir, 'check-job.json');
    fs.writeFileSync(args, JSON.stringify({ id: path.basename(p.stage), url: p.url, siteDir: p.siteDir, copyDir: p.stage, exportReport: p.exportReport, scrubOutput: p.scrub, ownCssReport: p.ownCssReport, steadyReport: p.steadyReport }));
    fs.rmSync(path.join(p.siteDir, 'verdict.json'), { force: true });
    const env = { ...process.env }; if (p.pins) env.PRESERVE_PINS = p.pins; else delete env.PRESERVE_PINS;
    await runCapped('node', ['gate.mjs', '--job', args], CHECK_CAP_MIN * 60e3, { cwd: HERE, label: 'quality-check', env });
    return JSON.parse(fs.readFileSync(path.join(p.siteDir, 'verdict.json'), 'utf8'));
  }, p.path); };
  // One that crashed is tried once more on a quiet machine (capped.mjs checkPages). PRESERVE_OFF=checkAgain
  await checkPages(pages, { together: CHECK_TOGETHER, check: checkOne, again: !ruleOff('checkAgain'), room: CHECK_ROOM_GB > 0 ? { free: CHECK_ROOM_GB * 2 ** 30, settle: 90e3 } : null, main: (p) => p.path === '', log, lost: (p, e) => { if (p.path === '') throw e; drop(p, e.message); } });
}
const writePagesFile = () => { const f = path.join(WORK, `${id}.pages.json`); fs.writeFileSync(f, JSON.stringify(pages.map((p) => ({ path: p.path, source_url: p.url, dir: p.stage })))); return f; };
// The copy's verdict is its worst page's; findings keep which page they're on once there is more than one. Fonts are
// listed from every page (the Fonts step asks once per font); the rest of info is the submitted page's.
function mergeVerdicts(vs) {
  if (vs.length === 1) return vs[0];
  const order = ['pass', 'ship-with-note', 'fail'];
  const tag = (list, i) => (list || []).map((x) => ({ ...x, page: pages[i].path }));
  const fonts = vs.flatMap((v) => v.info?.fonts || []);
  // How each of the person's pins came out, from every page (runner.mjs matches them by block and time).
  const pins = vs.flatMap((v) => v.info?.pins || []);
  return { result: vs.map((v) => v.result).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0], reasons: vs.flatMap((v, i) => tag(v.reasons, i)), notes: vs.flatMap((v, i) => tag(v.notes, i)).filter((n, i, a) => a.findIndex((m) => m.text === n.text) === i), warnings: vs.flatMap((v, i) => tag(v.warnings, i)),
    info: { ...(vs[0].info || {}), ...(fonts.length ? { fonts } : {}), ...(pins.length ? { pins } : {}) }, pages: vs.map((v, i) => ({ path: pages[i].path, result: v.result, info: v.info })) };
}

// Jeremy (2026-10-15): a copy that fails the check still goes to the user for review, with the check's findings shown
// as "we noticed" items, and they may keep it. Only a page we couldn't copy at all ends the job (an inner page like
// that is left out instead).
const HARD = ['not-supported', 'not-squarespace', 'page-unreachable', 'password-protected', 'job-error', 'copy-did-not-load'];
const isHard = (v) => v.result === 'fail' && (v.reasons || []).some((r) => HARD.includes(r.code));
let verdict;
try {
  verdict = await checkUrl(pages[0]);
  if (!verdict) for (const p of pages.slice(1)) { const v = await forPage(p, () => checkUrl(p)); if (v) drop(p, v.reasons[0].code + ': ' + (v.reasons[0].detail || '')); }
  // A refinement: each confirmed issue gets a targeted, untried fix first (fix-menu.mjs, ai-pins.mjs; with AI on, a model
  // picks among several and reads the person's own pins); capture and the quality check then read the picks from the
  // same pins file.
  if (!verdict && REFINING) for (const p of pages) await forPage(p, async () => {
    if (!loadPins().length) return;
    const base = process.env.PRESERVE_VIEW_BASE ? process.env.PRESERVE_VIEW_BASE + (p.path ? '/' + p.path : '') : '';
    const picked = await step('read-pins', () => triagePins(loadPins(), { liveUrl: p.url, preserveBase: base, dir: path.join(p.siteDir, 'pin-evidence') }));
    p.pins = path.join(p.siteDir, 'pins-picked.json');
    fs.writeFileSync(p.pins, JSON.stringify(picked, null, 1));
    (job.pinPicks ||= []).push(...picked.filter((x) => x.ai).map((x) => ({ block_id: x.block_id, ...(p.path ? { page: p.path } : {}), ...x.ai })));
  });
  if (!verdict) {
    for (const p of [...pages]) {
      try { await forPage(p, () => pageTask(p)); }
      catch (e) { if (p.path === '') throw e; drop(p, e.message); }
    }
    await finish();
    // A pin whose own fix was checked against the live page and kept counts as fixed (pins.mjs).
    for (const p of pages) { const mine = job.pinFixes.filter((x) => (x.page || '') === p.path); if (p.verdict.info?.pins && mine.length) p.verdict.info.pins = trustCheckedFixes(p.verdict.info.pins, mine); if (p.verdict.info?.pins) p.verdict.info.pins = pressesNeedAFix(p.verdict.info.pins, mine); }
    for (const p of pages) await forPage(p, async () => {
      // The AI looks at each suspected issue before the person does: false alarms out, real ones in plain words (ai-vet.mjs).
      if (p.verdict.reasons?.some((r) => r.spots?.length)) {
        const srv = await serve(path.dirname(p.stage));
        try { p.verdict = await step('vet-findings', () => vetFindings(p.verdict, { liveUrl: p.url, copyBase: `http://127.0.0.1:${srv.address().port}/${path.basename(p.stage)}`, dir: path.join(p.siteDir, 'vet-evidence') })); }
        catch (e) { log('vetting skipped', String(e.message).slice(0, 200)); }
        finally { srv.close(); }
      }
      // Before the person's first look, what the check found gets refinement's own fix, page-wide findings too
      // (autofix.mjs, Part C, Jeremy 2026-12-07, widened 2026-12-15). Fixed ones never reach review; the rest show as usual.
      // On a refinement too (2026-12-26): what the check finds on the new copy away from the person's pins gets the same
      // try, so a new issue is not shown to them untried. Blocks with a pin had their own fix step and are left out.
      // PRESERVE_OFF=autoFixRefining
      if ((!REFINING || !ruleOff('autoFixRefining')) && autoFixOn() && p.verdict.reasons?.length) {
        const pinned = REFINING ? loadPins().map((x) => x?.block_id) : [];
        try { p.verdict = await step('auto-fix', () => autoFix(p.verdict, { liveUrl: p.url, copyDir: p.stage, dir: path.join(p.siteDir, 'auto-fix'), log, savedPages: pages.map((q) => q.url), pinned })); }
        catch (e) { log('auto-fix skipped', String(e.message).slice(0, 200)); }
      }
    });
    for (const p of pages.slice(1)) if (isHard(p.verdict)) drop(p, p.verdict.reasons.filter((r) => HARD.includes(r.code)).map((r) => r.code).join(', '));
    // Links between the pages that made it into the copy, last, so none points at a page that was left out. They only
    // change where a link goes, never how the page looks, so the check's verdict stands.
    if (pages.length > 1) await step('link-pages', () => run('node', ['link-pages.mjs', writePagesFile()], 5 * 60e3));
    // A fix just made on one page may have rewritten a file another page shares.
    if (pages.length > 1) job.sharedFiles = shareFiles(pages);
    verdict = mergeVerdicts(pages.map((p) => p.verdict));
  }
} catch (e) {
  verdict = { result: 'fail', reasons: [{ code: 'job-error', detail: String(e.message).slice(0, 500) }], notes: [], warnings: [] };
}

job.verdict = verdict;
job.finishedAt = new Date().toISOString();
job.minutes = +((Date.parse(job.finishedAt) - Date.parse(job.startedAt)) / 60e3).toFixed(1);
const hard = verdict.result === 'fail' && verdict.reasons.some((r) => HARD.includes(r.code));
if (verdict.result === 'fail') fs.appendFileSync(path.join(WORK, 'gaps.jsonl'), JSON.stringify({ at: new Date().toISOString(), id, url, reasons: verdict.reasons }) + '\n');
if (hard) {
  job.state = 'failed';
  job.message = "This site contains elements our system can't process yet. We've logged the gap and will be in touch when we can handle this site.";
} else {
  fs.rmSync(path.join(OUT, id), { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.cpSync(stage, path.join(OUT, id), { recursive: true });
  // Inner pages go beside it, one folder each; job.pages says which folder is which page (the runner uploads them).
  fs.rmSync(path.join(OUT, `${id}.pages`), { recursive: true, force: true });
  job.pages = pages.map((p, i) => {
    const dir = i === 0 ? path.join(OUT, id) : path.join(OUT, `${id}.pages`, String(i));
    if (i > 0) fs.cpSync(p.stage, dir, { recursive: true });
    return { path: p.path, url: p.url, dir, result: p.verdict?.result ?? null };
  });
  // Ready for the user's review; "needs-review" carries the check's findings for the review screen.
  job.state = verdict.result === 'fail' ? 'needs-review' : 'ready';
  job.findings = verdict.reasons;
  job.copyDir = path.join(OUT, id);
  if (verdict.notes.length) job.message = 'Your copy is ready. ' + verdict.notes.map((n) => n.text).join(' ');
  const project = opt('--publish');
  if (project) {
    try {
      await step('publish', () => run('node', ['publish.mjs', OUT, project], 15 * 60e3));
      job.links = { full: `https://${project}.pages.dev/${id}/`, embedDemo: `https://${project}.pages.dev/${id}/embed-demo` };
    } catch (e) { job.state = 'publish-failed'; job.publishError = String(e.message); }
  }
}
job.step = null;
save();
log(job.state, verdict.result, JSON.stringify(verdict.reasons || []).slice(0, 300));
process.exit(job.state === 'ready' ? 0 : job.state === 'needs-review' ? 2 : 1);
