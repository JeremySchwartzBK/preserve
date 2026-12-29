// Navigation that follows the scroll and links that glide (ilovecreatives, manual review 2026-12-03): a column of dots
// whose current one follows the section at the top of the window, a colour that follows the section behind the middle
// of the window, and clicks that glide. Captured (capture.mjs scrollSpy), the site's script dropped, our stand-ins
// (build.mjs SPY_SCRIPT, GLIDE_SCRIPT) put in, and the copy compared with the original at another window width,
// where the sections are taller. Also: a picture a hover rule names is fetched (stateImages), and past the hover cap a
// rule for one block outranks a colour change shared by many links (own-css-engine.js hoverTargets).
// Usage: node test-scroll-spy.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollSpy, stateImages } from './capture.mjs';
import { SPY_SCRIPT, GLIDE_SCRIPT } from './build.mjs';

const body = `<nav id="dots" class="nav dark">${[0, 1, 2, 3, 4].map((i) => `<a href="#s${i}" class="dot${i ? '' : ' on'}"></a>`).join('')}</nav>
${[0, 1, 2, 3, 4].map((i) => `<section id="s${i}" class="${i % 2 ? 'light' : 'dark'}" style="height:${[90, 60, 120, 80, 100][i]}vw"></section>`).join('')}`;
const style = `<style>body{margin:0}.nav{position:fixed;left:10px;top:40%}.dot{display:block;width:10px;height:10px;margin:6px;border-radius:5px;background:#888}
.dot.on{background:#000}.nav.dark .dot.on{background:#fff}section.dark{background:#222}section.light{background:#eee}</style>`;
const site = `<script>var S=[].slice.call(document.querySelectorAll('section')),D=[].slice.call(document.querySelectorAll('.dot')),N=document.getElementById('dots');
function f(){var k=0,m=0;S.forEach(function(s,i){var t=s.getBoundingClientRect().top;if(t<=1)k=i;if(t<=innerHeight/2)m=i});
D.forEach(function(d,i){d.classList.toggle('on',i===k)});N.classList.toggle('dark',S[m].classList.contains('dark'))}
addEventListener('scroll',f);f();
D.forEach(function(d){d.addEventListener('click',function(e){e.preventDefault();var t=document.querySelector(d.getAttribute('href'));scrollTo({top:t.getBoundingClientRect().top+scrollY,behavior:'smooth'})})})</script>`;

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const pages = {};
const srv = http.createServer((req, res) => {
  if (req.url === '/s/card.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(png); }
  const h = pages[req.url]; if (!h) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end(h);
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const base = `http://127.0.0.1:${srv.address().port}`;
pages['/live'] = `<!doctype html>${style}<style>#b1:hover::before{content:'';background:url('/s/card.png')}</style>${body}${site}`;

const browser = await launch();
const live = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await live.goto(base + '/live');
const got = await scrollSpy(live);
assert.ok(got.kept >= 6, `the nav and every dot are marked (${JSON.stringify(got)})`);
assert.ok(got.glide, 'the links are seen to glide');
const marked = await live.evaluate(() => document.documentElement.outerHTML);

// The page as a copy has it: the site's script gone, our stand-ins in.
pages['/copy'] = '<!doctype html>' + marked.replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', SPY_SCRIPT + GLIDE_SCRIPT + '</body>');
const read = (p) => p.evaluate(() => [[...document.querySelectorAll('.dot')].findIndex((d) => d.classList.contains('on')), document.getElementById('dots').classList.contains('dark')]);
for (const w of [1200, 900]) {
  const a = await browser.newPage({ viewport: { width: w, height: 800 } }), b = await browser.newPage({ viewport: { width: w, height: 800 } });
  await a.goto(base + '/live'); await b.goto(base + '/copy');
  const H = await a.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const tops = await a.evaluate(() => [...document.querySelectorAll('section')].map((s) => s.offsetTop));
  // Points well clear of each switch (a switch is placed to within a sixth of a window).
  const ys = [0, ...tops.slice(1).flatMap((t) => [t - 220, t + 220, t - 400 - 220, t - 400 + 220])].filter((y) => y >= 0 && y <= H);
  for (const y of ys) {
    for (const p of [a, b]) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(120); }
    assert.deepEqual(await read(b), await read(a), `width ${w}, scrolled to ${y}: the copy's current dot and colour match the live page`);
  }
  // A click glides in the copy too.
  await b.evaluate(() => scrollTo(0, 0)); await b.waitForTimeout(100);
  const trace = await b.evaluate(async () => { const ys = []; let go = true; const f = () => { ys.push(scrollY); if (go) requestAnimationFrame(f); }; requestAnimationFrame(f); document.querySelector('a[href="#s3"]').click(); await new Promise((r) => setTimeout(r, 1500)); go = false; return { ys, end: scrollY, want: document.getElementById('s3').offsetTop, hash: location.hash }; });
  assert.ok(Math.abs(trace.end - trace.want) < 3, `width ${w}: the click lands on its section (${trace.end} vs ${trace.want})`);
  assert.ok(trace.ys.filter((y) => y > 2 && y < trace.end - 2).length >= 3, `width ${w}: and glides there rather than jumping`);
  assert.equal(trace.hash, '#s3');
  await a.close(); await b.close();
}

// Pictures an owner's script fades and slides up as they come into the window, measured as drawn: coming back up the
// name goes later than it came, by the slide. They were set aside as not tied to the scroll and stayed hidden in the
// copy (60-site test, 2026-12-29). A part whose name says which way the page is going is still left out.
pages['/slides'] = `<!doctype html><style>body{margin:0}.pic{width:300px;height:200px;margin:500px 0 0;background:#c63;opacity:0;transform:translateY(70px)}.pic.animate{opacity:1;transform:none}#way{height:20px;margin-top:600px}</style>
<div class="pic"></div><div class="pic"></div><div class="pic"></div><div class="pic"></div><div id="way" class="way"></div><div style="height:900px"></div>
<script>var last=0;function f(){document.querySelectorAll('.pic').forEach(function(p){var r=p.getBoundingClientRect();p.classList.toggle('animate',r.top<innerHeight&&r.bottom>0)});if(scrollY!==last){document.getElementById('way').classList.toggle('going-down',scrollY>last);last=scrollY}}addEventListener('scroll',f);f()</script>`;
const spied = async (off) => { process.env.PRESERVE_OFF = off; const p = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await p.goto(base + '/slides'); await scrollSpy(p); const r = await p.evaluate(() => [document.querySelectorAll('.pic[data-pv-spy]').length, document.getElementById('way').hasAttribute('data-pv-spy')]); await p.close(); delete process.env.PRESERVE_OFF; return r; };
const [on, off] = [await spied(''), await spied('spyEdgeLag')];
assert.deepEqual(on, [4, false], `every sliding picture is tied to the scroll, the direction's part is not: ${on}`);
assert.ok(off[0] < 4, `switched off, some are set aside: ${off}`);

// A picture only a hover rule names is fetched with the capture.
const manifest = {}, out = fs.mkdtempSync(path.join(os.tmpdir(), 'spy-'));
fs.mkdirSync(path.join(out, 'raw'));
const si = await stateImages(live, live.context().request, out, manifest);
assert.equal(si.fetched, 1, 'the hover-only picture is fetched');
assert.ok(manifest[base + '/s/card.png'], 'and kept under its address');

// Past the hover cap, a rule written for one block outranks one shared by many links.
const eng = await browser.newPage();
await eng.setContent(`<style>a:hover{color:red}#one:hover::before{content:'x'}</style>${Array.from({ length: 30 }, (_, i) => `<a href="#" data-pz="${i}">l${i}</a>`).join('')}<div id="one" data-pz="99">b</div>`);
await eng.addScriptTag({ content: fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8') });
const t = await eng.evaluate(() => window.__oc.hoverTargets(5));
assert.equal(t.total, 31);
assert.equal(t.list[0], 99, `the one-block hover comes first (${t.list})`);

await browser.close(); srv.close(); fs.rmSync(out, { recursive: true, force: true });
console.log('scroll-spy: ok');
