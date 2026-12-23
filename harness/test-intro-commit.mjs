// An opening a motion library plays: it runs an animation, writes the end look on the part and takes the animation
// away, and meanwhile steps the part's colour. Hadrian's opening words and lines were held as "cut short" and
// "restyled again", so not one of them was kept and the copy opened with everything simply there (custom-built sites,
// round 2, 2026-12-22). A part that is restyled to another look once it has settled still steps on its own and is
// not kept. Usage: node test-intro-commit.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0;font:30px sans-serif}span{display:inline-block}</style>
<h1><span id="a" style="opacity:0;transform:translateY(50%)">Hel</span><span id="b" style="opacity:0;transform:translateY(50%)">lo</span></h1>
<p id="s" style="opacity:0">Steps on its own</p>
<script>
['a','b'].forEach(function(id,i){var e=document.getElementById(id),k=0,c=setInterval(function(){e.style.color=k++%2?'rgb(243,160,0)':'rgb(0,0,0)';if(k>12)clearInterval(c)},40);
  var an=e.animate([{opacity:0,transform:'translateY(50%)'},{opacity:1,transform:'none'}],{duration:600,delay:200+100*i,easing:'ease-out',fill:'forwards'});
  an.finished.then(function(){an.commitStyles();an.cancel()})});
var s=document.getElementById('s'),as=s.animate([{opacity:0},{opacity:1}],{duration:400,delay:100});as.finished.then(function(){s.style.opacity='1';setTimeout(function(){s.style.opacity='0.3'},900)});
</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await markIntros(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
  assert.ok(got.includes('a') && got.includes('b'), `the words' opening is kept (${got})`);
  assert.ok(!got.includes('s'), `a part restyled to another look once settled is not (${got})`);
  console.log('intro commit: ok');
} finally { await browser.close(); srv.close(); }
