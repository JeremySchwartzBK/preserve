// Runs refinement's fix step (fix-pins.mjs) on one pin against a saved copy, with the real model, and prints what it
// did and what it cost. The copy is worked on in a scratch folder; the original is left alone.
// Usage: node try-fix-pin.mjs <copyDir> <liveUrl> <layout> <blockId> "<note>" [outDir]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fixPins } from './fix-pins.mjs';
const [copyDir, liveUrl, layout, blockId, note, outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tryfix-'))] = process.argv.slice(2);
if (!note) { console.error('usage: node try-fix-pin.mjs <copyDir> <liveUrl> <layout> <blockId> "<note>" [outDir]'); process.exit(2); }
const work = path.join(outDir, 'copy');
fs.rmSync(work, { recursive: true, force: true }); fs.cpSync(copyDir, work, { recursive: true });
const pin = { block_id: blockId, layout, body: note, at: new Date().toISOString() };
process.env.PRESERVE_AI = 'on'; process.env.PRESERVE_FIX = 'on';
if (!process.env.ANTHROPIC_API_KEY) { console.error('ANTHROPIC_API_KEY is not set'); process.exit(2); }
// The public API, whatever ANTHROPIC_BASE_URL the shell carries (a Claude Code session sets its own).
const client = new (await import('@anthropic-ai/sdk')).default({ baseURL: 'https://api.anthropic.com', timeout: 180_000, maxRetries: 2 });
const t0 = Date.now();
const [r] = await fixPins([pin], { liveUrl, copyDir: work, dir: path.join(outDir, 'fix'), client, log: (m) => console.error(m) });
// Claude Opus 5.5 list prices per million tokens: input $4, output $20, cache read $0.20, cache write $5 (1.25x input).
const t = r.fixed?.tokens || {};
const cost = ((t.in || 0) * 4 + (t.out || 0) * 20 + (t.cacheRead || 0) * 0.2 + (t.cacheWrite || 0) * 5) / 1e6;
const out = { blockId, note, layout, kept: r.fixed?.kept ?? false, matches: r.fixed?.matches ?? null, summary: r.fixed?.summary ?? r.fixed?.error ?? null, cause: r.fixed?.cause ?? null, before: r.fixed?.before, after: r.fixed?.after, turns: r.fixed?.turns, tokens: t, costUsd: +cost.toFixed(2), minutes: +((Date.now() - t0) / 60000).toFixed(1), fix: r.fix || null, copy: work };
fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, fix: out.fix ? `${(out.fix.edits || []).length} edits, ${(out.fix.adds || []).length} adds` : null }, null, 1));
process.exit(0);
