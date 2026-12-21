// The brand reader (brand-audit.mjs) on a page of our own: it finds the page's main background, its text color, its
// colorful button over a plain one, the button shape, the heading and body fonts and the icons, and its guess reads well.
import assert from 'node:assert/strict';
import http from 'node:http';
import { audit, contrast } from './brand-audit.mjs';

const PAGE = `<!doctype html><html><head><title>Field Studio</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/touch.png" sizes="180x180">
<style>body{margin:0;background:#f2ede3;color:#2f3b33;font:16px/1.5 Georgia,serif}h1,h2{font-family:Verdana,sans-serif}
header{display:flex;justify-content:space-between;padding:20px 40px}.plain{background:#ffffff;color:#2f3b33;padding:14px 28px;border:0}
.go{background:#c4622d;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block}
.band{background:#2f3b33;color:#f2ede3;padding:60px 40px}section{padding:60px 40px}</style></head><body>
<header><b>Field</b><button class="plain">Menu</button></header>
<section><h1>We design calm websites</h1><p>${'Words about the studio and how it works with people. '.repeat(12)}</p><a class="go" href="#">Start a project</a></section>
<div class="band"><h2>Selected work</h2><p>${'A line about a project. '.repeat(8)}</p></div>
<section><p>${'More words on the page in the main text color. '.repeat(20)}</p></section></body></html>`;
const srv = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE); }
  if (req.url === '/gone') { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': 'image/svg+xml' }); res.end('<svg xmlns="http://www.w3.org/2000/svg"/>');
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
process.env.PRESERVE_BROWSER_ENV_PROXY = '1';  // a page on this machine: no proxy in the way

const r = await audit(base + '/');
assert.equal(r.ok, true, 'read');
assert.equal(r.colors.backgrounds[0].color, '#f2ede3', 'the main background comes first');
assert.ok(r.colors.backgrounds.some((c) => c.color === '#2f3b33'), 'the dark band is found too');
assert.equal(r.colors.texts[0].color, '#2f3b33', 'the main text color comes first');
assert.equal(r.guess.panel, '#f2ede3', 'guess: panel');
assert.equal(r.guess.ink, '#2f3b33', 'guess: text');
assert.equal(r.guess.accent, '#c4622d', 'guess: the colorful button, not the plain white one');
assert.ok(contrast(r.guess.onAccent, r.guess.accent) >= 4.5, 'guess: text on the accent reads well');
assert.equal(r.shape, 'rounded', 'button shape');
assert.equal(r.fonts.heading[0].family, 'Verdana', 'heading font');
assert.equal(r.fonts.body[0].family, 'Georgia', 'body font');
assert.deepEqual(r.icons.map((i) => i.rel).sort(), ['apple-touch-icon', 'icon'], 'icons');
const gone = await audit(base + '/gone');
assert.equal(gone.ok, false, 'a missing page is not read');
assert.match(gone.error, /answered with an error \(404\)/, 'and says why in plain words');
srv.close();
console.log('brand reader: ok');
