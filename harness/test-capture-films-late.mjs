// A row of product films where the site puts each film on the page as its card comes into view, with an "autoplay"
// that starts it there and then, and hides the card's large play button once the film is in. The capture brushes
// the cards past the window faster than a film loads, so the films arrive out of view and never start: they were
// saved as films the site holds still for good, under play buttons, where a visitor moving along the row sees each
// one start (Mini Mad Things' phone page, Shopify round 5, 2026-12-26). A film at an address no film had when the
// visitor arrived plays in the copy while it is in view, and its hidden button stays hidden; a film that was there
// from the start and held still stays held, and the button the site already hid then is not shown.
// Usage: node test-capture-films-late.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { noteFilmsAtRest, settleHoverVideos, markPlayButtons } = await import('./capture.mjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-late-')), file = path.join(tmp, 'v.webm');
const card = (id, film, bigHidden) => `<div class="card" id="${id}"><div class="media">${film}<button class="big" aria-label="Play media one" ${bigHidden ? 'style="display: none;"' : ''}>&#9654;</button></div><button class="small" aria-label="Play media">&#9654;</button></div>`;
const PAGE = `<!doctype html><body><div style="height:3000px"></div>
${card('first', '<video muted autoplay loop playsinline style="display:block;width:160px;height:90px"><source src="/v.webm" type="video/webm"></video>', true)}
${card('late', '', false)}<div style="height:2000px"></div>
<script>function hold(v){v.pause();v.addEventListener('play',function(){v.pause();v.currentTime=0})}hold(document.querySelector('#first video'));
window.arrive=function(){var m=document.querySelector('#late .media'),v=document.createElement('video');v.muted=true;v.setAttribute('muted','');v.setAttribute('autoplay','');v.loop=true;v.preload='auto';v.style.cssText='display:block;width:160px;height:90px';hold(v);v.src='/w.webm';m.insertBefore(v,m.firstChild);m.querySelector('.big').style.display='none';return new Promise(function(done){var t=setInterval(function(){if(v.readyState>=4){clearInterval(t);setTimeout(done,200)}},50);setTimeout(function(){clearInterval(t);done()},6000)})};</script></body>`;
const browser = await launch();
try {
  { const rec = await browser.newPage();
    const b64 = await rec.evaluate(() => new Promise((done) => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); let n = 0;
      const t = setInterval(() => { x.fillStyle = `hsl(${(n += 20) % 360} 70% 50%)`; x.fillRect(0, 0, 160, 90); }, 50);
      const r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { clearInterval(t); const f = new FileReader(); f.onload = () => done(f.result.split(',')[1]); f.readAsDataURL(new Blob(parts, { type: 'video/webm' })); };
      r.start(); setTimeout(() => r.stop(), 1500); }));
    fs.writeFileSync(file, Buffer.from(b64, 'base64')); await rec.close(); }
  const run = async (on) => {
    const page = await browser.newPage();
    await page.route('https://site.test/**', (r) => (r.request().url().endsWith('.webm') ? r.fulfill({ contentType: 'video/webm', body: fs.readFileSync(file) }) : r.fulfill({ contentType: 'text/html', body: PAGE })));
    await page.goto('https://site.test/'); await sleep(1500);
    if (on) await page.evaluate(noteFilmsAtRest);
    await page.evaluate(() => window.arrive());
    await page.evaluate(settleHoverVideos, [true, true, on]);   // as capture.mjs calls it
    await page.evaluate(markPlayButtons);
    const r = await page.evaluate(() => Object.fromEntries(['first', 'late'].map((id) => { const c = document.getElementById(id), v = c.querySelector('video'), big = c.querySelector('.big'), small = c.querySelector('.small');
      return [id, [v.hasAttribute('data-pv-vheld') ? 'held' : v.getAttribute('data-pv-vio') === 'w' ? 'in-view' : '?', 'big ' + (getComputedStyle(big).display === 'none' ? 'hidden' : 'shown'), 'small ' + (small.hasAttribute('data-pv-vplay') ? 'tied' : 'loose')].join(', ')]; })));
    await page.close(); return r;
  };
  assert.deepEqual(await run(true), { first: 'held, big hidden, small tied', late: 'in-view, big hidden, small tied' }, 'the film that arrived late plays in view; the one there from the start stays held; neither hidden button is shown');
  assert.deepEqual(await run(false), { first: 'held, big shown, small tied', late: 'held, big shown, small tied' }, 'with the rule off both are held under their large buttons');
  console.log('ok: a film that arrives after the visitor plays in view');
} finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
