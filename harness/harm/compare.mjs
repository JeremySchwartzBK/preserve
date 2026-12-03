// Compares two sets of finished copies (base vs new code), site by site. Identical files -> "same" with no browser.
// Otherwise full-page pictures at 1024 and 1440 (desktop) and 390 (phone), each diffed; a site that differs is shot a
// second time under the base code to tell real change from the page's own load-to-load noise.
// Run by harm.sh. Usage: node compare.mjs <harnessDir> <baseRoot> <newRoot> <outDir> [site,site]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const [H, A, B, OUT, only] = process.argv.slice(2);
const { launch, fullPageShot, sleep, FREEZE_ANIMATED_IMAGES } = await import(path.join(H, 'lib.mjs'));
const { serve } = await import(path.join(H, 'gate.mjs'));
const { diffPct } = await import(path.join(H, 'check.mjs'));
// Which of our scripts and markers differ between the two copies, so a change points at the rules behind it.
const { rulesRecord } = await import(path.join(H, 'rules.mjs')).catch(() => ({}));
function rulesChanged(a, b) {
  if (!rulesRecord) return [];
  const ra = rulesRecord('', a), rb = rulesRecord('', b), out = [];
  const say = (v) => (v == null ? 'none' : Array.isArray(v) ? v.join('+') : Object.entries(v).map(([k, n]) => `${k} ${n}`).join(', '));
  for (const kind of ['scripts', 'marks']) for (const k of [...new Set([...Object.keys(ra[kind]), ...Object.keys(rb[kind])])].sort())
    if (JSON.stringify(ra[kind][k]) !== JSON.stringify(rb[kind][k])) out.push(`${k}: ${say(ra[kind][k])} -> ${say(rb[kind][k])}`);
  return out;
}
fs.mkdirSync(OUT, { recursive: true });
const sites = (only ? only.split(',') : fs.readdirSync(B)).filter((s) => fs.existsSync(path.join(A, s, 'desktop.html')) && fs.existsSync(path.join(B, s, 'desktop.html')));
const hashDir = (d) => { const h = crypto.createHash('sha1'); const walk = (p) => { for (const f of fs.readdirSync(p).sort()) { const q = path.join(p, f); if (fs.statSync(q).isDirectory()) walk(q); else { h.update(path.relative(d, q)); h.update(fs.readFileSync(q)); } } }; walk(d); return h.digest('hex'); };
const SHOTS = [['desktop', 1024], ['desktop', 1440], ['mobile', 390]];
const browser = await launch();
async function shot(root, layout, w, file) {
  const srv = await serve(root);
  const ctx = await browser.newContext({ viewport: { width: w, height: layout === 'mobile' ? 844 : 900 }, ...(layout === 'mobile' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {}) });
  // A fixed clock, paused once the page has loaded, so scrolling text and slideshows run by script stand at the same
  // point in both copies (otherwise they read as changes: Minaa B.'s and Not Crispy Enough's marquees, 2026-12-02).
  await ctx.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  const page = await ctx.newPage();
  try {
    await page.goto(`http://127.0.0.1:${srv.address().port}/${layout}.html`, { waitUntil: 'load', timeout: 60000 });
    await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z')).catch(() => {});
    await sleep(1500);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 600) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(120); }
    await page.evaluate(() => scrollTo(0, 0)); await page.clock.runFor(1500).catch(() => {}); await sleep(800);
    await page.evaluate(FREEZE_ANIMATED_IMAGES).catch(() => {});
    await page.addStyleTag({ content: '*,*::before,*::after{animation-play-state:paused!important;caret-color:transparent!important}video{visibility:hidden!important}' });
    fs.writeFileSync(file, await fullPageShot(page));
  } finally { await ctx.close(); srv.close(); }
}
const results = [];
for (const s of sites) {
  const r = { site: s };
  if (hashDir(path.join(A, s)) === hashDir(path.join(B, s))) { r.same = true; results.push(r); console.log(s, 'same files'); continue; }
  r.files = [];
  for (const f of ['desktop.html', 'mobile.html']) if (fs.readFileSync(path.join(A, s, f), 'utf8') !== fs.readFileSync(path.join(B, s, f), 'utf8')) r.files.push(f);
  r.rules = rulesChanged(path.join(A, s), path.join(B, s));
  r.shots = [];
  for (const [layout, w] of SHOTS) {
    const fa = path.join(OUT, `${s}-${w}-a.png`), fb = path.join(OUT, `${s}-${w}-b.png`), fa2 = path.join(OUT, `${s}-${w}-a2.png`);
    try {
      await shot(path.join(A, s), layout, w, fa); await shot(path.join(B, s), layout, w, fb);
      const dd = await diffPct(fa, fb, null, [], 1, null, { shift: 0 }); const d = dd ? (Math.abs(dd.heightRatio - 1) > 0.005 ? Math.max(dd.pct, 100 * Math.abs(dd.heightRatio - 1)) : dd.pct) : 100;
      let noise = null;
      if (d > 0.5) { await shot(path.join(A, s), layout, w, fa2); const nn = await diffPct(fa, fa2, null, [], 1, null, { shift: 0 }); noise = nn ? nn.pct : 100; }
      r.shots.push({ layout, w, diff: d, noise });
      if (!(d > 0.5)) for (const f of [fa, fb]) fs.rmSync(f, { force: true });
    } catch (e) { r.shots.push({ layout, w, error: String(e).slice(0, 200) }); }
  }
  r.changed = r.shots.some((x) => x.diff > 0.5 && (x.noise == null || x.diff > x.noise * 2 + 0.5));
  results.push(r); console.log(s, JSON.stringify(r.shots.map((x) => x.error ? 'err' : `${x.w}:${x.diff?.toFixed(2)}${x.noise != null ? '/' + x.noise.toFixed(2) : ''}`)), r.changed ? 'CHANGED' : '');
  if (r.rules.length) console.log('   rules:', r.rules.join('; '));
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
await browser.close(); process.exit(0);
