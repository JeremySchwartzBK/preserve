// Fonts a Preserve shows in a free substitute on purpose (the owner picks fonts in a later step) are named to the AI's
// look and handed to the first copy's fixer: a headline in such a font was called "a plainer, wider typeface than on
// your site" in the review, and the fixer spent a try on "the saved font file is the wrong one" (spot check 4 rerun,
// 2026-12-23). A stand-in answers for the model. Made-up pages.
// Usage: node test-vet-substitute-fonts.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './gate.mjs';
import { vetFindings, substituteFonts } from './ai-vet.mjs';
import { autoFix } from './autofix.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-vet-fonts-'));
const page = (font) => `<!doctype html><meta charset="utf-8"><style>body{margin:0}.b{position:absolute;left:40px;top:40px;width:600px;height:200px;font:60px ${font}}</style><div class="b" id="block-head">WE BAKE BREAD</div>`;
fs.mkdirSync(path.join(root, 'live'), { recursive: true }); fs.writeFileSync(path.join(root, 'live', 'desktop.html'), page('serif'));
fs.mkdirSync(path.join(root, 'cp'), { recursive: true }); fs.writeFileSync(path.join(root, 'cp', 'desktop.html'), page('sans-serif'));
const fonts = [
  { family: 'made-up-display', action: 'lookalike', served_as: 'Archivo Narrow', holder: 'platform', shown: ['desktop'] },
  { family: 'made-up-display', action: 'lookalike', served_as: 'Archivo Narrow', holder: 'platform', style: 'italic', shown: [] },
  { family: 'Onest', action: 'from-google', served_as: 'Onest', holder: 'anyone', shown: ['desktop'] },
];
assert.deepEqual(substituteFonts({ info: { fonts } }), [{ family: 'made-up-display', as: 'Archivo Narrow' }], 'each substituted family once; fonts shown as themselves left out');
assert.deepEqual(substituteFonts({ info: {} }), []);

const texts = [];
const client = { beta: { messages: { create: async (req) => { const t = req.messages[0].content[1].text; texts.push(t);
  return { stop_reason: 'end_turn', model: 'stub', usage: {}, content: [{ type: 'text', text: JSON.stringify({ verdict: 'false-alarm', say: '', reason: 'only the typeface differs' }) }] }; } } } };
process.env.PRESERVE_AI = 'on'; process.env.ANTHROPIC_API_KEY = 'x';
const srv = await serve(root), u = `http://127.0.0.1:${srv.address().port}`;
const verdict = () => ({ result: 'fail', notes: [], info: { fonts }, reasons: [
  { code: 'hover-effect-lost', detail: 'desktop: 1 part(s) changes under the pointer on the live page only', spots: [{ blockId: 'block-head', layout: 'desktop', x: 0.5, y: 0.5 }] },
  { code: 'part-size-differs', detail: 'part-size-differs', spots: [{ blockId: 'block-head', layout: 'desktop', x: 0.5, y: 0.5 }] },
] });
const out = await vetFindings(verdict(), { liveUrl: `${u}/live/desktop`, copyBase: `${u}/cp`, dir: path.join(root, 'vet'), client });
assert.equal(texts.length, 2);
for (const t of texts) assert.match(t, /made-up-display shown as Archivo Narrow\. A different typeface.*is not a difference.*If that is the only difference you see, answer "false-alarm"\./, 'the model is told of the substitute: ' + t.slice(-400));
assert.doesNotMatch(texts[0], /Onest/, 'a font shown as itself is not named');
assert.deepEqual(out.reasons.map((r) => r.code), ['hover-effect-lost'], 'a finding about the look alone is cleared; one about movement is never dropped from pictures');
assert.equal(out.reasons[0].spots[0].vet.verdict, 'unsure'); assert.equal(out.reasons[0].spots[0].vet.say, '', 'and it carries no sentence about the typeface');

// Rule off: nothing is said.
texts.length = 0; process.env.PRESERVE_OFF = 'substituteFontsSaid';
await vetFindings(verdict(), { liveUrl: `${u}/live/desktop`, copyBase: `${u}/cp`, dir: path.join(root, 'vet2'), client });
assert.ok(texts.length === 2 && texts.every((t) => !/free substitute/.test(t)), 'rule off: as before');
delete process.env.PRESERVE_OFF;
// No substituted font: nothing is said.
texts.length = 0;
await vetFindings({ ...verdict(), info: { fonts: fonts.slice(2) } }, { liveUrl: `${u}/live/desktop`, copyBase: `${u}/cp`, dir: path.join(root, 'vet3'), client });
assert.ok(texts.length === 2 && texts.every((t) => !/free substitute/.test(t)));
srv.close();

// The first copy's fixer gets them on the pin.
const pins = [];
const fixer = async ([pin]) => { pins.push(pin); return [{ ...pin, fixed: { ok: false, why: 'no change was made', tokens: { in: 10, out: 10 } } }]; };
await autoFix({ result: 'fail', notes: [], info: { fonts }, reasons: [{ code: 'part-size-differs', detail: 'x', spots: [{ blockId: 'block-head', layout: 'desktop' }] }] }, { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true });
assert.deepEqual(pins[0]?.substitutes, [{ family: 'made-up-display', as: 'Archivo Narrow' }], 'handed to the fixer: ' + JSON.stringify(pins[0]));
pins.length = 0;
await autoFix({ result: 'fail', notes: [], info: {}, reasons: [{ code: 'part-size-differs', detail: 'x', spots: [{ blockId: 'block-head', layout: 'desktop' }] }] }, { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true });
assert.ok(pins.length === 1 && !('substitutes' in pins[0]), 'none to hand over: the pin is as before');
console.log('vet substitute fonts: ok');
process.exit(0);
