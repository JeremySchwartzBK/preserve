// Refinement writes its own fix (fix-pins.mjs), with the model replaced by a script of tool calls: the tools change
// only the working copy, refuse outside addresses, keep a fix only when it brings the spot closer to the live page, and
// a kept fix is re-applied to a later capture. Usage: node test-fix-pins.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { applyFix, fixPins, keepFixes, touchedParts, cleanCause, knownFrom, earlierFixes } from './fix-pins.mjs';

const page = (h, extra = '') => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#blk{height:${h}px;background:#c33;color:#fff}</style></head><body><div style="height:200px"></div><div id="blk" data-block-id="b1">Box</div><div style="height:900px"></div>${extra}<script id="preserve-x">window.__h=${h}</script></body></html>`;
const live = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(260)); }).listen(0, '127.0.0.1');
await new Promise((r) => live.once('listening', r));
const liveUrl = `http://127.0.0.1:${live.address().port}/`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fixpins-'));
const copy = path.join(tmp, 'copy');
fs.mkdirSync(copy);
for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy, f), page(120));

// applyFix: exact edits must match once; added code goes before </body>.
{
  const h = page(120);
  assert.equal(applyFix(h, 'desktop.html', { edits: [{ file: 'desktop.html', old: 'nope', new: 'x' }] }).ok, false);
  const r = applyFix(h, 'desktop.html', { edits: [{ file: 'desktop.html', old: 'window.__h=120', new: 'window.__h=1' }], adds: [{ file: 'desktop.html', css: '#blk{outline:0}' }] });
  assert.ok(r.ok && r.html.includes('window.__h=1') && /<style data-pv-fix>#blk\{outline:0\}<\/style><\/body>/.test(r.html));
  assert.equal(applyFix(h, 'mobile.html', { edits: [{ file: 'desktop.html', old: 'nope', new: 'x' }] }).ok, true, 'edits for the other file are ignored');
}

// Which of our own scripts a fix's edits change is read from the copy, and a cause without a known kind is dropped.
{
  const h = { 'desktop.html': page(120), 'mobile.html': page(120) };
  assert.deepEqual(touchedParts(h, { edits: [{ file: 'desktop.html', old: 'window.__h=120', new: 'window.__h=1' }, { file: 'mobile.html', old: '>Box<', new: '>B<' }] }), ['preserve-x']);
  assert.equal(cleanCause({ where: 'somewhere', part: 'x', what: 'y' }), null);
  assert.equal(cleanCause(null), null);
}

// A scripted "model": each turn is a list of tool calls.
function fake(script) {
  let i = 0; const seen = [];
  const me = { seen, first: null, beta: { messages: { create: async (req) => {
    if (i === 0) me.first = JSON.stringify(req.messages[0].content);
    if (i > 0) seen.push(JSON.parse(JSON.stringify(req.messages[req.messages.length - 1].content)));
    const calls = script[i++] || [{ name: 'finish', input: { matches: false, summary: 'script ended' } }];
    return { stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 }, content: calls.map((c, k) => ({ type: 'tool_use', id: `t${i}_${k}`, name: c.name, input: c.input })) };
  } } } };
  return me;
}
process.env.PRESERVE_AI = 'on'; process.env.PRESERVE_FIX = 'on'; process.env.ANTHROPIC_API_KEY = 'test';
const pin = { block_id: 'b1', layout: 'desktop', body: 'The red box is shorter than on the live site', at: '2026-12-02T00:00:00Z' };

// 1. A good fix: an outside address is refused, the right CSS is kept and lands in the copy.
{
  const client = fake([
    [{ name: 'screenshot', input: { side: 'live', layout: 'desktop', width: 1024 } }, { name: 'run_js', input: { side: 'copy', layout: 'desktop', body: 'return pin.getBoundingClientRect().height' } }],
    [{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{background:url(https://evil.example/x.png)}' } }],
    [{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{height:260px}' } }, { name: 'add_code', input: { file: 'mobile.html', css: '#blk{height:260px}' } }],
    [{ name: 'compare', input: { layout: 'desktop', widths: [1024] } }],
    [{ name: 'finish', input: { matches: true, summary: 'The box height was frozen at 120 px; set to 260 px like the live site.', cause: { where: 'capture', part: ' Box  Height ', what: 'The box keeps the height it had at the capture width.', general: true, extra: 'dropped' } } }],
  ]);
  const [r] = await fixPins([pin], { liveUrl, copyDir: copy, dir: path.join(tmp, 'w1'), client, maxTurns: 10 });
  assert.equal(client.seen[0][1].content, '120', 'run_js reads the copy: ' + JSON.stringify(client.seen[0][1]));
  assert.ok(Array.isArray(client.seen[0][0].content) && client.seen[0][0].content[0].type === 'image', 'screenshot returns a picture: ' + JSON.stringify(client.seen[0][0]).slice(0, 300));
  assert.match(client.seen[1][0].content, /refused: .*outside/, 'outside addresses are refused');
  assert.match(client.seen[3][0].content[0].text, /1024 wide: 0\.0% differs/, 'compare reports the match: ' + client.seen[3][0].content[0].text);
  assert.ok(r.fixed?.kept && r.fix?.adds?.length === 2, 'the fix is kept: ' + JSON.stringify(r.fixed));
  assert.ok(!JSON.stringify(r.fix).includes('evil.example'), 'the refused change is not part of the fix');
  // The cause is kept with the fix, tidied, with the parts of our own code its edits changed (none here: only added code).
  assert.deepEqual(r.fix.cause, { where: 'capture', part: 'box height', what: 'The box keeps the height it had at the capture width.', general: true, touched: [] });
  assert.ok(fs.readFileSync(path.join(copy, 'desktop.html'), 'utf8').includes('#blk{height:260px}'), 'the copy now carries the fix');

  // 2. A later refinement re-applies the kept fix to a fresh capture, without asking the model.
  const copy2 = path.join(tmp, 'copy2'); fs.mkdirSync(copy2);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy2, f), page(120));
  const never = fake([]); never.beta.messages.create = async () => { throw new Error('model called'); };
  const [r2] = await fixPins([r], { liveUrl, copyDir: copy2, dir: path.join(tmp, 'w2'), client: never });
  assert.ok(r2.fixed?.reapplied && fs.readFileSync(path.join(copy2, 'mobile.html'), 'utf8').includes('#blk{height:260px}'), 're-applied: ' + JSON.stringify(r2.fixed));
}

// 3. A claimed match that makes the spot further from the live page is not kept, and the copy is left alone.
{
  const copy3 = path.join(tmp, 'copy3'); fs.mkdirSync(copy3);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy3, f), page(200));
  const before = fs.readFileSync(path.join(copy3, 'desktop.html'), 'utf8');
  const client = fake([[{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{height:20px;background:#00f}' } }], [{ name: 'finish', input: { matches: true, summary: 'done' } }]]);
  const [r] = await fixPins([{ ...pin }], { liveUrl, copyDir: copy3, dir: path.join(tmp, 'w3'), client });
  assert.ok(!r.fix && r.fixed && r.fixed.kept === false, 'not kept: ' + JSON.stringify(r.fixed));
  assert.match(r.fixed.why || '', /further from the live page/, 'says why it was not kept');
  assert.match(r.fixed.tried_code || '', /height:20px/, 'the code it tried is kept for the next round');
  assert.equal(fs.readFileSync(path.join(copy3, 'desktop.html'), 'utf8'), before, 'copy unchanged');
}

// 4. Pins with no note are passed through untouched; page-wide issues (no block) and our own findings get an attempt
// like the person's pins.
{
  const f = { from: 'quality-check:part-size-differs' };
  const [r] = await fixPins([f], { liveUrl, copyDir: copy, dir: path.join(tmp, 'w4'), client: fake([]) });
  assert.deepEqual(r, f);
  const pw = { layout: 'desktop', from: 'quality-check:first-screen-differs', body: 'The first screen looks different' };
  const pwc = fake([[{ name: 'screenshot', input: { side: 'copy', layout: 'desktop', width: 1024 } }], [{ name: 'finish', input: { matches: false, summary: 'looked' } }]]);
  const [r1] = await fixPins([pw], { liveUrl, copyDir: copy, dir: path.join(tmp, 'w4p'), client: pwc });
  assert.ok(r1.fixed && r1.fixed.turns >= 1 && /page as a whole/.test(pwc.first), 'page-wide issue attempted: ' + JSON.stringify(r1.fixed));
  assert.ok(Array.isArray(pwc.seen[0][0].content) && pwc.seen[0][0].content[0].type === 'image', 'page-wide screenshot is the first screen: ' + JSON.stringify(pwc.seen[0][0]).slice(0, 200));
  const g = { block_id: 'b1', layout: 'desktop', from: 'quality-check:part-size-differs', body: 'This part is a different size here' };
  const [r2] = await fixPins([g], { liveUrl, copyDir: copy, dir: path.join(tmp, 'w4b'), client: fake([[{ name: 'finish', input: { matches: false, summary: 'looked' } }]]) });
  assert.ok(r2.fixed && r2.fixed.turns >= 1, 'finding attempted: ' + JSON.stringify(r2.fixed));
}

// 5. A spot that keeps moving on the live page (a carousel): the right fix is kept even though the pictures differ a lot
// both before and after, because the live spot differs from itself as much (Naughty Nancy, Part D trial 2026-12-02).
{
  const moving = (h) => `<!doctype html><html><head><style>body{margin:0}#blk{height:${h}px;background:#eee;overflow:hidden;position:relative}#s{position:absolute;top:0;left:0;width:300px;height:100%;background:#123}</style></head><body><div style="height:200px"></div><div id="blk" data-block-id="b2"><div id="s"></div></div><div style="height:900px"></div><script>var x=0;setInterval(function(){x=(x+137)%900;document.getElementById('s').style.left=x+'px'},250)</script></body></html>`;
  const live2 = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(moving(260)); }).listen(0, '127.0.0.1');
  await new Promise((r) => live2.once('listening', r));
  const copy5 = path.join(tmp, 'copy5'); fs.mkdirSync(copy5);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy5, f), moving(120));
  const client = fake([[{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{height:260px!important}' } }], [{ name: 'finish', input: { matches: true, summary: 'height' } }]]);
  const [r] = await fixPins([{ block_id: 'b2', layout: 'desktop', body: 'box too short', at: '2026-12-02T00:00:00Z' }], { liveUrl: `http://127.0.0.1:${live2.address().port}/`, copyDir: copy5, dir: path.join(tmp, 'w5'), client });
  live2.close();
  assert.ok(r.fixed?.kept, 'moving spot, right fix kept: ' + JSON.stringify(r.fixed));
}
// 6. A pin whose earlier attempt wasn't kept: the next round is told what was tried and why, and to try something else.
{
  const copy6 = path.join(tmp, 'copy6'); fs.mkdirSync(copy6);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy6, f), page(200));
  const client = fake([]);
  await fixPins([{ ...pin, fix_tries: [{ summary: 'Raised the gallery height to 400.', why: 'the check found the spot further from the live page at some width' }] }], { liveUrl, copyDir: copy6, dir: path.join(tmp, 'w6'), client });
  assert.match(client.first || '', /Do not repeat these/, 'told not to repeat: ' + (client.first || '').slice(0, 400));
  assert.match(client.first, /Raised the gallery height to 400\. Not kept because the check found/, 'earlier try and reason passed on');
}
// 6b. A Preserve of several pages: the fixer is told which other pages are saved and that links to them are joined up
// after this step, so the note such a link still shows here is not read as how the finished Preserve behaves.
{
  const copy6b = path.join(tmp, 'copy6b'); fs.mkdirSync(copy6b);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy6b, f), page(200));
  const client = fake([]);
  await fixPins([{ ...pin }], { liveUrl, copyDir: copy6b, dir: path.join(tmp, 'w6b'), client, savedPages: [liveUrl, 'https://example.com/work', 'https://example.com/about'] });
  assert.match(client.first || '', /also saves these pages of the site: https:\/\/example\.com\/work, https:\/\/example\.com\/about\./, 'other saved pages named, its own left out: ' + (client.first || '').slice(-500));
  const alone = fake([]);
  await fixPins([{ ...pin }], { liveUrl, copyDir: copy6b, dir: path.join(tmp, 'w6c'), client: alone, savedPages: [liveUrl] });
  assert.doesNotMatch(alone.first || '', /also saves these pages/, 'one page: nothing said');
}
// 6c. Fonts the Preserve shows in a substitute on purpose come with the pin from the first copy's fixer: the model is
// told so and told not to fix the typeface (a try went on "the saved font file is the wrong one", 2026-12-23).
{
  const copy6d = path.join(tmp, 'copy6d'); fs.mkdirSync(copy6d);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy6d, f), page(200));
  const client = fake([]);
  await fixPins([{ ...pin, substitutes: [{ family: 'made-up-display', as: 'Archivo Narrow' }] }], { liveUrl, copyDir: copy6d, dir: path.join(tmp, 'w6d'), client });
  assert.match(client.first || '', /made-up-display shown as Archivo Narrow\. A different typeface.* is not a difference.* Do not try to fix the typeface/, 'substitute fonts named: ' + (client.first || '').slice(-500));
  const plain = fake([]);
  await fixPins([{ ...pin }], { liveUrl, copyDir: copy6d, dir: path.join(tmp, 'w6e'), client: plain });
  assert.doesNotMatch(plain.first || '', /free substitute/, 'no substitute fonts: nothing said');
}
// 7. Earlier fixes: with some on hand, the copy can't be changed before the lookup; a match is returned without what it
// replaced on the other site; the fix adapted from it records which one; a ref that was never shown is dropped.
{
  const copy8 = path.join(tmp, 'copy8'); fs.mkdirSync(copy8);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy8, f), page(120));
  const known = knownFrom([
    { id: 7, fix: { summary: 'Set the box to its live height.', cause: { where: 'capture', part: 'box height', what: 'The box keeps the height it had at the capture width.', general: true, touched: [] }, edits: [{ file: 'desktop.html', old: 'SECRET-OTHER-SITE-TEXT', new: 'height:300px' }], adds: [{ file: 'desktop.html', css: '.box{height:300px}', js: '' }] } },
    { id: 8, fix: { summary: 'Ticker loop.', cause: { where: 'our-script', part: 'preserve-ticker', what: 'A strip that slides rightwards starts its loop in the wrong place.', general: true, touched: ['preserve-ticker'] }, edits: [], adds: [] } },
    { id: 9, fix: { summary: 'none', cause: { where: 'not-found', part: 'x', what: 'y', general: true }, edits: [], adds: [] } },
  ]);
  assert.equal(known.length, 2, 'attempts that found nothing are not offered');
  assert.ok(!JSON.stringify(known).includes('SECRET-OTHER-SITE-TEXT'), 'what a fix replaced on the other page is left out');
  assert.deepEqual(earlierFixes(known, { where: 'our-script', part: 'preserve-ticker', what: 'loop gap' }).map((k) => k.ref), ['pin:8']);
  assert.deepEqual(earlierFixes(known, { where: 'no-stand-in', part: 'cursor', what: 'The pointer follower never changes over links.' }), []);
  const cause = { where: 'capture', part: 'box height', what: 'The box keeps its capture-width height at other widths.', general: true };
  const client = fake([
    [{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{height:260px}' } }],
    [{ name: 'earlier_fixes', input: cause }],
    [{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{height:260px}' } }],
    [{ name: 'finish', input: { matches: true, summary: 'Adapted the earlier height fix.', cause: { ...cause, same_as: 'pin:7' } } }],
  ]);
  const [r] = await fixPins([pin], { liveUrl, copyDir: copy8, dir: path.join(tmp, 'w8'), client, known, maxTurns: 10 });
  assert.match(client.seen[0][0].content, /refused: first call earlier_fixes/);
  assert.ok(client.seen[1][0].content.includes('"pin:7"') && client.seen[1][0].content.includes('.box{height:300px}') && !client.seen[1][0].content.includes('pin:8'), 'the lookup returns the matching fix: ' + client.seen[1][0].content);
  assert.equal(r.fix?.cause?.same_as, 'pin:7', JSON.stringify(r.fixed));
  const copy9 = path.join(tmp, 'copy9'); fs.mkdirSync(copy9);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy9, f), page(120));
  const [r2] = await fixPins([pin], { liveUrl, copyDir: copy9, dir: path.join(tmp, 'w9'), known, maxTurns: 10, client: fake([[{ name: 'earlier_fixes', input: { where: 'no-stand-in', part: 'cursor', what: 'pointer' } }], [{ name: 'add_code', input: { file: 'desktop.html', css: '#blk{height:260px}' } }], [{ name: 'finish', input: { matches: true, summary: 'New.', cause: { ...cause, same_as: 'pin:8' } } }]]) });
  assert.ok(r2.fix && !('same_as' in r2.fix.cause), 'a ref the lookup never returned is dropped');
}

// 7. Behaviour can be looked at: a click (real mouse) before the picture; a selector that matches nothing says so.
{
  const copy7 = path.join(tmp, 'copy7'); fs.mkdirSync(copy7);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy7, f), page(200));
  const client = fake([[{ name: 'screenshot', input: { side: 'copy', layout: 'desktop', width: 1024, target: 'pin', action: { kind: 'click' } } }, { name: 'screenshot', input: { side: 'copy', layout: 'desktop', width: 1024, target: 'pin', action: { kind: 'hover', selector: '#nope' } } }, { name: 'compare', input: { layout: 'desktop', action: { kind: 'click' } } }]]);
  await fixPins([{ ...pin }], { liveUrl, copyDir: copy7, dir: path.join(tmp, 'w7'), client });
  assert.ok(Array.isArray(client.seen[0][0].content) && client.seen[0][0].content[0].type === 'image', 'click then picture: ' + JSON.stringify(client.seen[0][0]).slice(0, 200));
  assert.match(String(client.seen[0][1].content), /nothing matches #nope/, 'missing selector reported');
  assert.match(client.seen[0][2].content[0].text, /desktop 1440 wide/, 'compare with a click looks at one width: ' + client.seen[0][2].content[0].text);
}

// Fixes the person confirmed in an earlier round go back into the next round's fresh capture as they were (Marine
// Federal's dots and popups were fixed in version 2 and gone in version 3, 2026-12-04); one that no longer applies is
// reported and left out; with fixes off, none are applied.
{
  const kd = fs.mkdtempSync(path.join(os.tmpdir(), 'pvkeep-'));
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(kd, f), '<body><div id="d">dots</div><script>function go(i){}</script></body>');
  const ok = { block_id: 'b1', fix: { edits: [{ file: 'desktop.html', old: 'function go(i){}', new: 'function go(i){mark(i)}' }], adds: [{ file: 'mobile.html', css: '#d{color:red}', js: '' }] } };
  const gone = { block_id: 'b2', fix: { edits: [{ file: 'desktop.html', old: 'not on this page', new: 'x' }], adds: [] } };
  assert.deepEqual(keepFixes([ok, gone], { copyDir: kd }), [{ block_id: 'b1', applied: true }, { block_id: 'b2', applied: false, why: 'edit not found once in desktop.html (0 times): not on this page' }]);
  assert.ok(fs.readFileSync(path.join(kd, 'desktop.html'), 'utf8').includes('function go(i){mark(i)}'), 'the edit is back');
  assert.ok(fs.readFileSync(path.join(kd, 'mobile.html'), 'utf8').includes('<style data-pv-fix>#d{color:red}</style>'), 'the added code is back');
  assert.ok(!fs.readFileSync(path.join(kd, 'desktop.html'), 'utf8').includes('>x<'), 'a fix that no longer applies changes nothing');
  const was = process.env.PRESERVE_FIX; process.env.PRESERVE_FIX = 'off';
  assert.equal(keepFixes([ok], { copyDir: kd })[0].applied, false, 'off means off');
  process.env.PRESERVE_FIX = was;
  fs.rmSync(kd, { recursive: true, force: true });
}

// 10. A deadline is a hard stop: a model answer still running when it passes is cut off, and the attempt ends there
// (the first copy's 3-minute limit ran 28 s over on SuperCLEAN, Dec 7).
{
  const copy10 = path.join(tmp, 'copy10'); fs.mkdirSync(copy10);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy10, f), page(200));
  let asked = null;
  const slow = { beta: { messages: { create: (req, opts) => new Promise((ok, no) => { asked = opts?.timeout ?? null; setTimeout(() => no(new Error('Request timed out.')), Math.min(180e3, opts?.timeout ?? 180e3)); }) } } };
  const deadline = Date.now() + 60e3;
  const [r] = await fixPins([{ ...pin }], { liveUrl, copyDir: copy10, dir: path.join(tmp, 'w10'), client: slow, deadline });
  assert.ok(asked != null && asked <= 60e3, `the model call is given the time left: ${asked}`);
  assert.ok(Date.now() <= deadline + 3e3, `stops at the deadline (${Date.now() - deadline} ms after)`);
  assert.match(r.fixed.summary, /Ran out of time/, r.fixed.summary);
  assert.ok(!r.fix, "nothing kept");
}

// 11. A try stops taking turns once it has spent what it was given: the first copy's cost limit was only looked at
// between tries, and one try took a copy to $2.11 against $1.50 (2026-12-18). A turn of the scripted model costs
// $0.000024, so with $0.00005 to spend it takes three turns of six and says why it stopped. With no limit it takes all.
{
  const copy11 = path.join(tmp, 'copy11'); fs.mkdirSync(copy11);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy11, f), page(200));
  const look = () => [...Array(6)].map(() => [{ name: 'run_js', input: { side: 'copy', layout: 'desktop', body: 'return 1' } }]);
  const [r] = await fixPins([{ ...pin }], { liveUrl, copyDir: copy11, dir: path.join(tmp, 'w11'), client: fake(look()), maxUsd: 0.00005 });
  assert.equal(r.fixed.turns, 3, `stops after the turn that passed the limit: ${r.fixed.turns}`);
  assert.match(r.fixed.summary, /cost limit/, r.fixed.summary);
  assert.ok(!r.fix, 'nothing kept');
  const [free] = await fixPins([{ ...pin }], { liveUrl, copyDir: copy11, dir: path.join(tmp, 'w11b'), client: fake(look()) });
  assert.equal(free.fixed.turns, 7, `with no limit the script runs to its end: ${free.fixed.turns}`);
}

live.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log('fix pins: ok');
process.exit(0);
