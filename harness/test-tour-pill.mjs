// While a stop is open on a computer, the Tour pill becomes the Tour's controls: Back, the stop's title and place,
// Next and an end button (Jeremy, 2026-12-22). Phones keep the pill as it was. A note opened from the pill, the stop
// list or a pin pulses briefly; one opened from the note's own Back or Next doesn't.
// Usage: node test-tour-pill.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 't', credits: [{ role: 'Design', name: 'A Studio' }], spots: ['One', 'Two', 'Three'].map((t, i) => ({ id: 's' + i, sel: '#b' + i, x: 0.5, y: 0.5, title: 'Stop ' + t, body: 'Note ' + t + '.', area: ['#b' + i] })) };
const html = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;font:16px sans-serif">
${[0, 1, 2].map((i) => `<h2 id="b${i}" style="margin:${i ? 500 : 120}px 80px 0">Part ${i}</h2>`).join('')}<div style="height:1200px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => { r.setHeader('content-type', q.url === '/_p/tour.js' ? 'text/javascript' : 'text/html'); r.end(q.url === '/_p/tour.js' ? TOUR : html); }).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const shown = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }, s);
const ping = (p) => p.evaluate(() => document.querySelector('.pt-card')?.classList.contains('pt-ping'));

const desk = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await desk.goto(base); await desk.waitForTimeout(400);
assert.ok(await shown(desk, '.pt-pill:not(.pt-ctl)') && !(await shown(desk, '.pt-ctl')), 'closed: the usual pill');
await desk.click('.pt-pill:not(.pt-ctl)'); await desk.waitForTimeout(300);
await desk.getByRole('button', { name: 'Start tour' }).click(); await desk.waitForTimeout(1200);
// On a computer the note and the controls are one card (Jeremy, 2026-12-24): ← N of M → ✕ along the note's foot.
assert.equal(Math.round(await desk.evaluate(() => document.querySelector('.pt-dot').getBoundingClientRect().width)), 39, 'computers have the bigger pin (Jeremy, 2026-12-24)');
assert.ok(await shown(desk, '.pt-card .pt-cbar') && !(await shown(desk, '.pt-ctl')) && !(await shown(desk, '.pt-pill:not(.pt-ctl)')), 'a stop open: the controls are part of its note');
assert.equal(await desk.locator('.pt-card .pt-title .pt-num').textContent(), '1', 'the stop number sits in the title (Jeremy, 2026-12-24)'); assert.doesNotMatch(await desk.locator('.pt-cbar').textContent(), /of 3/, 'with its place in the Tour');
assert.ok(!(await ping(desk)), 'no ring around the note: it always opens in the same place (Jeremy, 2026-12-29)');
assert.equal(await desk.locator('.pt-cbar [aria-label=Back]').isDisabled(), true, 'no Back on the first stop');
await desk.click('.pt-cbar [aria-label=Next]'); await desk.waitForTimeout(1200);
assert.equal(await desk.locator('.pt-card .pt-title .pt-num').textContent(), '2', 'the stop number sits in the title (Jeremy, 2026-12-24)'); assert.doesNotMatch(await desk.locator('.pt-cbar').textContent(), /of 3/, 'Next opens the next stop');
assert.ok(!(await ping(desk)), 'without a pulse: the visitor is already looking at the note');
await desk.click('.pt-cbar [aria-label=Next]'); await desk.waitForTimeout(1200);
assert.equal(await desk.locator('.pt-card .pt-title .pt-num').textContent(), '3', 'the stop number sits in the title (Jeremy, 2026-12-24)'); assert.doesNotMatch(await desk.locator('.pt-cbar').textContent(), /of 3/, 'and the one after');
assert.equal(await desk.locator('.pt-cbar [aria-label="See the Team"]').textContent(), 'See the Team \u2192', 'on the last stop the button says See the Team (Jeremy, 2026-12-29)');
await desk.click('.pt-cbar [aria-label="End tour"]'); await desk.waitForTimeout(400);
assert.ok(!(await shown(desk, '.pt-card')) && await shown(desk, '.pt-pill:not(.pt-ctl)') && !(await shown(desk, '.pt-ctl')), 'ending closes the note and brings the pill back');
await desk.evaluate(() => document.querySelectorAll('.pt-dot')[1].click()); await desk.waitForTimeout(1200);
assert.ok(!(await ping(desk)), 'nor around a note opened from its pin');

const ph = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
await ph.goto(base); await ph.waitForTimeout(400);
assert.equal(Math.round(await ph.evaluate(() => document.querySelector('.pt-dot').getBoundingClientRect().width)), 26, 'phones keep the smaller pin (Jeremy, 2026-12-25)');
await ph.evaluate(() => document.querySelectorAll('.pt-dot')[0].click()); await ph.waitForTimeout(1200);
assert.ok(!(await shown(ph, '.pt-ctl')), 'on a phone the pill stays as it was');
assert.ok(await ph.locator('.pt-card .pt-next').count(), 'and the note keeps its Back and Next');
await browser.close(); server.close();
console.log('tour-pill: ok');
