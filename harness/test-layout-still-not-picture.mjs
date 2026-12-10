// The still the Preserve keeps for an embedded widget is not one of its block's pictures: where the live widget draws
// inside a custom element (Shopify's "Follow on Shop" button in stock Dawn footers), the live page has no picture
// there, and the still was measured against the block's next picture, a small payment icon ("159×37 px, 38×24 on the
// live page"; Shopify measuring K8). Real pictures still count. Usage: node test-layout-still-not-picture.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const pic = (w, h) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#7a5"/></svg>`);
const icon = (w) => `<svg width="${w}" height="${w * 24 / 38}" viewBox="0 0 38 24"><rect width="38" height="24" fill="#36c"/></svg>`;
const page = (what) => `<!doctype html><title>Home</title><style>body{margin:0}section{height:600px;padding:40px}</style>
<section id="shopify-section-footer" class="shopify-section"><p>Service Privacy Policy Terms</p>
${what === 'copy' ? `<img class="preserve-embed-still" src="${pic(159, 37)}" style="display:block;width:159px;height:37px">` : '<follow-button></follow-button>'}
<div>${icon(what === 'big' ? 76 : 38)}${icon(38)}</div></section>
<script>customElements.define('follow-button', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'closed' }).innerHTML = '<button style="width:159px;height:37px">Follow</button>'; } });</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.slice(1))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
process.env.PRESERVE_PLATFORM = 'shopify';
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/live`), copy = await probeLayout(b, `${u}/copy`, { isCopy: true });
assert.ok(Object.values(copy.blocks || copy[Object.keys(copy)[0]].blocks).length, 'the footer is a part');
assert.deepEqual(compareLayout(live, copy)['picture-size-differs'], [], 'a widget still is not a picture');
const big = await probeLayout(b, `${u}/big`);
assert.equal(compareLayout(big, copy)['picture-size-differs'].length, 1, 'a real picture at a different size still is');
await b.close(); srv.close();
console.log('layout-still-not-picture: ok');
process.exit(0);
