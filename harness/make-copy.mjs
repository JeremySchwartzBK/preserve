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
//   --no-own-css  (or PRESERVE_OWN_CSS=0) keep Squarespace's stylesheets instead of our own (own-css.mjs). Our own is
//              the default for new copies since Jeremy's go-ahead 2026-10-19; turning it off is the rollback.
// Exit code: 0 copy ready (pass or ship-with-note), 2 ready but the check found problems (needs-review), 1 couldn't copy.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve } from './gate.mjs';
import { runCapped } from './capped.mjs';
import { stripOff } from './rules.mjs';
import { loadPins, loadAllPins, trustCheckedFixes } from './pins.mjs';
import { triagePins } from './ai-pins.mjs';
import { vetFindings } from './ai-vet.mjs';
import { autoFix, autoFixOn } from './autofix.mjs';
import { fixPins, keepFixes } from './fix-pins.mjs';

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

const CHECK_CAP_MIN = +process.env.PRESERVE_CHECK_CAP_MIN || 45;
function run(cmd, argv, timeoutMs) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error(`${path.basename(argv[0])} timed out after ${timeoutMs / 1000}s`)); }, timeoutMs);
    p.on('close', (code) => { clearTimeout(t); code === 0 ? resolve(out) : reject(new Error(`${path.basename(argv[0])} exited ${code}: ${(err || out).trim().split('\n').slice(-3).join(' | ').slice(0, 400)}`)); });
  });
}
async function step(name, fn) {
  job.step = name; save(); log(name);
  const t0 = Date.now();
  try { const r = await fn(); job.steps.push({ name, s: Math.round((Date.now() - t0) / 1000) }); return r; }
  catch (e) { job.steps.push({ name, s: Math.round((Date.now() - t0) / 1000), error: String(e.message).slice(0, 500) }); throw e; }
}

// The copy is a set of pages (design A5). Each page is captured, built and exported on its own (pageTask, which could
// run in parallel); the finishing steps then run once over all of them (finish). Today a copy is one page, the
// submitted one, so this is the same steps in the same order as before.
const pages = [{ path: '', url, siteDir, stage }];
job.pages = pages.map((p) => ({ path: p.path, url: p.url }));

// 1. Is this a page we can copy at all? A reason not to is returned as a failed verdict. Which platforms we cover is a
// list (Jeremy, 2026-11-24: the check and its wording name no platform, so more can be added): Squarespace today.
// platform/host/src/page-check.js runs the same test the moment the address is submitted; keep the two in step.
const PLATFORM_SIGNS = {
  squarespace: /<!-- This is Squarespace\. -->|static1\.squarespace\.com|assets\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/i,
  shopify: /cdn\.shopify\.com|Shopify\.theme|shopify-features/i,
};
// Prototype (not for production): PRESERVE_PLATFORMS=shopify adds Shopify to the covered list.
const COVERED = ['squarespace', ...(process.env.PRESERVE_PLATFORMS || '').split(',').filter((x) => PLATFORM_SIGNS[x])];
async function checkUrl(p) {
  const pre = await step('check-url', async () => {
    const r = await fetch(p.url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36' }, signal: AbortSignal.timeout(30000) });
    const html = await r.text();
    const seen = Object.keys(PLATFORM_SIGNS).filter((k) => PLATFORM_SIGNS[k].test(html));
    return { status: r.status, finalUrl: r.url, seen, platform: COVERED.find((k) => seen.includes(k)) || null, passwordPage: /sqs-slide-container|squarespace-locked|lock-screen|password-page/i.test(html) && !/<main|<article/i.test(html) };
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
  await step('capture-and-build', () => run('node', ['capbuild.mjs', path.basename(p.siteDir), p.url, WORK], 20 * 60e3));
  fs.rmSync(p.stage, { recursive: true, force: true });
  p.exportReport = await step('export', async () => { const o = await run('node', ['export-static.mjs', p.siteDir, path.basename(p.stage), path.dirname(p.stage)], 15 * 60e3); const r = JSON.parse(o.slice(o.indexOf('{'))); fs.writeFileSync(path.join(p.siteDir, 'export-report.json'), JSON.stringify(r, null, 1)); return r; });
  // Our own stylesheet in place of Squarespace's: what each element displays, no Squarespace code or naming.
  if (OWN_CSS) p.ownCssReport = await step('own-stylesheet', async () => { const o = await run('node', ['own-css.mjs', p.stage], 20 * 60e3); const r = JSON.parse(o.slice(o.indexOf('{'))); fs.writeFileSync(path.join(p.siteDir, 'own-css-report.json'), JSON.stringify(r, null, 1)); return r; });
}

// 5-6. Once per copy: links between pages, shrink fonts to the characters any page uses, strip Squarespace leftovers,
// hide from search, replace contact details; then the quality check of each page (pass, ship with a note, or fail).
async function finish() {
  if (pages.length > 1) await step('link-pages', () => run('node', ['link-pages.mjs', writePagesFile()], 5 * 60e3));
  for (const p of pages) {
    await step('subset-fonts', () => run('python3', ['subset-fonts.py', p.stage], 10 * 60e3));
    p.scrub = await step('scrub', () => run('python3', ['scrub.py', p.stage, p.url], 5 * 60e3));
    fs.writeFileSync(path.join(p.siteDir, 'scrub-output.txt'), p.scrub);
    // Same on every load: owner code that isn't gets frozen (steady.mjs).
    p.steadyReport = await step('steady', async () => { const o = await run('node', ['steady.mjs', p.stage, p.siteDir], 10 * 60e3); const r = JSON.parse(o.slice(o.indexOf('{'))); fs.writeFileSync(path.join(p.siteDir, 'steady-report.json'), JSON.stringify(r, null, 1)); return r; });
  }
  // Refinement writes its own fix for each of the person's pins (fix-pins.mjs, Jeremy 2026-12-02), on the finished copy,
  // before the check, so this round's check judges the copy with the fix in it.
  // Fixes the person already confirmed in an earlier round go back in first, as they were (fix-pins.mjs keepFixes).
  if (KEPT && fs.existsSync(KEPT)) {
    let kept = []; try { kept = JSON.parse(fs.readFileSync(KEPT, 'utf8')) || []; } catch {}
    for (const p of pages) job.keptFixes = await step('kept-fixes', () => keepFixes(kept, { copyDir: p.stage, log }));
  }
  if (loadAllPins().length) {
    for (const p of pages) {
      const fixed = await step('fix-pins', () => fixPins(loadAllPins(), { liveUrl: p.url, copyDir: p.stage, dir: path.join(p.siteDir, 'pin-fix'), log }));
      job.pinFixes = fixed.filter((x) => x.fixed).map((x) => ({ block_id: x.block_id, at: x.at, fix: x.fix || null, fixed: x.fixed }));
    }
  }
  const verdicts = [];
  // The check runs as its own process with a time cap, like every other step: a check that hangs is stopped, browsers
  // and all, and the job fails saying so instead of holding its runner (the usual check takes 15 to 20 minutes).
  for (const p of pages) verdicts.push(p.verdict = await step('quality-check', async () => {
    // Scripts of ours switched off for this job (PRESERVE_OFF, rules.mjs) leave the copy before it is checked.
    if (process.env.PRESERVE_OFF) for (const f of ['desktop.html', 'mobile.html']) { const file = path.join(p.stage, f); if (fs.existsSync(file)) fs.writeFileSync(file, stripOff(fs.readFileSync(file, 'utf8'))); }
    const args = path.join(p.siteDir, 'check-job.json');
    fs.writeFileSync(args, JSON.stringify({ id: path.basename(p.stage), url: p.url, siteDir: p.siteDir, copyDir: p.stage, exportReport: p.exportReport, scrubOutput: p.scrub, ownCssReport: p.ownCssReport, steadyReport: p.steadyReport }));
    fs.rmSync(path.join(p.siteDir, 'verdict.json'), { force: true });
    await runCapped('node', ['gate.mjs', '--job', args], CHECK_CAP_MIN * 60e3, { cwd: HERE, label: 'quality-check' });
    return JSON.parse(fs.readFileSync(path.join(p.siteDir, 'verdict.json'), 'utf8'));
  }));
  return mergeVerdicts(verdicts);
}
const writePagesFile = () => { const f = path.join(WORK, `${id}.pages.json`); fs.writeFileSync(f, JSON.stringify(pages.map((p) => ({ path: p.path, source_url: p.url, dir: p.stage })))); return f; };
// The copy's verdict is its worst page's; findings keep which page they're on once there is more than one.
function mergeVerdicts(vs) {
  if (vs.length === 1) return vs[0];
  const order = ['pass', 'ship-with-note', 'fail'];
  const tag = (list, i) => (list || []).map((x) => ({ ...x, page: pages[i].path }));
  return { result: vs.map((v) => v.result).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0], reasons: vs.flatMap((v, i) => tag(v.reasons, i)), notes: vs.flatMap((v, i) => tag(v.notes, i)), warnings: vs.flatMap((v, i) => tag(v.warnings, i)), pages: vs.map((v, i) => ({ path: pages[i].path, result: v.result, info: v.info })) };
}

let verdict;
try {
  for (const p of pages) { verdict = await checkUrl(p); if (verdict) break; }
  // A refinement: each confirmed issue gets a targeted, untried fix first (fix-menu.mjs, ai-pins.mjs; with AI on, a model
  // picks among several and reads the person's own pins); capture and the quality check then read the picks from the
  // same pins file.
  if (!verdict && loadPins().length) {
    const picked = await step('read-pins', () => triagePins(loadPins(), { liveUrl: url, preserveBase: process.env.PRESERVE_VIEW_BASE || '', dir: path.join(siteDir, 'pin-evidence') }));
    const f = path.join(siteDir, 'pins-picked.json');
    fs.writeFileSync(f, JSON.stringify(picked, null, 1));
    process.env.PRESERVE_PINS = f;
    job.pinPicks = picked.filter((p) => p.ai).map((p) => ({ block_id: p.block_id, ...p.ai }));
  }
  if (!verdict) {
    for (const p of pages) await pageTask(p);
    verdict = await finish();
    // A pin whose own fix was checked against the live page and kept counts as fixed (pins.mjs).
    if (verdict.info?.pins && job.pinFixes?.length) verdict.info.pins = trustCheckedFixes(verdict.info.pins, job.pinFixes);
    // The AI looks at each suspected issue before the person does: false alarms out, real ones in plain words (ai-vet.mjs).
    if (pages.length === 1 && verdict.reasons?.some((r) => r.spots?.length)) {
      const srv = await serve(path.dirname(pages[0].stage));
      try { verdict = await step('vet-findings', () => vetFindings(verdict, { liveUrl: pages[0].url, copyBase: `http://127.0.0.1:${srv.address().port}/${path.basename(pages[0].stage)}`, dir: path.join(pages[0].siteDir, 'vet-evidence') })); }
      catch (e) { log('vetting skipped', String(e.message).slice(0, 200)); }
      finally { srv.close(); }
    }
    // Before the person's first look, findings the check is almost always right about get refinement's own fix
    // (autofix.mjs, Part C, Jeremy 2026-12-07). Fixed ones never reach review; the rest show as usual.
    if (pages.length === 1 && !loadAllPins().length && autoFixOn() && verdict.reasons?.some((r) => r.spots?.length)) {
      try { verdict = await step('auto-fix', () => autoFix(verdict, { liveUrl: pages[0].url, copyDir: pages[0].stage, dir: path.join(pages[0].siteDir, 'auto-fix'), log })); }
      catch (e) { log('auto-fix skipped', String(e.message).slice(0, 200)); }
    }
  }
} catch (e) {
  verdict = { result: 'fail', reasons: [{ code: 'job-error', detail: String(e.message).slice(0, 500) }], notes: [], warnings: [] };
}

job.verdict = verdict;
job.finishedAt = new Date().toISOString();
job.minutes = +((Date.parse(job.finishedAt) - Date.parse(job.startedAt)) / 60e3).toFixed(1);
// Jeremy (2026-10-15): a copy that fails the check still goes to the user for review, with the check's findings shown
// as "we noticed" items, and they may keep it. Only a page we couldn't copy at all ends the job.
const HARD = ['not-supported', 'not-squarespace', 'page-unreachable', 'password-protected', 'job-error', 'copy-did-not-load'];
const hard = verdict.result === 'fail' && verdict.reasons.some((r) => HARD.includes(r.code));
if (verdict.result === 'fail') fs.appendFileSync(path.join(WORK, 'gaps.jsonl'), JSON.stringify({ at: new Date().toISOString(), id, url, reasons: verdict.reasons }) + '\n');
if (hard) {
  job.state = 'failed';
  job.message = "This site contains elements our system can't process yet. We've logged the gap and will be in touch when we can handle this site.";
} else {
  fs.rmSync(path.join(OUT, id), { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.cpSync(stage, path.join(OUT, id), { recursive: true });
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
