// A press that only adds to the page where it stands, making it taller, is kept one way: a "Load more" under a list
// (Bridgewater's news, Boom Supersonic's "+ 22 more", custom-built sites, round 3, 2026-12-23) has no way back, and
// was left out as "opens over the page and does not close", so it did nothing in the copy. One that opens a layer
// over the page and can't be closed is still left out. So is one that opens a list already in the page that it names
// (aria-controls) and says is open (Boom's "+ 22 more" shows roles there all along but hidden; round 4).
// Usage: node test-acts-load-more.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.list{position:relative}.item{height:120px;margin:8px;background:#ddd}
.sheet{position:fixed;inset:0;background:#123;color:#fff}.gap{height:200px}</style></head>
<body><div class="gap"></div><div class="list"><div class="item">One</div><div class="item">Two</div></div>
<button class="more">Load more</button><div class="gap"></div><button class="rest" aria-expanded="false" aria-controls="groups">+ 22 more</button><div id="groups" hidden><div class="item">Role A</div><div class="item">Role B</div></div><div class="gap"></div><button class="trap">Open sheet</button><div class="gap"></div>
<script>document.querySelector('.more').addEventListener('click', function () {
  var l = document.querySelector('.list'); for (var i = 0; i < 3; i++) { var d = document.createElement('div'); d.className = 'item'; d.textContent = 'More ' + i; l.appendChild(d); }
});
document.querySelector('.rest').addEventListener('click', function () { this.setAttribute('aria-expanded', 'true'); document.getElementById('groups').hidden = false; });
document.querySelector('.trap').addEventListener('click', function () {
  if (document.querySelector('.sheet')) return; var s = document.createElement('div'); s.className = 'sheet';
  for (var i = 0; i < 20; i++) { var p = document.createElement('p'); p.textContent = 'Sheet line ' + i; s.appendChild(p); } document.body.appendChild(s);
});</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  const more = (rec.states || []).find((s) => /more/.test(s.what)), trap = (rec.states || []).find((s) => /trap/.test(s.what));
  assert.ok(more && more.u.grow && more.added === 3, 'the load-more press is kept one way, with what it adds: ' + JSON.stringify(rec).slice(0, 400));
  const rest = (rec.states || []).find((s) => /rest/.test(s.what));
  assert.ok(rest && rest.u.grow, 'a press that opens the list it names, there all along but hidden, is kept one way too: ' + JSON.stringify(rec.skipped));
  assert.ok(!trap, 'the sheet that opens over the page and does not close is still left out');
} finally { await browser.close(); }
console.log('acts-load-more: ok');
