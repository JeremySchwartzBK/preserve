// A list of links whose headings slide over as each is hovered, beside a picture of that project which stays until
// another link is hovered (AvroKO's Selected Work, Webflow interactions). The pointer leaving puts the heading back
// but not the picture, so every link was left out as "hover that does not undo", and in the copy no heading moved
// (Jeremy's review, 2026-12-23). A hover whose own part goes back is kept; with the switch off, as before.
// Usage: node test-acts-hover-own-undone.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = process.env.PRESERVE_PLATFORM || 'any';
const names = ['Food & Beverage', 'Hospitality', 'Residential', 'Workplace'];
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:28px serif;background:#d8cfbd}
.wrap{display:flex;gap:40px;margin:200px 20px}.list{width:600px}.hw{display:block;padding:14px 0;color:#222;text-decoration:none}.hw h3{margin:0;font-weight:400}
.side{position:absolute;left:700px;top:200px;width:400px;height:300px;opacity:0}.side.on{opacity:1}</style></head>
<body><div class="wrap"><div class="list">${names.map((n, i) => `<a class="hw" href="/work/${i}"><h3>${n}</h3></a>`).join('')}</div>
${names.map((n, i) => `<div class="side${i ? '' : ' on'}" style="background:hsl(${i * 80},50%,45%)"></div>`).join('')}</div><div style="height:1200px"></div>
<script>var S=[].slice.call(document.querySelectorAll('.side'));[].forEach.call(document.querySelectorAll('.hw'),function(a,i){var h=a.querySelector('h3'),x=0,goal=0,raf=0;
function run(){x+=(goal-x)*0.25;if(Math.abs(goal-x)<0.2)x=goal;h.style.transform='translate3d('+x.toFixed(2)+'px,0,0)';if(x!==goal)raf=requestAnimationFrame(run);else raf=0}
a.addEventListener('mouseenter',function(){goal=29;if(!raf)run();S.forEach(function(s,j){s.classList.toggle('on',j===i)})});
a.addEventListener('mouseleave',function(){goal=0;if(!raf)run()})});</script></body></html>`;

const browser = await launch();
const run = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  await ctx.close();
  return rec;
};
try {
  const rec = await run();
  const kept = (rec.states || []).filter((s) => s.k === 'h' && /hw/.test(s.what)).length;
  assert.ok(kept >= 3, 'the links\' hovers are kept: ' + JSON.stringify({ kept, skipped: rec.skipped }));
  process.env.PRESERVE_OFF = 'hoverOwnUndone';
  const off = await run();
  delete process.env.PRESERVE_OFF;
  const keptOff = (off.states || []).filter((s) => s.k === 'h' && /hw/.test(s.what)).length;
  assert.ok(keptOff < kept, 'switch off: left out as before: ' + JSON.stringify({ keptOff, skipped: off.skipped }));
} finally { await browser.close(); }
console.log('acts-hover-own-undone: ok');
