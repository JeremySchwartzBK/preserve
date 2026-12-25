// The AI looks at every suspected issue before the person sees it (Jeremy, 2026-11-24, refinement rework item 2): it
// drops false alarms and says what real ones are in plain words. For each spot our check flagged, it gets frames of that
// part on the live site and in the copy, a few measurements, and our check's own sentence and detail, and answers whether
// the difference is real and, if so, one short sentence for the person.
// It only drops what pictures can show. How something moves (a drag, a hover, a timer, a menu) doesn't show in frames,
// so those findings are never dropped here, only described. Everything it decides is kept on the verdict (info.vetted)
// so we can audit it, and dropped spots stay in the verdict under `vettedOut`, never silently lost.
// Off unless PRESERVE_AI=on and ANTHROPIC_API_KEY is set; when off or when the API fails, findings go out as before.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './lib.mjs';
import { frames, sheet, aiEnabled, AI_MODEL } from './ai-pins.mjs';
import { MOVE_FAMILY } from './fix-menu.mjs';
import { spotMessage, HIDDEN } from '../app/review-messages.js';
import { ruleOff } from './rules.mjs';

// Fonts the Preserve shows in a free substitute on purpose, until the owner supplies the files or keeps the substitute
// in the Fonts step (verdict.info.fonts, written by the check). The AI's look and the first-copy fixer are told of
// them: a headline in such a font was called "a plainer, wider typeface than on your site" in the review, and the
// fixer spent a try concluding the saved font file was the wrong one and logged that as a cause to fix for every
// site (spot check 4 rerun, 2026-12-23). Which font shows is the owner's choice, never a finding.
// PRESERVE_OFF=substituteFontsSaid
export function substituteFonts(verdict) {
  if (ruleOff('substituteFontsSaid')) return [];
  const seen = new Map();
  for (const f of verdict?.info?.fonts || []) if (f && f.action === 'lookalike' && f.family && f.served_as && !seen.has(f.family)) seen.set(f.family, f.served_as);
  return [...seen].slice(0, 12).map(([family, as]) => ({ family, as }));
}
export const substitutesLine = (subs) => subs?.length ? `Fonts this Preserve shows in a free substitute on purpose (the owner picks fonts in a later step): ${subs.map((f) => `${f.family} shown as ${f.as}`).join('; ')}. A different typeface, or the small change in size and line breaks it brings, in text set in one of these is not a difference: leave it out of your answer and judge everything else.` : '';

const MAX_SPOTS = 12;   // per copy; the rest go out as before

const SYSTEM = `You help make Preserves: frozen copies of a designer's web page, saved as it looked at one moment. Our automated check compared the Preserve with the live site and flagged a spot as different. Before the site's owner sees it, you look at that spot and decide whether the difference is real.

The picture has two rows of frames of the spot, left to right about one second apart: the TOP row is the live site, the BOTTOM row is the Preserve. A row is missing when the spot could not be found on that side.

Fields:
- "verdict": "real" when the owner would see the difference and care; "false-alarm" when the two look the same to a person (tiny shifts, anti-aliasing, a slideshow simply on a different slide, a random or rotating image, content still loading on the live site, a pop-up, sign-up layer, cookie notice or announcement bar on the live site, which a Preserve leaves out on purpose, or a placeholder such as name@yourcompany.com, (555) 555-0100 or 123 Main Street where the live site shows a real email address, phone number or postal address, which a Preserve replaces on purpose); "unsure" when you can't tell from the pictures.
- "say": when real or unsure, ONE short sentence for the site's owner saying what is different, comparing "here" (the Preserve) with "your site". Plain words a designer uses, no technical terms (never: pixels, viewport, CSS, stylesheet, widget, DOM, render, element, block, div). Capitalize "Preserve". Write out numbers under ten. Don't guess at causes and don't promise a fix. Empty when false-alarm.
- "reason": one short sentence for our logs (the owner never sees it).`;

const SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['real', 'false-alarm', 'unsure'] },
    say: { type: 'string' },
    reason: { type: 'string' },
  },
  required: ['verdict', 'say', 'reason'],
  additionalProperties: false,
};

async function ask(client, r, spot, facts, picture, subs = []) {
  const res = await client.beta.messages.create({
    model: AI_MODEL, max_tokens: 2000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(picture).toString('base64') } },
      { type: 'text', text: `Layout: ${spot.layout}\nOur check says: ${JSON.stringify(spotMessage(r.code, 'part'))}\nCheck detail (for you): ${JSON.stringify(String(r.detail || '').slice(0, 400))}\nMeasurements of the spot: ${JSON.stringify(facts)}${subs.length ? '\n' + substitutesLine(subs) + ' If that is the only difference you see, answer "false-alarm".' : ''}` },
    ] }],
  });
  if (res.stop_reason === 'refusal') throw new Error('declined');
  return { ...JSON.parse(res.content.find((b) => b.type === 'text').text), model: res.model, tokens: { in: res.usage?.input_tokens ?? null, out: res.usage?.output_tokens ?? null } };
}

// verdict: the check's verdict (reasons with spots). copyBase: where the copy is served, without the layout.
// Returns the verdict with each looked-at spot carrying `vet`, false alarms moved to reason.vettedOut, reasons left with no
// spots dropped, and info.vetted counting what happened.
export async function vetFindings(verdict, { liveUrl, copyBase, dir, dry = false, client = null }) {
  if ((!dry && !aiEnabled()) || !verdict?.reasons?.length) return verdict;
  const todo = [];
  for (const r of verdict.reasons) if (!HIDDEN.has(r.code)) for (const s of r.spots || []) if (s.blockId && todo.length < MAX_SPOTS) todo.push([r, s]);
  if (!todo.length) return verdict;
  client ||= dry ? null : new (await import('@anthropic-ai/sdk')).default({ timeout: 90_000, maxRetries: 2 });
  fs.mkdirSync(dir, { recursive: true });
  const stats = { looked: 0, real: 0, falseAlarm: 0, unsure: 0, errors: 0, tokens: 0 };
  const subs = substituteFonts(verdict);
  const browser = await launch();
  try {
    for (const [i, [r, s]] of todo.entries()) {
      const pin = { block_id: s.blockId, layout: s.layout };
      const pd = path.join(dir, `vet${i}`); fs.mkdirSync(pd, { recursive: true });
      try {
        const live = await frames(browser, liveUrl, pin, pd, 'live');
        const copy = await frames(browser, `${copyBase.replace(/\/$/, '')}/${s.layout || 'desktop'}`, pin, pd, 'copy');
        if (!live.files.length && !copy.files.length) continue;
        const picture = await sheet([live.files, copy.files].filter((x) => x.length), path.join(pd, 'sheet.png'));
        if (dry) { s.vet = { dry: true, picture }; continue; }
        // A part said to move by itself that holds perfectly still in every live frame is a third look that didn't
        // find it moving: the check's two looks caught something passing (Understood Mineral's heading, audit
        // 2026-12-07, a false hold that four later looks never saw move). No need to ask about it.
        if (r.code === 'widget-frozen' && live.files.length >= 3 && live.facts.stepChangePct === 0) {
          stats.stillLive = (stats.stillLive || 0) + 1;
          s.vet = { verdict: 'false-alarm', say: '', reason: `held still in all ${live.files.length} frames of the live site`, model: 'measured' };
          continue;
        }
        const v = await ask(client, r, s, { liveSite: live.facts, preserve: copy.facts }, picture, subs);
        stats.looked++; stats.tokens += (v.tokens.in || 0) + (v.tokens.out || 0);
        // Movement doesn't show in frames: never dropped from pictures alone, only described.
        if (v.verdict === 'false-alarm' && MOVE_FAMILY[r.code]) v.verdict = 'unsure';
        stats[v.verdict === 'false-alarm' ? 'falseAlarm' : v.verdict]++;
        s.vet = { verdict: v.verdict, say: v.verdict === 'false-alarm' ? '' : String(v.say || '').trim().slice(0, 240), reason: v.reason, model: v.model };
      } catch (e) { stats.errors++; s.vet = { error: String(e.message || e).split('\n')[0].slice(0, 200) }; }
    }
  } finally { await browser.close(); }
  for (const r of verdict.reasons) {
    if (!r.spots?.length) continue;
    const out = r.spots.filter((s) => s.vet?.verdict === 'false-alarm');
    if (!out.length) continue;
    r.vettedOut = [...(r.vettedOut || []), ...out];
    r.spots = r.spots.filter((s) => s.vet?.verdict !== 'false-alarm');
  }
  // A finding the AI cleared everywhere it was seen no longer holds the copy back; it stays on record under vettedOut.
  const gone = verdict.reasons.filter((r) => r.vettedOut?.length && !r.spots.length);
  verdict.reasons = verdict.reasons.filter((r) => !gone.includes(r));
  (verdict.info ||= {}).vetted = { ...stats, clearedKinds: gone.map((r) => r.code), cleared: gone };
  if (verdict.result === 'fail' && !verdict.reasons.length) verdict.result = verdict.notes?.length ? 'ship-with-note' : 'pass';
  return verdict;
}
