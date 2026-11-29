// inKind's rewards offer on a desktop window ("Get $20", Borrachito) is a card in a frame over a dimmed layer, in a
// plain div#inkindmodal that opens a few seconds in. The phone drawer's selector missed it, so the live reference
// picture kept the card the copy rightly drops (first screen 70.6% different; 58-site run m6, 2026-11-29). The marketing
// overlay list now covers it. Usage: node test-overlay-inkind-desktop.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch, OVERLAY_SELECTORS } from './lib.mjs';

const page = `<!doctype html><style>body{margin:0;background:rgb(30,90,200);height:2000px}</style><h1>Tacos</h1>
<script>setTimeout(function(){var d=document.createElement('div');d.id='inkindmodal';
d.style.cssText='position:fixed;inset:0;z-index:2147483640;background:rgba(8,8,8,.75)';
d.innerHTML='<iframe title="A special welcome gift" style="position:fixed;left:0;right:0;width:100%;height:100vh;border:0;background:transparent" srcdoc="<div style=&quot;margin:30vh auto;width:400px;height:300px;background:#fff&quot;></div>"></iframe>';
document.body.appendChild(d)},1500)</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForSelector('#inkindmodal', { state: 'attached' }); await p.waitForTimeout(500);
await p.addStyleTag({ content: OVERLAY_SELECTORS.join(',') + '{display:none!important}' }); await p.waitForTimeout(300);
const px = await p.evaluate(() => { const e = document.elementFromPoint(720, 450); return e.tagName + (e.id ? '#' + e.id : ''); });
await b.close(); srv.close();
assert.equal(px, 'BODY', `the page shows through, not the offer (${px})`);
console.log('overlay inkind desktop: ok');
process.exit(0);
