// A copy under check may ask for nothing outside itself (lib.mjs copyOnly): requests to this machine go through,
// anything else is stopped, and the outside hosts asked for are noted for the outside-requests check.
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch, sleep, copyOnly } from './lib.mjs';

let localHits = 0;
const srv = http.createServer((req, res) => {
  if (req.url === '/in.css') { localHits++; res.writeHead(200, { 'content-type': 'text/css' }); return res.end('body{color:#123}'); }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end('<!doctype html><link rel="stylesheet" href="/in.css"><img id="out" src="https://outside.example/pic.png"><script src="https://cdn.outside.example/x.js"></script><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><p>page</p>');
}).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/`;
const browser = await launch();

const seen = new Set();
const ctx = await browser.newContext();
await copyOnly(ctx, seen);
const page = await ctx.newPage();
const failed = []; page.on('requestfailed', (r) => failed.push(new URL(r.url()).hostname));
await page.goto(url, { waitUntil: 'load' }); await sleep(300);
assert.equal(localHits, 1, 'files from this machine load');
assert.equal(await page.evaluate(() => getComputedStyle(document.body).color), 'rgb(17, 34, 51)', 'and take effect');
assert.deepEqual([...seen].sort(), ['cdn.outside.example', 'outside.example'], 'outside hosts are noted');
assert.deepEqual(failed.sort(), ['cdn.outside.example', 'outside.example'], 'and their requests are stopped');
assert.equal(await page.evaluate(() => document.getElementById('out').naturalWidth), 0, 'the outside picture did not load');
await ctx.close();

// Without a list to note them in, outside requests are stopped all the same.
const ctx2 = await browser.newContext();
await copyOnly(ctx2);
const page2 = await ctx2.newPage();
const failed2 = []; page2.on('requestfailed', (r) => failed2.push(new URL(r.url()).hostname));
await page2.goto(url, { waitUntil: 'load' }); await sleep(300);
assert.deepEqual(failed2.sort(), ['cdn.outside.example', 'outside.example']);
await ctx2.close();

await browser.close(); srv.close();
console.log('copy-only: ok');
