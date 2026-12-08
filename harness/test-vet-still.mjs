// A part our check said moves by itself on the live site, that holds perfectly still in every live frame the AI's look
// takes, is dropped without asking the model (ai-vet.mjs): Understood Mineral's heading, audit 2026-12-07, a false hold.
// One that does move on the live site is still asked about and never dropped from pictures.
// Usage: node test-vet-still.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './gate.mjs';
import { vetFindings } from './ai-vet.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-vet-still-'));
const page = (moving) => `<!doctype html><meta charset="utf-8"><style>body{margin:0}.b{position:absolute;left:40px;width:400px;height:200px;font:30px sans-serif}</style>
<div class="b" id="block-still" style="top:40px;background:#468">Precise &amp; Accurate</div>
<div class="b" id="block-move" style="top:300px">Moving</div>
${moving ? `<script>(function f(){document.getElementById('block-move').style.background='hsl('+Math.round(performance.now()/7)%360+',70%,50%)';requestAnimationFrame(f)})()</script>` : ''}`;
fs.mkdirSync(path.join(root, 'live'), { recursive: true }); fs.writeFileSync(path.join(root, 'live', 'desktop.html'), page(true));
fs.mkdirSync(path.join(root, 'cp'), { recursive: true }); fs.writeFileSync(path.join(root, 'cp', 'desktop.html'), page(false));
let asked = 0;
const client = { beta: { messages: { create: async () => { asked++; return { stop_reason: 'end_turn', model: 'stub', usage: {}, content: [{ type: 'text', text: JSON.stringify({ verdict: 'false-alarm', say: '', reason: 'stub' }) }] }; } } } };
process.env.PRESERVE_AI = 'on'; process.env.ANTHROPIC_API_KEY = 'x';
const srv = await serve(root), u = `http://127.0.0.1:${srv.address().port}`;
const spot = (b) => ({ blockId: b, layout: 'desktop', x: 0.5, y: 0.5 });
const v = { result: 'fail', notes: [], reasons: [{ code: 'widget-frozen', detail: 'widget-frozen', spots: [spot('block-still'), spot('block-move')] }] };
const out = await vetFindings(v, { liveUrl: `${u}/live/desktop`, copyBase: `${u}/cp`, dir: path.join(root, 'vet'), client });
srv.close();
assert.equal(asked, 1, 'only the part that moves on the live site is asked about');
assert.deepEqual(out.reasons[0].spots.map((s) => s.blockId), ['block-move'], 'the still one is dropped; the moving one stays (movement is never dropped from pictures)');
assert.equal(out.reasons[0].vettedOut[0].vet.model, 'measured');
console.log('vet-still: ok');
process.exit(0);
