// Wistia's player pasted in as a frame (fast.wistia.net/embed/iframe/<id>; Jane Street's hero film) starts Wistia's own
// player in the copy like the other films pasted in as frames (build.mjs embedVideoId, embedFilms). Its settings live
// in the frame's own page, which the capture saved: a film set to start by itself without sound, looping, does so in
// the copy; one with no settings saved waits for a tap. Its still in the copy was a photo of our server's answer, the
// copy's own page shrunk into the hero (custom-built sites, held-back set, 2026-12-25). PRESERVE_OFF=embedWistiaFrame
// Usage: node test-build-wistia-frame.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as cheerio from 'cheerio';
process.env.PRESERVE_PLATFORM = 'other';
const { embedFilms, wistiaSettings, embedVideoId } = await import('./build.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-wf-'));
fs.mkdirSync(path.join(dir, 'raw'));
fs.writeFileSync(path.join(dir, 'raw', 'f1'), '<script>W.embed({"media":{"embedOptions":{"controlsVisibleOnLoad":"false","autoPlay":"true","silentAutoPlay":"false","muted":"true","endVideoBehavior":"loop"}}})</script>');
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ 'https://fast.wistia.net/embed/iframe/j63a7yy13f': { status: 200, file: 'f1', type: 'document' } }));
try {
  assert.deepEqual(wistiaSettings(dir, '/frozen-opt/x/fast.wistia.net/embed/iframe/j63a7yy13f'), { autoplay: true, muted: true, silentautoplay: false, loop: true }, 'read from the saved frame, by its address in the copy');
  const html = `<body><div id="hero" style="position:relative;width:535px;height:420px"><iframe class="wistia_embed" src="/frozen-opt/x/fast.wistia.net/embed/iframe/j63a7yy13f" allow="autoplay; fullscreen"></iframe></div>
<div id="tap"><iframe src="https://fast.wistia.net/embed/iframe/abc123def4"></iframe></div></body>`;
  const $ = cheerio.load(html);
  assert.equal(embedFilms($, { settings: (u) => wistiaSettings(dir, u) }), 2);
  assert.deepEqual(JSON.parse($('#hero').attr('data-pv-embed')), { p: 'wistia', id: 'j63a7yy13f', m: 1, l: 1 });
  assert.equal($('#hero').attr('data-pv-embed-auto'), '', 'set to start by itself without sound: plays by itself');
  assert.deepEqual(JSON.parse($('#tap').attr('data-pv-embed')), { p: 'wistia', id: 'abc123def4' });
  assert.equal($('#tap').attr('data-pv-embed-auto'), undefined, 'no settings saved: waits for a tap');
  process.env.PRESERVE_OFF = 'embedWistiaFrame';
  assert.equal(embedVideoId('<iframe src="https://fast.wistia.net/embed/iframe/j63a7yy13f">'), null, 'switched off: no film');
  console.log('build wistia frame: ok');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
