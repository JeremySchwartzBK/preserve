// A silent film the page built again after it was seen playing, and built without its file (Altos Labs' hero film:
// the page comes from the server with an empty <source>, its own script gives it its address once, and the film the
// framework built afresh while we pressed the page's controls had none; the copy's first screen stood empty on some
// loads, custom-built sites, rounds 6 and 7, 2026-12-24). It now gets the address of the one it replaced, which was
// seen playing under the same name and class. A film that never had a file and replaced none stays as it is.
// PRESERVE_OFF=playedSrcRefill. Usage: node test-capture-film-refill.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { visitSilentVideos, settleHoverVideos } = await import('./capture.mjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-refill-')), file = path.join(tmp, 'v.webm');
const PAGE = `<!doctype html><body>
<video id="hero" class="hero cover" muted autoplay loop playsinline style="display:block;width:160px;height:90px"><source type="video/webm"></video>
<video id="other" class="spare" muted autoplay loop playsinline style="display:block;width:160px;height:90px"><source type="video/webm"></video>
<script>document.querySelector('#hero source').src='/v.webm';document.getElementById('hero').load();</script></body>`;
const browser = await launch();
try {
  { const rec = await browser.newPage();
    const b64 = await rec.evaluate(() => new Promise((done) => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); let n = 0;
      const t = setInterval(() => { x.fillStyle = `hsl(${(n += 20) % 360} 70% 50%)`; x.fillRect(0, 0, 160, 90); }, 50);
      const r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { clearInterval(t); const f = new FileReader(); f.onload = () => done(f.result.split(',')[1]); f.readAsDataURL(new Blob(parts, { type: 'video/webm' })); };
      r.start(); setTimeout(() => r.stop(), 1500); }));
    fs.writeFileSync(file, Buffer.from(b64, 'base64')); await rec.close(); }
  const run = async () => {
    const page = await browser.newPage();
    await page.route('https://site.test/**', (r) => (r.request().url().endsWith('.webm') ? r.fulfill({ contentType: 'video/webm', body: fs.readFileSync(file) }) : r.fulfill({ contentType: 'text/html', body: PAGE })));
    await page.goto('https://site.test/'); await sleep(1500);
    await visitSilentVideos(page);
    // The framework builds the hero again as the server drew it: the same name and class, an empty <source>.
    await page.evaluate(() => { const a = document.getElementById('hero'), n = document.createElement('video'); for (const at of a.attributes) n.setAttribute(at.name, at.value); const s = document.createElement('source'); s.type = 'video/webm'; n.append(s); a.replaceWith(n); });
    const off = (process.env.PRESERVE_OFF || '').split(',');
    await page.evaluate(settleHoverVideos, [!off.includes('playedSrcKept'), !off.includes('playedSrcRefill')]);   // as capture.mjs calls it
    const r = await page.evaluate(() => Object.fromEntries(['hero', 'other'].map((id) => [id, document.querySelector('#' + id + ' source').getAttribute('src') || ''])));
    await page.close(); return r;
  };
  assert.deepEqual(await run(), { hero: 'https://site.test/v.webm', other: '' }, 'the rebuilt hero gets the file of the one it replaced; the film that never had one stays empty');
  process.env.PRESERVE_OFF = 'playedSrcRefill';
  assert.deepEqual(await run(), { hero: '', other: '' }, 'with the switch off the rebuilt hero stays empty, as before (the test sees what it means to)');
  console.log('film refill: ok');
} finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
