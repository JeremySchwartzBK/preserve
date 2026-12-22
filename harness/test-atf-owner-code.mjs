// Code of the site owner's that a copy keeps sees the page's whole look before it runs, as it did on the live site.
// The first-screen pass made every stylesheet arrive late (first-screen rules are written into the page), so kept
// owner code that measures the page as it starts read parts with no size yet. A logo row's code took its row to be
// 0 wide and looped for good: the saved page never answered and the copy could not be made (advalo.no, Webflow round
// f3, 2026-12-22). Where a page keeps owner code the stylesheets now stay as the site had them; elsewhere, and with
// the rule off, they still arrive late.
// Usage: node test-atf-owner-code.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { optimizeFirstScreen } from './atf.mjs';
import { launch } from './lib.mjs';

// The row sits far below the first screen, so its rules are not among those written into the page.
const body = (owner) => `<body style="margin:0"><h1>First screen</h1><div style="height:3000px"></div>
<span class="row"><span class="item"></span><span class="item"></span><span class="item"></span></span>
<script${owner ? ' data-pv-owner="0"' : ' type="application/json"'}>${owner ? `{try{
var row=document.querySelector('.row'),w=row.offsetWidth;window.__rowWidth=w;
// As the site's code does: bring a position back into the row's width. With a width of 0 this never ends, so the
// test keeps a count and gives up, where the real page hung.
var pos=-5,n=0;while(pos<-w&&n<1000){pos+=w;n++}window.__spins=n;
}catch(e){}}` : '{}'}</script></body>`;
const html = (owner) => `<!doctype html><html><head><title>t</title><link rel="stylesheet" href="/frozen-opt/a.css"></head>${body(owner)}</html>`;
const css = 'h1{margin:0;font-size:40px}.row{display:flex;width:max-content}.item{display:block;width:210px;height:40px;flex:none}';

async function build(owner, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvatfo-')), v = path.join(dir, 'variants', 'frozen-opt');
  fs.mkdirSync(v, { recursive: true });
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(v, f), html(owner));
  fs.writeFileSync(path.join(v, 'a.css'), css);
  const srv = http.createServer((q, r) => {
    const f = path.join(dir, 'variants', decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    // The stylesheet comes a little after the page, as over a real connection.
    const send = () => { r.writeHead(200, { 'content-type': f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(fs.readFileSync(f)); };
    if (f.endsWith('.css')) setTimeout(send, 300); else send();
  }).listen(0);
  await new Promise((o) => srv.once('listening', o));
  const base = `http://127.0.0.1:${srv.address().port}`;
  if (env) {
    // The rule is read once when rules.mjs loads, so the "off" case runs in a process of its own.
    // (Not the waiting kind of call: this process serves the pages the other one loads.)
    await new Promise((ok, no) => execFile(process.execPath, ['-e', `import('./atf.mjs').then((m)=>m.optimizeFirstScreen(${JSON.stringify(base)},${JSON.stringify(dir)},'frozen-opt',{'desktop.html':['desktop'],'mobile.html':['mobile']})).then(()=>process.exit(0))`], { cwd: path.dirname(new URL(import.meta.url).pathname), env: { ...process.env, ...env } }, (e) => (e ? no(e) : ok())));
  } else await optimizeFirstScreen(base, dir, 'frozen-opt', { 'desktop.html': ['desktop'], 'mobile.html': ['mobile'] });
  return { base, srv, text: fs.readFileSync(path.join(v, 'desktop.html'), 'utf8') };
}
const late = (t) => /<link[^>]*rel="preload"[^>]*as="style"/.test(t), plain = (t) => /<link[^>]*rel="stylesheet"[^>]*href="\/frozen-opt\/a\.css"/.test(t.replace(/<noscript>[\s\S]*?<\/noscript>/g, ''));

const b = await launch();
try {
  // A page that keeps owner code: the stylesheet stays as the site had it, and the code measures the real row.
  const a = await build(true);
  assert.ok(plain(a.text) && !late(a.text), 'with owner code the stylesheet is not made to arrive late');
  assert.ok(/<style id="preserve-critical">/.test(a.text), 'the first-screen rules are still written into the page');
  const p = await b.newPage();
  await p.goto(`${a.base}/frozen-opt/desktop.html`, { waitUntil: 'load' });
  const got = await p.evaluate(() => ({ w: window.__rowWidth, n: window.__spins }));
  assert.equal(got.w, 630, 'the owner code read the row at its real width: ' + JSON.stringify(got));
  assert.ok(got.n < 5, 'and its loop ended at once: ' + JSON.stringify(got));
  await p.close(); a.srv.close();

  // A page with no owner code is left as before: its stylesheets arrive late.
  const c = await build(false);
  assert.ok(late(c.text), 'without owner code the stylesheet still arrives late');
  c.srv.close();

  // With the rule off, the old way: late stylesheet, and the owner code measures a row with no size.
  const o = await build(true, { PRESERVE_OFF: 'ownerSeesStyles' });
  assert.ok(late(o.text), 'rule off: the stylesheet arrives late');
  const q = await b.newPage();
  await q.goto(`${o.base}/frozen-opt/desktop.html`, { waitUntil: 'load' });
  const was = await q.evaluate(() => ({ w: window.__rowWidth, n: window.__spins }));
  assert.equal(was.w, 0, 'rule off: the row had no size yet when the owner code ran: ' + JSON.stringify(was));
  assert.equal(was.n, 1000, 'rule off: and its loop did not end');
  await q.close(); o.srv.close();
} finally { await b.close(); }
console.log('ok: kept owner code sees the page\'s whole look before it runs');
process.exit(0);
