// Preserve app screens: sign in, dashboard, new Preserve, review (look and feel, Tour, Talent, accept), Preserve details, plan.
// (A "Preserve" is what the code calls a copy; the word copy stays out of what people read, where it reads as page text.)
// Plain JS, no build step. Routes: #/ dashboard, #/new, #/copy/<id>, #/settings (#/plan, its old address, goes there).
import { store, PLANS } from './store.js';
import { GOOGLE, HOME } from './config.js';
import { spotMessage, pageMessage, groupMessage, HIDDEN } from './review-messages.js';
import { shell as frameShell, FRAMES, LINE_COLORS, CORNERS } from './embed-frame.js';
import { brandColorCss } from './brand-css.js';
if (!store.real) window.__store = store;   // demo mode only: browser tests read the demo's Preserves

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
// Confirmations. On the review screen they show at the top of the side panel, where the person is working, not at the
// bottom of the window under the Preserve (user testing, 2026-11-17). Elsewhere, and on narrow screens, bottom centre.
// undo: optional function; adds an Undo button and keeps the note up longer.
const toast = (t, undo) => {
  const el = $('#toast'), side = $('.side'), r = side?.getBoundingClientRect();
  const inSide = !!(r && r.width && innerWidth > 860 && r.bottom > 0);
  el.textContent = t; el.classList.toggle('in-side', inSide); el.classList.toggle('act', !!undo);
  if (undo) { const b = document.createElement('button'); b.className = 'undo'; b.textContent = 'Undo'; b.onclick = () => { el.classList.remove('show'); undo(); }; el.append(' ', b); }
  el.style.left = inSide ? `${r.left + r.width / 2}px` : ''; el.style.top = inSide ? `${Math.max(r.top, 0) + 14}px` : '';
  el.style.maxWidth = inSide ? `${r.width - 24}px` : '';
  el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), undo ? 6000 : 2600);
};
// A "Saved" tick next to the item just saved in the panel's lists (a pin, tour stop or answer). It fades by itself.
const markSaved = (m) => { view.saved = { ...m, until: Date.now() + 3200 }; };
const isSaved = (p) => !!(view.saved && Date.now() < view.saved.until
  && (view.saved.id ? String(view.saved.id) === String(p.id) : p.kind === view.saved.kind && p.body === view.saved.body));
// One line-icon set (Plum style, 2026-11-20): 16 px grid, 1.25 stroke, round ends.
const ICON_PATHS = {
  plus: '<path d="M8 3v10M3 8h10"/>',
  arrow: '<path d="M3 8h10M9 4l4 4-4 4"/>',
  check: '<path d="M3 8.5l3 3 7-7"/>',
  copy: '<rect x="5" y="5" width="9" height="9" rx="1.5"/><path d="M11 3.5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h.5"/>',
  back: '<path d="M13 8H3M7 4L3 8l4 4"/>',
  next: '<path d="M3 8h10M9 4l4 4-4 4"/>',
  more: '<circle cx="3.5" cy="8" r=".6"/><circle cx="8" cy="8" r=".6"/><circle cx="12.5" cy="8" r=".6"/>',
  download: '<path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10"/>',
};
const ic = (name, size = 14) => `<svg class="ico" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;
const COPY_ICON = ic('copy');
const CHECK_ICON = ic('check');
const SAVED_TICK = `<small class="saved" aria-live="polite">${ic('check', 12)} Saved</small>`;
const copyText = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(`${what} copied`); } catch { prompt(`Copy the ${what.toLowerCase()}:`, t); } };
const when = (iso) => { const d = (Date.now() - Date.parse(iso)) / 1000; return d < 60 ? 'just now' : d < 3600 ? `${Math.round(d / 60)} min ago` : d < 86400 ? `${Math.round(d / 3600)} h ago` : `${Math.round(d / 86400)} d ago`; };
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const STATUS = { processing: ['Pending', 'busy'], review: ['Ready to review', 'attn'], ready: ['Live', 'ok'], paused: ['Paused', 'muted'], archived: ['Archived', 'muted'], failed: ['Couldn’t preserve', 'bad'] };
// A Preserve our team is working on (Request Manual Review) is still in review, labeled for what's happening.
const WITH_TEAM_PILL = ['With our team', 'busy'];
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
// House style (Jeremy, 2026-10-27): in sentences, numbers under 10 are spelled out; labels and counters keep digits.
// Status names (Live, Archived, Pending…) are capitalized wherever they appear in a sentence.
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (n) => (n >= 0 && n < 10 ? NUM[n] : String(n));
const count = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Prices (platform/schema-payments.sql) are kept in cents: $25, or $25.50.
const usd = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const pay = () => store.pay?.() || { on: false };
// What the Accept button says once Accept is paid for (checkout sketches, 2026-12-16).
function acceptLabel(c) {
  if (!pay().on) return 'Accept Preserve';
  const q = store.acceptPrice(c), left = pay().left;
  if (q.fromGift) return `Accept, using one of your ${num(pay().gifts)} free Preserves`;
  if (q.fromBalance) return q.total ? `Accept for ${usd(q.total)}, using one of your ${num(left)} Preserves` : `Accept, using one of your ${num(left)} Preserves`;
  return `Accept for ${usd(q.total)}`;
}
// Unaccept is offered for a day after Accept on a Preserve paid for (Jeremy, 2026-12-15).
// 14 days to accept, from the email that said it was ready (schema-payments.sql accept_by). null: no deadline yet.
const offerEnded = (c) => !!c.acceptBy && new Date(c.acceptBy) <= new Date();
const acceptByLine = (c) => !c.acceptBy ? '' : offerEnded(c)
  ? '<p class="fine" id="accby">The 14 days to accept this Preserve have ended.</p>'
  : `<p class="fine" id="accby">Accept by ${esc(day(c.acceptBy))}.${c.pagesLateAt ? ' That includes three more days for the pages you added.' : ''}</p>`;
function unacceptUntil(c) {
  if (!pay().on || !c.acceptedAt || !['card', 'balance'].includes(c.paidWith)) return null;
  const until = new Date(new Date(c.acceptedAt).getTime() + pay().hours * 3600e3);
  return until > new Date() ? until : null;
}
const planFull = () => { const n = store.plan().copies; return n === 1 ? 'Your plan provides for one Live Preserve, which is currently in use.' : `Your plan provides for ${count(n, 'Live Preserve')}, which are all currently in use.`; };
// Dashboard thumbnails. The demo has pictures of its five test sites. A real Preserve shows its desktop still (made by
// the runner for each version, platform/runner.mjs): the version in review, or the accepted one. Only a Live one's
// still is public; any other needs the owner's signed link, fetched after the cards are drawn (fillThumbs).
const DEMO_THUMBS = ['minaab', 'breathpod', 'kosa', 'designforward', 'xanadu'];
const thumbV = (c) => (c.status === 'review' || c.status === 'processing' ? c.versions.at(-1)?.v : c.live);
const thumb = (c) => {
  if (!store.real) { const t = DEMO_THUMBS.find((s) => c.url.includes(s.replace('kosa', 'kosa.squarespace'))); return t ? { src: `thumbs/${t}.webp` } : null; }
  const v = thumbV(c);
  if (!v || c.status === 'failed') return null;
  const src = `${store.view}/c/${c.id}/desktop-still.webp?v=${v}`;
  return c.status === 'ready' ? { src } : { src, signed: true };
};
const thumbTokens = {};  // copy id -> { t, at }: signed links last 12 hours; one is asked for again after six
function fillThumbs(root) {
  root.querySelectorAll('img[data-still]').forEach((img) => {
    const id = img.dataset.still, have = thumbTokens[id];
    const show = (t) => { if (img.isConnected) img.src = `${img.dataset.src}&review=${encodeURIComponent(t || 1)}`; };
    if (have && Date.now() - have.at < 6 * 3600e3) return show(have.t);
    (store.reviewToken ? store.reviewToken(id).catch(() => null) : Promise.resolve(null)).then((t) => { thumbTokens[id] = { t, at: Date.now() }; show(t); });
  });
}
// Time estimate for a pending Preserve (Jeremy, 2026-11-24: a progress bar and the time until it's ready to review,
// as a range, instead of the steps). From production copy jobs, 2026-11-16 to 11-24 (146 finished): the median seconds
// to the end of each step the runner reports. A first copy takes about 23 minutes at the median, a refinement about 27
// (its check takes longer); one in ten takes over 50. The range is the middle estimate rounded down to five minutes,
// plus ten.
const STEP_END = { 'check-url': 5, 'capture-and-build': 205, export: 420, fonts: 420, scrub: 440, 'quality-check': 1360 };
const COPY_S = 1360, REFINE_EXTRA_S = 260, LONG_MIN = 55;
const demoSpeed = () => (store.real ? 1 : 60);   // the demo runs a minute of the real thing in a second
const etaSeen = {};                              // copy id -> highest progress shown, so the bar never goes backwards
function eta(c) {
  // With inner pages each page is made in turn (Jeremy, 2026-12-07), so the time is per page, and the steps repeat:
  // the estimate goes by time spent instead of the step.
  const j = c.job || {}, refine = (j.attempt || 1) > 1, pages = Math.max(1, c.pages?.length || 1), total = (COPY_S + (refine ? REFINE_EXTRA_S : 0)) * pages;
  const now = Date.now();
  let remS, doneS = 0, long = (j.tries || 0) > 1;   // tried again after a hiccup on our side
  if (j.state !== 'working' || !j.startedAt) {
    // Waiting in line: the jobs ahead, two made at a time (copy_queue, schema-queue.sql); unknown counts as none.
    const q = c.queue || { ahead: 0, working: 0, slots: 2 }, inLine = q.ahead + q.working;
    remS = total + (inLine < q.slots ? 0 : (Math.floor((inLine - q.slots) / q.slots) + 0.5) * COPY_S);
  } else {
    doneS = Math.max(0, (now - Date.parse(j.startedAt)) / 1000) * (j.speed ?? demoSpeed());
    const end = (STEP_END[j.step] ?? 5) + (refine && j.step === 'quality-check' ? REFINE_EXTRA_S : 0);
    remS = pages > 1 ? Math.max(total - doneS, 180) : Math.max(end - doneS, j.step === 'quality-check' ? 180 : 60) + (total - end);
    if (doneS / 60 > LONG_MIN * pages) long = true;
  }
  const pct = Math.max(etaSeen[c.id] || 0, j.state === 'working' ? Math.min(95, Math.max(5, (100 * doneS) / (doneS + remS))) : 3);
  etaSeen[c.id] = pct;
  // Until a job is under way past its capture, the time can't be told for this site: a plain range is given instead,
  // then "time left" once it's known better (Jeremy, 2026-12-09).
  const early = j.state !== 'working' || !j.startedAt || (pages > 1 ? doneS < 600 : ['check-url', 'capture-and-build'].includes(j.step || 'check-url'));
  const general = early && !long ? (refine ? 'Refinements usually take about half an hour, sometimes up to an hour'
    : pages > 1 ? 'Each page takes 30 to 90 minutes, depending on the site' : 'Preserves take 30 to 90 minutes, depending on the site') : null;
  return { pct, long, general, words: long ? null : rangeWords(remS / 60) };
}
// "about 20 to 30 minutes", "less than 10 minutes", "about four to five hours".
function rangeWords(m) {
  if (m < 10) return 'less than 10 minutes';
  if (m < 80) { const lo = Math.max(10, Math.floor(m / 5) * 5); return `about ${lo} to ${lo + 10} minutes`; }
  const h = Math.max(1, Math.floor(m / 60));
  return `about ${num(h)} to ${num(h + 1)} hours`;
}
const etaLine = (e) => (e.general || (e.long ? 'Taking longer than usual' : `${cap(e.words)} left`));
// Just after starting a Preserve or a refinement: back to the dashboard, with a note that it's underway. It closes with
// its button or a click anywhere outside it (Jeremy, 2026-11-24).
function underwayCard(c, refine, then) {
  const dlg = $('#cdlg');
  const e = c ? eta(c) : { general: refine ? 'Refinements usually take about half an hour, sometimes up to an hour' : 'Preserves take 30 to 90 minutes, depending on the site' };
  dlg.innerHTML = `<form method="dialog" class="underway"><h2>Your ${refine ? 'refinement' : 'Preserve'} is underway</h2>
    <p class="sub">${e.general ? `${e.general}.` : e.long ? 'It’s taking a little longer than usual.' : `It should be ready to review in ${e.words}.`} We’ll email you when it’s ready.</p>
    <div class="row end"><button class="btn" value="ok">Got it</button></div></form>`;
  dlg.returnValue = '';
  dlg.onclick = (ev) => { if (ev.target === dlg) dlg.close(); };   // a click on the backdrop
  dlg.onclose = () => { dlg.onclick = null; if (routeWaiting) { routeWaiting = false; setTimeout(route); } then?.(); };
  dlg.showModal();
}
// A still that isn't made yet (a new Preserve, or one the runner hasn't reached) falls back to the name.
const noShot = (img) => { const d = document.createElement('div'); d.className = 'noshot'; d.textContent = img.alt; img.replaceWith(d); };
window.preserveNoShot = noShot;

// Signing out lands on the home page, preserve.studio (Jeremy, 2026-12-21). The demo stays in the app: it has no
// account to leave, and the sign-in screen is where it starts again.
async function signOut() {
  await store.signOut();
  if (store.real) location.href = HOME; else location.hash = '#/';
}

function shell(body, { back } = {}) {
  app.innerHTML = `<header class="top"><a href="#/" class="brand">Preserve</a>
    <nav>${back ? `<a href="${back}" class="back">${ic('back')} Dashboard</a>` : ''}<a href="#/settings">Settings</a>
    <button class="link" id="out">Sign out</button></nav></header>
    <main>${body}</main>
    <dialog id="cdlg"></dialog>
    ${store.real ? '' : '<div class="demo-bar">Demo: everything here is stored only in this browser, and new Preserves are simulated. <button class="link" id="reset">Reset demo</button></div>'}`;
  $('#out').onclick = signOut;
  if ($('#reset')) $('#reset').onclick = () => { store.reset(); location.hash = '#/'; };
  readyTitle();
}

// A confirmation card (instead of the browser's confirm box). Resolves true when the main button is pressed.
// While it is open, background refreshes don't redraw the screen underneath it (see route()).
// choices: [{ value, label, ok }], one picked (the first to start); the card then answers the picked value, or false.
function confirmCard({ title, warn, body, points, choices, ok, cancel = 'Cancel', danger }) {
  return new Promise((done) => {
    const dlg = $('#cdlg');
    dlg.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${warn ? `<p class="note">${esc(warn)}</p>` : ''}${body ? `<p class="sub">${esc(body)}</p>` : ''}${points ? `<ul class="sub points">${points.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${choices ? `<div class="choices">${choices.map((c, i) => `<label class="choice"><input type="radio" name="pick" value="${esc(String(c.value))}"${i ? '' : ' checked'}> <span>${esc(c.label)}</span></label>`).join('')}</div>` : ''}
      <div class="row end"><button class="btn secondary" value="cancel">${esc(cancel)}</button><button class="btn ${danger ? 'danger solid' : ''}" value="ok" id="cdok">${esc(choices?.[0]?.ok || ok)}</button></div></form>`;
    if (choices) dlg.querySelectorAll('[name=pick]').forEach((r, i) => (r.onchange = () => { $('#cdok').textContent = choices[i].ok || ok; }));
    dlg.returnValue = '';
    dlg.onclose = () => {
      const yes = dlg.returnValue === 'ok';
      done(yes && choices ? choices[[...dlg.querySelectorAll('[name=pick]')].findIndex((r) => r.checked)]?.value ?? false : yes);
      if (routeWaiting) { routeWaiting = false; setTimeout(route); } };
    dlg.showModal();
  });
}
// "Copy embed code": three codes. Desktop and Phone always show that layout (a case-study page can show both); Auto
// picks by the frame's width.
let embedFrame = null;  // the last frame picked, kept while the app is open; until then the studio's default (Settings)
// "My brand color" (plan doc, Dec 14): the brand's Tour navigation color, as applied, else as being picked.
const brandAccent = () => { const b = store.brand?.(); const a = b?.applied?.accent || brandDraft?.accent || b?.accent; return HEX6.test(a || '') ? a.toLowerCase() : null; };
const lineColors = () => (brandAccent() ? [...LINE_COLORS, ['My brand color', 'brand']] : LINE_COLORS);
const frameOf = (f) => ({ ...f, color: f.color === 'brand' ? brandAccent() || LINE_COLORS[0][1] : f.color });
const studioFrame = () => { const d = store.embedDefault?.(); return d ? { ...d, color: d.color === 'brand' && !brandAccent() ? LINE_COLORS[0][1] : d.color } : { kind: 'none', color: LINE_COLORS[0][1], corners: 'subtle' }; };
const swatch = (h) => (h === 'brand' ? brandAccent() : h);
function framePicker(f) {
  return `<div class="framepick">${FRAMES.map(([k, t]) => `<button type="button" class="btn small ${k === f.kind ? '' : 'secondary'}" data-fr="${k}">${t}</button>`).join('')}</div>
    ${f.kind === 'line' ? `<div class="framecolors">${lineColors().map(([n, h]) => `<button type="button" aria-label="${n}" title="${n}" data-fc="${h}" style="background:${swatch(h)}" class="${h === f.color ? 'on' : ''}${h === 'brand' ? ' fbrand' : ''}"></button>${h === 'brand' ? '<span class="fbrandname">My brand color</span>' : ''}`).join('')}</div>` : ''}
    <p class="fgroup">Corners</p><div class="framepick">${CORNERS.map(([k, t]) => `<button type="button" class="btn small ${k === f.corners ? '' : 'secondary'}" data-co="${k}">${t}</button>`).join('')}</div>`;
}
function wireFramePicker(box, get, put) {
  box.querySelectorAll('[data-fr]').forEach((b) => (b.onclick = () => put({ ...get(), kind: b.dataset.fr })));
  box.querySelectorAll('[data-co]').forEach((b) => (b.onclick = () => put({ ...get(), corners: b.dataset.co })));
  box.querySelectorAll('[data-fc]').forEach((b) => (b.onclick = () => put({ ...get(), color: b.dataset.fc })));
}
// Lightbox (thread "Open Preserves in a lightbox", Jeremy 2026-12-29): one line the designer pastes once on their site;
// then any link to a Preserve opens over their page (platform/lightbox/lightbox.js, served by the viewer).
const lightboxCode = () => `<script src="${store.view}/_p/lightbox.js" defer></script>`;
const LIGHTBOX_GUIDE = `${HOME}/help/open-in-a-lightbox/`;
// "Download image": the top of the Preserve as it looks on a computer (its desktop still, cropped to a 16:10 first
// screen), as a JPEG most site builders take.
async function downloadStill(c) {
  try {
    const r = await fetch(`${store.view}/c/${c.id}/desktop-still.webp`, { mode: 'cors' });
    if (!r.ok) throw new Error(String(r.status));
    const img = await createImageBitmap(await r.blob());
    const w = img.width, h = Math.min(img.height, Math.round(w * 10 / 16));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.9));
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${c.name || c.id}.jpg`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return null;
  } catch { return 'The image couldn’t be made just now. Try again in a minute.'; }
}
function embedCard(c) {
  const dlg = $('#cdlg');
  if (!embedFrame) embedFrame = studioFrame();
  // Auto (layout by frame width) was dropped 2026-11-18 (Jeremy: a Preserve shouldn't switch layout by device). Auto codes
  // already pasted on sites keep working: the code itself picks the layout, and the viewer serves both.
  const LABEL = { desktop: 'Desktop embed', phone: 'Phone embed' };
  const LB = { link: 'Link', code: 'Lightbox code' };
  const draw = () => {
    const mini = (l, w, h) => framePreview(embedFrame, l, w, h);
    dlg.innerHTML = `<form method="dialog"><h2>Copy embed code</h2><p class="sub">Paste this code on your site to embed the Preserve. Note: The frame you choose becomes part of the embed code, so future updates to the frame will <em>not</em> change embeds you’ve already set up.</p>
    <p class="fgroup">Frame</p>
    ${framePicker(embedFrame)}
    <div class="frameprev">${mini('desktop', 220, 140)}${mini('phone', 84, 150)}</div>
    <div class="row" style="flex-wrap:wrap">${Object.entries(LABEL).map(([l, t]) => `<button type="button" class="btn small" data-emb="${l}">${COPY_ICON}<span>${t}</span></button>`).join('')}</div>
    <p class="fine copied" id="copied" aria-live="polite"></p>
    <div class="lbox">
    <h3>Or open it in a lightbox</h3>
    <p class="sub">Link any picture, button or text on your site to this Preserve’s link. Paste the lightbox code once on your site, and the Preserve opens over your page instead of in a new one. <a href="${esc(LIGHTBOX_GUIDE)}" target="_blank" rel="noopener">Where to paste it</a> on Squarespace, Webflow, Wix, WordPress and more.</p>
    <div class="row" style="flex-wrap:wrap">${Object.entries(LB).map(([k, t]) => `<button type="button" class="btn small" data-lb="${k}">${COPY_ICON}<span>${t}</span></button>`).join('')}<button type="button" class="btn small secondary" id="lbimg">${ic('download')}<span>Download image</span></button></div>
    <p class="fine" id="lbnote" aria-live="polite">The image is the top of your Preserve on a computer, to link from your portfolio. Any picture of your own works too.</p>
    </div>
    <div class="row end"><button class="btn secondary" value="">Done</button></div></form>`;
    wireFramePicker(dlg, () => embedFrame, (f) => { embedFrame = f; draw(); });
    wire(); wireLightbox();
  };
  const wire = () => {
  // Copying keeps the card open: the button turns into a tick for a moment and the line below says what to do next.
  dlg.querySelectorAll('[data-emb]').forEach((b) => (b.onclick = async () => {
    const l = b.dataset.emb, code = store.embed(c, l, frameOf(embedFrame));
    try { await navigator.clipboard.writeText(code); } catch { prompt(`Copy the ${LABEL[l].toLowerCase()} code:`, code); return; }
    dlg.querySelectorAll('[data-emb]').forEach((x) => { x.classList.remove('done'); x.innerHTML = `${COPY_ICON}<span>${LABEL[x.dataset.emb]}</span>`; });
    b.classList.add('done'); b.innerHTML = `${CHECK_ICON}<span>Copied</span>`;
    $('#copied', dlg).textContent = `${LABEL[l]} code copied. Paste it where your site lets you add HTML or embed code.`;
    clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('done'); b.innerHTML = `${COPY_ICON}<span>${LABEL[l]}</span>`; }, 2500);
  }));
  };
  const wireLightbox = () => {
  // The lightbox code is the same for every Preserve, and served by us, so fixes reach every site that pasted it.
  dlg.querySelectorAll('[data-lb]').forEach((b) => (b.onclick = async () => {
    const k = b.dataset.lb, text = k === 'link' ? store.link(c) : lightboxCode();
    try { await navigator.clipboard.writeText(text); } catch { prompt(`Copy the ${LB[k].toLowerCase()}:`, text); return; }
    dlg.querySelectorAll('[data-lb]').forEach((x) => { x.classList.remove('done'); x.innerHTML = `${COPY_ICON}<span>${LB[x.dataset.lb]}</span>`; });
    b.classList.add('done'); b.innerHTML = `${CHECK_ICON}<span>Copied</span>`;
    $('#lbnote', dlg).textContent = k === 'link' ? 'Link copied. Link a picture, button or text on your site to it.' : 'Lightbox code copied. Paste it once in your site’s code settings, then link anything to this Preserve.';
    clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('done'); b.innerHTML = `${COPY_ICON}<span>${LB[k]}</span>`; }, 2500);
  }));
  dlg.querySelector('#lbimg').onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    const err = await downloadStill(c);
    b.disabled = false;
    if (err) $('#lbnote', dlg).textContent = err;
  };
  };
  draw();
  dlg.returnValue = '';
  dlg.onclose = () => { if (routeWaiting) { routeWaiting = false; setTimeout(route); } };
  dlg.showModal();
}
// Adobe Fonts connection (platform/schema-adobe.sql; Jeremy 2026-11-22). Once per studio the designer pastes their
// Adobe Fonts API token; Preserves then show Adobe's fonts, loaded from Adobe, with the lookalike behind each one.
const ADOBE_TOKENS = 'https://typekit.com/account/tokens';   // Adobe's API docs (fonts.adobe.com/docs/api/auth)
const adobeFaces = (f) => (f.faces?.length ? f.faces.map((x) => x.family) : [f.id]);
const adobeHas = (f) => { const a = store.adobe?.(); return f.holder === 'platform' && a?.state === 'ok' && adobeFaces(f).some((x) => a.families?.[x]?.css); };
// An Adobe font the person's Adobe plan doesn't include (Adobe refused to add it): its row says so (Jeremy, 2026-11-23).
const adobeNotInPlan = (f) => { const a = store.adobe?.(); return f.holder === 'platform' && a?.state === 'ok' && adobeFaces(f).some((x) => a.families?.[x]?.plan === false); };
const usesAdobe = (c) => (c.fonts || []).some((f) => f.holder === 'platform');
// Before Adobe is connected (Jeremy, 2026-12-01), the review shows the real Adobe fonts, loaded the way the live site
// loads them (runner/adobe.mjs adobeLive), until the person says they have no Adobe account for this Preserve: that
// sets each Adobe font to its substitute. Visitors never see the real fonts without a connection: an accepted
// Preserve shows the substitutes then.
const adobeNoAccount = (c) => (c.fonts || []).some((f) => f.holder === 'platform' && f.decision === 'lookalike');
const adobeReal = (c) => store.adobe?.()?.state !== 'ok' && !adobeNoAccount(c) && (c.fonts || []).some((f) => f.holder === 'platform' && (f.faces || []).some((x) => x.live));
function adobeCard(c, { found = false } = {}) {
  const dlg = $('#cdlg');
  const names = [...new Set((c?.fonts || []).filter((f) => f.holder === 'platform').map((f) => f.name))];
  dlg.innerHTML = `<form method="dialog" class="adobe"><h2>Show your Adobe fonts</h2>
    <p class="sub">${names.length ? `Your site uses ${names.length === 1 ? 'an Adobe font' : 'Adobe fonts'}: ${esc(names.join(', '))}. ` : found ? 'This page uses Adobe fonts. ' : ''}If you have Adobe Creative Cloud, connect it once and your Preserves show your Adobe fonts instead of substitutes.</p>
    <ol class="steps"><li><a href="${ADOBE_TOKENS}" target="_blank" rel="noopener">Go to your Adobe Fonts API token page</a> and sign in with your Adobe account.</li>
      <li>Click “Make me a new API token”.</li><li>Copy the token and paste it here.</li></ol>
    <input id="adkey" autocomplete="off" spellcheck="false" placeholder="Paste your token" aria-label="Adobe Fonts API token">
    <p class="fine bad" id="aderr" aria-live="polite"></p>
    <p class="fine">We use it only to add the fonts your Preserves use to a web project called Preserve in your Adobe account. Adobe serves the fonts. If your Adobe subscription ends, your Preserves switch to substitutes.</p>
    <div class="row end"><button class="btn secondary" value="later">Not now</button><button class="btn" type="button" id="adgo">Connect</button></div></form>`;
  dlg.returnValue = '';
  $('#adgo', dlg).onclick = async () => {
    const b = $('#adgo', dlg); b.disabled = true; b.textContent = 'Connecting…';
    const err = await store.connectAdobe($('#adkey', dlg).value);
    if (err) { $('#aderr', dlg).textContent = err; b.disabled = false; b.textContent = 'Connect'; return; }
    dlg.close('ok');
    // The one question (all or nothing, never per Preserve): accepted Preserves stay as they are unless the person says yes.
    const accepted = store.copies().filter((x) => ['ready', 'paused', 'archived'].includes(x.status) && usesAdobe(x)).length;
    if (accepted && store.adobe()?.acceptedToo == null) {
      const yes = await confirmCard({ title: 'Switch your accepted Preserves too?', body: `${cap(count(accepted, 'accepted Preserve'))} ${accepted === 1 ? 'uses' : 'use'} substitutes for Adobe fonts. Switch ${accepted === 1 ? 'it' : 'them all'} to your Adobe fonts? Nothing else about ${accepted === 1 ? 'it' : 'them'} changes.`, ok: accepted === 1 ? 'Switch it' : 'Switch them all', cancel: 'Leave them as they are' });
      store.setAdobeAcceptedToo(yes);
    }
    toast('Connected. Your Adobe fonts appear in a few minutes.');
  };
  dlg.onclose = () => { if (dlg.returnValue === 'later') adobeLater(true); if (routeWaiting) { routeWaiting = false; setTimeout(route); } };
  dlg.showModal();
  setTimeout(() => $('#adkey', dlg)?.focus(), 0);
}
// "Not now" is remembered on this device; the Fonts step keeps a Connect button, and the plan page has it too.
const adobeLater = (set) => { try { if (set) localStorage.setItem('preserve-adobe-later', '1'); return localStorage.getItem('preserve-adobe-later') === '1'; } catch { return !!set; } };
const confirmDelete = () => confirmCard({ title: 'Confirm Deletion', body: 'Once a Preserve is deleted it can’t be recovered and its links and embed codes will stop working.', ok: 'Delete', danger: true });

// 1. Sign in ---------------------------------------------------------------------------------------------------
function signIn({ email = '', note = '' } = {}) {
  app.innerHTML = `<div class="signin"><div class="card narrow">
    <h1>Preserve</h1>${note ? `<p class="note">${esc(note)}</p>` : '<p class="lede">Preserve the sites you’ve designed as live, interactive pages for your portfolio. Fast, private, and they never break.</p>'}
    ${!store.real || GOOGLE ? '<button class="btn wide google" id="g"><span>G</span> Continue with Google</button><div class="or">or</div>' : ''}
    <form id="f"><label>Email<input type="email" id="email" required placeholder="you@studio.com" value="${esc(email)}"></label>
    <button class="btn wide secondary">Email me a sign-in link</button></form>
    <p class="fine">No password. New here? The same buttons create your account.</p></div></div>
    <p class="err" id="err" hidden></p>
    ${store.real ? '' : '<div class="demo-bar">Demo: sign-in is simulated and everything stays in this browser.</div>'}`;
  const fail = (m) => { $('#err').textContent = m; $('#err').hidden = false; };
  if ($('#g')) $('#g').onclick = async () => { if (!store.real) { store.signIn('designer@studio.com', 'Jordan'); location.hash = '#/'; return; } const err = await store.signInGoogle(); if (err) fail(err); };
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const em = $('#email').value;
    if (store.real) { const err = await store.signIn(em); if (err) return fail(err); }
    app.innerHTML = `<div class="signin"><div class="card narrow"><h1>Check your email</h1><p class="lede">We sent a sign-in link to <b>${esc(em)}</b>. Use it in this browser. It works once and expires in an hour.</p>${store.real ? '' : '<button class="btn wide" id="go">Use the link (demo)</button>'}</div></div>`;
    if (!store.real) $('#go').onclick = () => { store.signIn(em); location.hash = '#/'; };
  };
}

// 2. Dashboard -------------------------------------------------------------------------------------------------
// Newest first, 20 to a page, with a search (site title and address) and a filter by state. The list redraws on its
// own, so typing in the search box or a background refresh never loses the search box's focus.
const PAGE = 20;
const FILTERS = [['all', 'All'], ['live', 'Live'], ['review', 'Ready to review'], ['pending', 'Pending'], ['archived', 'Archived']];
const inFilter = (c, f) => f === 'all' || (f === 'live' ? ['ready', 'paused'].includes(c.status) : f === 'pending' ? c.status === 'processing' : c.status === f);
const hostOf = (c) => new URL(c.url).hostname.replace(/^www\./, '');
let dash = { q: '', filter: 'all', page: 0 };

let etaTimer = null;
function dashboard() {
  clearInterval(etaTimer);
  etaTimer = setInterval(() => { if ($('#dashq') && !$('#cdlg').open && store.copies().some((c) => c.status === 'processing')) drawList(); else if (!$('#dashq')) clearInterval(etaTimer); }, store.real ? 30000 : 1000);
  if ($('#dashq')) { refreshHeader(); drawList(); return; }
  shell(`<div class="head"><div><h1>Your Preserves</h1><p class="sub" id="cap"></p></div><a href="#/new" class="btn">${ic('plus')} New Preserve</a></div>
    <div class="dashbar"><input id="dashq" type="search" placeholder="Search by site name or address" value="${esc(dash.q)}" aria-label="Search your Preserves">
      <div class="seg" id="filt">${FILTERS.map(([k, l]) => `<button data-f="${k}" class="${dash.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <section class="grid" id="list"></section><nav class="pager" id="pager"></nav>`);
  $('#dashq').oninput = () => { dash.q = $('#dashq').value; dash.page = 0; drawList(); };
  app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { dash.filter = b.dataset.f; dash.page = 0; app.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); drawList(); }));
  drawList();
}

const active = (c) => (c.status === 'review' || c.status === 'processing' ? 1 : 0);
function drawList() {
  const plan = store.plan();
  // Once Accept is paid for there are no plans: the count of Live ones, and any Preserves left from a pack.
  $('#cap').textContent = pay().on ? `${plural(store.liveCount(), 'Live Preserve')}${pay().gifts ? ` · ${cap(count(pay().gifts, 'free Preserve'))} remaining` : ''}${pay().left ? ` · ${cap(count(pay().left, 'Preserve'))} remaining` : ''}`
    : plan.copies >= 100000 ? `${plural(store.liveCount(), 'Live Preserve')} · ${plan.name} plan` : `${store.liveCount()} of ${plan.copies} Live on your ${plan.name} plan`;
  const q = dash.q.trim().toLowerCase();
  // Ready to review and in progress first, newest first: a Preserve just started used to sit below every one waiting for
  // review (Jeremy, 2026-12-09); then the rest, newest first.
  const all = store.copies().filter((c) => c.status !== 'deleted')
    .sort((a, b) => active(b) - active(a) || b.created.localeCompare(a.created));
  // With nothing to search or sort, the search box and filters are hidden, leaving New Preserve as the one thing to do
  // (product QA, 2026-12-09; Jeremy agreed).
  app.querySelector('.dashbar').hidden = !all.length;
  const shown = all.filter((c) => inFilter(c, dash.filter) && (!q || c.title.toLowerCase().includes(q) || c.url.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  dash.page = Math.min(dash.page, pages - 1);
  // Only cards that changed are redrawn. The list redraws on every refresh (every few seconds while a Preserve is being
  // made), and redrawing them all reloaded every picture, which flashed white in Safari (Jeremy, 2026-12-09).
  const html = shown.slice(dash.page * PAGE, (dash.page + 1) * PAGE).map(card), list = $('#list');
  if (!html.length) list.innerHTML = `<p class="sub">${all.length ? 'No Preserves match.' : 'No Preserves yet. Make your first one.'}</p>`;
  else {
    if (list.firstElementChild && list.firstElementChild._html === undefined) list.innerHTML = '';
    const tpl = document.createElement('template');
    html.forEach((h, i) => {
      const el = list.children[i];
      if (el && el._html === h) return;
      tpl.innerHTML = h.trim(); const fresh = tpl.content.firstElementChild; fresh._html = h;
      if (el) el.replaceWith(fresh); else list.append(fresh);
      fillThumbs(fresh);
    });
    while (list.children.length > html.length) list.lastElementChild.remove();
  }
  $('#pager').innerHTML = pages > 1 ? `<button class="btn small secondary" data-pg="-1" ${dash.page ? '' : 'disabled'}>${ic('back')} Newer</button><span class="sub">Page ${dash.page + 1} of ${pages}</span><button class="btn small secondary" data-pg="1" ${dash.page < pages - 1 ? '' : 'disabled'}>Older ${ic('next')}</button>` : '';
  app.querySelectorAll('[data-pg]').forEach((b) => (b.onclick = () => { dash.page += +b.dataset.pg; drawList(); scrollTo(0, 0); }));
  app.querySelectorAll('[data-link]').forEach((b) => (b.onclick = () => copyText(store.link(store.copy(b.dataset.link)), 'Link')));
  app.querySelectorAll('[data-embed]').forEach((b) => (b.onclick = () => embedCard(store.copy(b.dataset.embed))));
  app.querySelectorAll('[data-live]').forEach((b) => (b.onchange = async () => {
    const id = b.dataset.live, err = await store.setStatus(id, b.checked ? 'ready' : 'archived');
    if (err) { b.checked = !b.checked; toast(err); return; }
    if (b.checked) toast('Live again');
    else toast('Archived. Its link now shows “preview paused”.', async () => { const e2 = await store.setStatus(id, 'ready'); toast(e2 || 'Live again'); });
  }));
  app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { if (await confirmDelete()) { await store.remove(b.dataset.del); toast('Deleted'); } }));
  // Clicking a pending picture opens nothing, only a short note (Jeremy, 2026-11-24).
  app.querySelectorAll('[data-pending]').forEach((b) => (b.onclick = () => { const e = eta(store.copy(b.dataset.pending)); toast(e.general ? `Still working. ${e.general}.` : e.long ? 'Still working. It’s taking longer than usual.' : `Still working, ${e.words} left.`); }));
  // A failed Preserve has nothing to keep, so Remove needs no confirmation.
  app.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = async () => { await store.remove(b.dataset.rm); toast('Removed'); }));
  app.querySelectorAll('[data-readdr]').forEach((b) => (b.onclick = () => { const c = store.copy(b.dataset.readdr); newFrom = { url: c.url, replace: c.id }; location.hash = '#/new'; }));
}

const shotOf = (c, t) => {
  const img = t ? `<img ${t.signed ? `data-still="${c.id}" data-src="${esc(t.src)}"` : `src="${esc(t.src)}"`} alt="${esc(c.title)}" loading="lazy" onerror="preserveNoShot(this)">` : `<div class="noshot">${esc(c.title)}</div>`;
  if (c.status === 'processing') return `<button type="button" class="shot" data-pending="${c.id}" aria-label="${esc(c.title)}: still working">${img}<div class="veil"><div class="spin"></div></div></button>`;
  if (c.status === 'failed') return `<div class="shot">${img}</div>`;
  return `<a href="#/copy/${c.id}" class="shot">${img}</a>`;
};
// Failed (Jeremy, 2026-11-24): a site we don't cover yet says we'll let them know (no platform named); an address we
// can't open says why and lets the person fix it; anything on our side says
// we're on it (it has already been tried twice, runner.mjs).
const failedBody = (c) => c.failKind === 'unsupported'
  ? `<p class="fail"><b>We can’t preserve this site yet</b>We’ll let you know when we’ve expanded coverage to this site.</p><div class="actions"><button class="btn small secondary" data-rm="${c.id}">Remove</button></div>`
  : c.failKind === 'address'
  ? `<p class="fail"><b>We couldn’t open this page</b>${esc(c.message || '')}</p><div class="actions"><button class="btn small" data-readdr="${c.id}">Edit address</button><button class="btn small secondary" data-rm="${c.id}">Remove</button></div>`
  : `<p class="fail"><b>We couldn’t finish this Preserve</b>We’ve been told and we’re on it.</p><div class="actions"><button class="btn small secondary" data-rm="${c.id}">Remove</button></div>`;
function card(c) {
  const [label, tone] = c.manualReviewAt && c.status === 'review' ? WITH_TEAM_PILL : STATUS[c.status] || ['', 'muted'];
  const t = thumb(c);
  const accepted = ['ready', 'paused', 'archived'].includes(c.status);
  const del = `<button class="link danger" data-del="${c.id}">Delete</button>`;
  // A pending or failed Preserve has no page to open (Jeremy, 2026-11-24): its picture only shows how it's going.
  // An accepted Preserve's View opens what visitors see, in a new tab, like View on its Share tab (Jeremy, 2026-12-21).
  const pending = c.status === 'processing', open = !pending && c.status !== 'failed', e = pending ? eta(c) : null;
  return `<article class="copy">
    ${shotOf(c, t)}
    <div class="meta">${open ? `<a href="#/copy/${c.id}" class="title">` : '<span class="title">'}${c.status === 'review' ? '<i class="dot" aria-hidden="true"></i>' : ''}${esc(c.title)}${open ? '</a>' : '</span>'}<span class="pill ${tone}">${label}</span></div>
    <div class="sub">${esc(hostOf(c))} · ${day(c.created)}</div>
    ${pending ? `<div class="eta"><div class="bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(e.pct)}"><i style="width:${e.pct.toFixed(1)}%"></i></div><p class="sub">${e.long ? 'We’re investigating why your Preserve is taking longer than usual.' : etaLine(e)}</p></div>` : ''}
    ${c.refineFailed ? '<p class="note small">This refinement didn’t finish and we’re investigating.</p>' : ''}
    ${accepted ? `<div class="actions"><button class="btn small" data-link="${c.id}">Copy link</button><button class="btn small secondary" data-embed="${c.id}">Copy embed code</button><a class="btn small secondary" href="${esc(store.link(c))}" target="_blank" rel="noopener">View</a></div>
      <div class="actions minor"><label class="switch"><input type="checkbox" data-live="${c.id}" ${c.status === 'archived' ? '' : 'checked'}><span class="knob"></span><span class="on">Live</span><span class="off">Archived</span></label>
        <a class="link" href="#/copy/${c.id}">Manage</a><span class="push"></span>${del}</div>`
      : c.status === 'review' ? `<div class="actions"><a class="btn small" href="#/copy/${c.id}">Review</a></div><div class="actions minor">${del}</div>`
      : c.status === 'failed' ? failedBody(c) : ''}
  </article>`;
}

// 3. New Preserve ----------------------------------------------------------------------------------------------
// The address is checked at once (is the page there, public and on Squarespace?) and a problem is said right here, so a
// Preserve that can't work never reaches the dashboard. Then it's back to the dashboard with a note that it's underway
// (Jeremy, 2026-11-24; the screen of steps is gone). newFrom: "Edit address" on a failed card fills in its address and
// removes that card once the new one starts.
let newFrom = null;
// Draw the dashboard now (the hash change redraws later, once the note on top of it closes).
const goDashboard = () => { history.pushState(null, '', '#/'); dashboard(); };
// Every way to start a Preserve asks people to agree to the Terms of Use, once they are live (config.js TERMS_VERSION;
// Jeremy 2026-12-30). The terms carry the one promise about fonts that review used to ask for each font; the database
// records the version with the Preserve (platform/schema-terms.sql).
const termsLine = () => (store.terms?.() ? `<p class="fine terms">By starting a Preserve, you agree to our <a href="${HOME}/terms/" target="_blank" rel="noopener">Terms of Use</a>, including that you have the right to use the fonts on the pages you preserve.</p>` : '');
function newCopy() {
  // Already on screen: leave it alone. Every background refresh redraws the current screen, and this one used to be
  // drawn again from scratch, wiping the address being typed (every 5 seconds while another Preserve was being made,
  // and on coming back to the tab; product QA, 2026-12-09).
  if ($('#newpf')) return;
  const from = newFrom;
  if (!store.me()) return guestCards(from);
  const etaWords = 'It usually takes 30 to 90 minutes, depending on the site. We’ll email you when it’s ready to review.';
  shell(`<div class="card narrow" id="newpf"><h1>New Preserve</h1><p class="lede">Paste the address of a page you designed. We’ll preserve that page as it looks right now, on phone and desktop. We swap emails, phone numbers and addresses for placeholders.</p>
    <form id="f"><label>Page address<input id="u" placeholder="https://www.clientsite.com/" required autofocus value="${esc(from?.url || '')}"></label>
    <div id="pick" hidden></div>
    <p class="err" id="err" hidden></p><button class="btn wide" id="go">Start Preserve</button>${termsLine()}</form>
    <p class="fine" id="eta">${etaWords}${store.real ? '' : ' Try one of the test sites: minaab.com, breathpod.com, xanadu.nyc.'}</p></div>`, { back: '#/' });
  const fail = (m) => { $('#err').textContent = m; $('#err').hidden = false; $('#go').disabled = false; $('#go').textContent = 'Start Preserve'; };
  if (from?.err) { fail(from.err); newFrom = { url: from.url }; }
  // Up to the plan's number of extra pages from the same site (inner pages, Jeremy 2026-12-07), picked from its sitemap
  // once the address checks out. Offered only when the plan includes them (store.pageLimit).
  let picked = null;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const url = $('#u').value.trim();
    $('#err').hidden = true; $('#go').disabled = true; $('#go').textContent = 'Checking the address…';
    if (picked === null) {
      const problem = store.checkPage ? await store.checkPage(url) : null;
      if (problem) return fail(problem);
      if (store.pageLimit?.() > 0) {
        $('#go').textContent = 'Looking for the site’s other pages…';
        const list = await store.sitePages(url);
        if (list.length) {
          picked = new Set();
          pagePicker(list, picked, store.pageLimit(), () => { picked = null; $('#pick').hidden = true; $('#u').readOnly = false; $('#eta').textContent = etaWords; });
          $('#u').readOnly = true; $('#go').disabled = false; $('#go').textContent = 'Start Preserve';
          return;
        }
      }
    }
    const r = await store.create(url, [...(picked || [])]);
    if (r.error) return fail(r.error);
    if (from?.replace && from.replace !== r.id && store.copy(from.replace)?.status === 'failed') store.remove(from.replace);
    newFrom = null;
    // Adobe Fonts first thing (Jeremy, 2026-11-22): a quick look at the page's own HTML says whether it loads Adobe
    // fonts, so the connect card opens as soon as the note closes, before any substitute choice. Anything it misses is
    // asked at first review.
    const adobe = store.adobeCheck && store.adobe && !store.adobe() && !adobeLater() ? store.adobeCheck(r.id) : Promise.resolve(false);
    goDashboard();
    underwayCard(store.copy(r.id), false, async () => {
      if (await adobe && !store.adobe() && !$('#cdlg').open) { view.adobeAsked = r.id; adobeCard(null, { found: true }); }
    });
  };
}

// The Preserve someone set up on the website cards before signing in: started as soon as they're signed in, then the
// Dashboard with it underway, as after New Preserve. If it can't start (their plan's limit, say), New Preserve opens
// with the address and says why.
let websiteStarting = false;
async function startFromWebsite(st) {
  if (websiteStarting) return;
  websiteStarting = true;
  app.innerHTML = '<div class="signin"><div class="spin big"></div></div>';
  const pages = (Array.isArray(st.pages) ? st.pages : []).filter((p) => typeof p === 'string').slice(0, store.pageLimit?.() ?? 5);
  const r = await store.create(st.url, pages);
  websiteStarting = false;
  if (r.error) { newFrom = { url: st.url, err: r.error }; location.hash = '#/new'; return route(); }
  newFrom = null;
  const adobe = store.adobeCheck && store.adobe && !store.adobe() && !adobeLater() ? store.adobeCheck(r.id) : Promise.resolve(false);
  goDashboard();
  underwayCard(store.copy(r.id), false, async () => {
    if (await adobe && !store.adobe() && !$('#cdlg').open) { view.adobeAsked = r.id; adobeCard(null, { found: true }); }
  });
}

// The page picker on New Preserve: menu pages first, the rest folded by section (a shop's products, a blog's posts),
// and a search for long lists (mock-up, Jeremy 2026-12-07). The time note grows with each page, since pages are made
// one after another and reviewed together once all are ready (Jeremy, 2026-12-07: "make sure we give user the heads up").
const PAGE_TIME = ['30 to 90 minutes, depending on the site', 'one to three hours', 'one and a half to four and a half hours', 'two to six hours'];
function pagePicker(list, picked, limit, reset, bare = false, taken = new Set()) {
  const box = $('#pick'); box.hidden = false;
  box.innerHTML = `<div class="picker${bare ? ' bare' : ''}">${bare ? '' : `<div class="row"><h2>Add more pages <span class="opt">optional</span></h2><span class="grow"></span><button type="button" class="link" id="paddr">Change address</button></div>
    <p class="fine">Pick up to ${num(limit)} more ${limit === 1 ? 'page' : 'pages'} from this site. Links between the pages you pick will work in your Preserve.</p>`}
    <input type="search" id="pq" placeholder="Search this site’s pages" aria-label="Search this site’s pages"><div id="pl"></div><p class="fine" id="pn"></p></div>`;
  const row = (g) => taken.has(g.path) ? `<label class="pg taken"><input type="checkbox" checked disabled><span>${esc(g.name)}</span><small>in this Preserve</small></label>`
    : `<label class="pg"><input type="checkbox" data-pu="${esc(g.url)}" ${picked.has(g.url) ? 'checked' : picked.size >= limit ? 'disabled' : ''}><span>${esc(g.name)}</span><small>/${esc(g.path)}</small></label>`;
  const draw = () => {
    const q = $('#pq').value.trim().toLowerCase();
    if (q) { const hits = list.filter((g) => g.path.includes(q.replace(/\s+/g, '-')) || g.name.toLowerCase().includes(q)); $('#pl').innerHTML = hits.slice(0, 60).map(row).join('') || '<p class="fine">No pages match.</p>'; }
    else {
      const menu = list.filter((g) => g.menu), rest = list.filter((g) => !g.menu && !g.group), groups = {};
      list.filter((g) => !g.menu && g.group).forEach((g) => (groups[g.group] ||= []).push(g));
      $('#pl').innerHTML = (menu.length ? `<p class="fgroup"><b>In the top navigation</b></p>${menu.map(row).join('')}` : '')
        + (rest.length ? `<p class="fgroup"><b>${menu.length ? 'Other pages' : 'Pages'}</b></p>${rest.slice(0, 60).map(row).join('')}` : '')
        + Object.entries(groups).map(([k, l]) => `<details class="pgroup" ${l.some((g) => picked.has(g.url)) ? 'open' : ''}><summary>${esc(cap(k.replace(/-/g, ' ')))} <span class="fine">${l.length}</span></summary>${l.slice(0, 60).map(row).join('')}${l.length > 60 ? '<p class="fine">Search to find more.</p>' : ''}</details>`).join('');
    }
    $('#pl').querySelectorAll('[data-pu]').forEach((b) => (b.onchange = () => { b.checked ? picked.add(b.dataset.pu) : picked.delete(b.dataset.pu); draw(); }));
    $('#pn').textContent = !picked.size ? '' : bare ? `${cap(count(picked.size, 'page'))} picked.` : `${cap(count(picked.size, 'page'))} picked, plus the one you entered.`;
    if ($('#pgo')) { $('#pgo').disabled = !picked.size; $('#pgo').textContent = picked.size ? `Add ${count(picked.size, 'page')}` : 'Add pages'; }
    if ($('#eta')) $('#eta').textContent = `It usually takes ${PAGE_TIME[Math.min(picked.size, PAGE_TIME.length - 1)]}${picked.size ? ', since we preserve each page in turn' : ''}. ${picked.size ? 'All the pages will be ready to review together, and we’ll' : 'We’ll'} email you when ${picked.size ? 'they are' : 'it’s ready to review'}.`;
  };
  $('#pq').oninput = draw;
  if ($('#paddr')) $('#paddr').onclick = reset;
  draw();
}

// "+ Page" in review (schema-add-pages.sql, Jeremy 2026-12-29): more pages of the same site, made while the review
// carries on and joined to this Preserve. The picker is New Preserve's, with the pages already in it ticked and greyed.
async function addPagesCard(c) {
  const dlg = $('#cdlg'), left = pagesLeft(c), p = pay();
  const price = p.on && !p.gifts && p.page ? ` Each is ${usd(p.page)}, paid when you accept.` : '';
  dlg.innerHTML = `<form method="dialog" class="addpages"><h2>Add pages</h2>
    <p class="sub">Pick up to ${num(left)} more ${left === 1 ? 'page' : 'pages'} from this site.${price} Each new page takes 30 to 90 minutes, and you can keep reviewing meanwhile.${c.acceptBy && !c.pagesLateAt && new Date(c.acceptBy) - Date.now() < 3 * 864e5 ? ' Adding pages now gives you three more days to accept.' : ''}</p>
    <div id="pick"><p class="fine">Looking for the site’s other pages…</p></div>
    <p class="fine bad" id="pgerr" aria-live="polite"></p>
    <div class="row end"><button class="btn secondary" value="cancel">Cancel</button><button class="btn" type="button" id="pgo" disabled>Add pages</button></div></form>`;
  dlg.returnValue = '';
  dlg.onclose = () => { if (routeWaiting) { routeWaiting = false; setTimeout(route); } };
  dlg.showModal();
  const list = await store.sitePages(c.url).catch(() => []);
  if (!dlg.open) return;
  if (!list.length) { $('#pick', dlg).innerHTML = '<p class="fine">We couldn’t find this site’s other pages.</p>'; return; }
  const picked = new Set(), taken = new Set((c.pages || []).map((g) => g.path));
  pagePicker(list, picked, left, null, true, taken);
  $('#pgo', dlg).onclick = async () => {
    const b = $('#pgo', dlg); b.disabled = true; b.textContent = 'Adding…';
    const n = picked.size, err = await store.addPages(c.id, [...picked]);
    if (err) { $('#pgerr', dlg).textContent = err; b.disabled = false; b.textContent = `Add ${count(n, 'page')}`; return; }
    dlg.close('ok');
    toast(`${cap(count(n, 'page'))} on ${n === 1 ? 'its' : 'their'} way. You can keep reviewing meanwhile.`);
  };
}

// 4. One Preserve: pending / review / live --------------------------------------------------------------------
// The preview frame is built once per copy and layout and then left alone, so saving a note, adding a tour stop or
// a background refresh never reloads it or scrolls it back to the top; only the side panel is redrawn.
// Desktop is shown at a real 1440px desktop width, scaled down to fit, so the copy lays out as it would on a monitor.
const DESKTOP_W = 1440, PHONE_W = 390;
// Review always opens on Desktop, on every device and every way in: the ready email, the dashboard, after a refinement
// (Jeremy, 2026-12-22; phones used to open on Phone).
let view = { id: null, layout: 'desktop', tab: null, pinFor: null, frameKey: null, flash: null, missing: [], fontShown: null, places: {} };
const KIND_FOR = { check: 'issue', tour: 'tour' };
// A layout as the Desktop / Phone switch names it: an issue's line used to say "desktop" or "mobile" (product QA, 2026-12-09).
const LAYOUT_NAME = { desktop: 'Desktop', mobile: 'Phone' };
// Issues waiting for a refinement: the person's own pins since the last round, plus suspected issues marked "Fix issue".
// Fonts that need the person's look before accepting (shown only when some do). Every font that needs a license asks
// in the Fonts step (Jeremy, 2026-11-18): a font the owner added to their site is confirmed there ("I have the rights
// to use it here") or swapped for its lookalike, and Accept waits for that answer (unanswered, below).
// Fonts the Fonts step lists: only ones that need a decision (Jeremy, 2026-11-23: no non-questions). Not listed: a font
// Adobe serves once Adobe Fonts is connected (the lapse fallback is in the help guide and Terms), and a font already
// covered by a licensed file the studio uploaded earlier (the Preserve simply uses it).
// A Preserve started under the Terms of Use (c.terms, schema-terms.sql; Jeremy 2026-12-30) asks nothing about the fonts
// the owner added to their site: the terms cover them, and the Preserve simply keeps them. The Fonts step then lists
// only Adobe fonts that still need something, plus the site's fonts once "Use a substitute font" is pressed (or one
// already uses its substitute), so it can be switched back. Preserves started before keep the per-font question.
const blanket = (c) => !!(c?.whole || c)?.terms;
const ownFontsShown = (c) => !blanket(c) || view.subsFor === c.id || (c.fonts || []).some((f) => f.holder !== 'platform' && f.decision === 'lookalike');
const fontsShown = (c) => (c.fonts || []).filter((f) => !adobeHas(f) && !(f.covered && !f.decision) && (f.holder === 'platform' || ownFontsShown(c)));
// The site's own fonts a Preserve under the terms keeps, with the small way to use a substitute instead.
const ownFonts = (c) => (c.fonts || []).filter((f) => f.holder !== 'platform' && f.look && f.decision !== 'upload' && !(f.covered && !f.decision));
const fontsToCheck = (c) => unanswered(c);
// Adobe fonts still waiting for "Connect account" or "Use substitute" (or, if the connection broke, "I don't have an
// Adobe account"): the Fonts step shows those buttons until one is chosen (fontGroups).
const adobeToAnswer = (c) => fontsShown(c).some((f) => f.holder === 'platform') && !['ok', 'checking'].includes(store.adobe?.()?.state) && !adobeNoAccount(c);
const fontsNeedAnswer = (c) => fontsToCheck(c).length + (adobeToAnswer(c) ? 1 : 0);
// Pins to fix: new since the last refinement, or still different from the live site after it (a pin is never needed twice).
// After a refinement only new issues ask for another one: the person's new pins and newly found suspected issues
// marked "Fix issue". What the refinement worked on is answered under Appear fixed / Do not appear fixed (refinedOf).
// Chosen inner pages (thread "Build capturing chosen inner pages", 2026-12-08). A Preserve with more than one page shows
// its pages as tabs above the preview, like a spreadsheet's (Jeremy, 2026-12-07). Look and Feel and the Tour work on the
// page on screen; Talent belongs to the whole Preserve. A pin saved before pages existed is on the home page.
const pagesOf = (c) => (c?.pages?.length > 1 ? c.pages : null);
// The page a frame address shows (/c/<id>/<page path>/<layout>), when the frame says where it is. A link inside the
// Preserve can open another of its pages without the app's page tabs (Laura Nee, Jeremy 2026-12-23).
function pageAtPath(c, path) {
  const ps = pagesOf(c), m = typeof path === 'string' && /^\/c\/[^/]+\/(.*?)\/?(?:desktop|mobile)?\/?$/.exec(path);
  if (!ps || !m) return null;
  const want = decodeURIComponent(m[1]).replace(/^\/+|\/+$/g, '');
  return ps.find((g) => (g.path || '') === want) || null;
}
const pageNow = (c) => { const ps = pagesOf(c); return ps ? ps.find((g) => g.id === view.page && !g.waiting) || ps[0] : null; };
// Pages added during review (schema-add-pages.sql, Jeremy 2026-12-29): a "+ Page" tab after the page tabs, while the
// Preserve is in review and the plan's extra pages aren't all used (pages picked at the start count too).
const innerCount = (c) => (c?.pages || []).filter((g) => g.path).length;
const waitingPages = (c) => (c?.pages || []).filter((g) => g.waiting);
const pagesLeft = (c) => Math.max(0, (store.pageLimit?.() || 0) - innerCount(c));
const canAddPages = (c) => c?.status === 'review' && !!store.addPages && !c.manualReviewAt && !offerEnded(c) && pagesLeft(c) > 0;
const pinPage = (c, p) => p.pageId ?? pagesOf(c)?.[0].id;
const pageName = (g) => (!g.path ? 'Home' : cap(g.path.split('/').at(-1).replace(/-/g, ' ')));
// The Preserve as one page sees it: that page's pins (and the whole Preserve's Talent), with the whole Preserve kept
// for what counts across pages (refinement, Accept).
const onPage = (c, g) => (!g ? c : { ...c, whole: c, pins: c.pins.filter((p) => p.kind === 'credit' || pinPage(c, p) === g.id), pastFindings: (c.pastFindings || []).filter((p) => pinPage(c, p) === g.id) });
const scoped = (c) => (c ? onPage(c, pageNow(c)) : c);
// What a refinement or Accept works on: every page still in. A page left out takes its issues with it.
const keptOf = (c0) => { const c = c0?.whole || c0, out = new Set((c?.pages || []).filter((g) => g.leftOut).map((g) => g.id));
  return !c || !out.size ? c : { ...c, pins: c.pins.filter((p) => !out.has(pinPage(c, p))), pastFindings: (c.pastFindings || []).filter((p) => !out.has(pinPage(c, p))) }; };
const toFix = (c0) => { const c = keptOf(c0); return toFixAll(c); };
const toFixAll = (c) => c.lastRoundAt ? pinsFor(c, 'check').filter((p) => p.at > c.lastRoundAt).length + c.pins.filter((p) => p.kind === 'finding' && p.meta.verdict === 'fix' && !p.meta.carried).length
  : pinsFor(c, 'check').filter((p) => !c.lastRoundAt || p.at > c.lastRoundAt || p.meta?.round_result === 'still-different').length + c.pins.filter((p) => p.kind === 'finding' && p.meta.verdict === 'fix').length;

function copyPage(id) {
  const c = store.copy(id);
  if (!c || c.status === 'deleted') { location.hash = '#/'; return; }
  if (view.id !== id) view = { ...view, id, page: null, tab: null, pinFor: null, frameKey: null, flash: null, missing: [], fontShown: null, places: {}, draftSrc: '', draftBrief: null, draftVoiceOff: false, tourPath: null, draftFiles: false, ctaOpen: false, hintAt: null };
  // Pending (a first copy or a refinement) and failed Preserves have no page of their own: no access while a refinement
  // runs, Tour and Talent included (Jeremy, 2026-11-24). Their dashboard card says how it's going.
  if (c.status === 'processing' || c.status === 'failed') { view.frameKey = null; location.hash = '#/'; return; }
  const review = c.status === 'review';
  if (review && view.trackedReview !== id) { view.trackedReview = id; store.trackReview?.(id); }
  // Brand and Tour CTA are studio settings, so they are steps only until the studio has applied them (Jeremy,
  // 2026-12-26): after the Tour, so the picks are seen on the Tour just made, and before Team. On the Preserve where they
  // are applied, they stay until it is left, so a step doesn't vanish while it is being used.
  if (review && store.brandReady?.() && !store.brand?.()?.applied) view.brandStep = id;
  if (review && store.studioCtaReady?.() && !store.studioCta?.()) view.ctaStep = id;
  const steps = review ? [...(fontsShown(c).length ? [['fonts', 'Fonts']] : []), ['check', 'Look and Feel'], ['tour', 'Tour'],
    ...(view.brandStep === id ? [['brand', 'Brand']] : []), ...(view.ctaStep === id ? [['cta', 'Tour CTA']] : []), ['talent', 'Team']] : [];
  view.steps = steps.map(([k]) => k);
  const tabs = review ? steps.map(([k, l], i) => [k, `${i + 1}. ${l}`])
    // Accepted: the captured page can never change again (Jeremy, 2026-10-28), so there is no issue reporting here;
    // only the Tour, Team, link name and Live/Archived stay editable.
    : [['share', 'Share'], ['tour', 'Tour'], ['talent', 'Team']];
  // Fonts that still need an answer come first: opening a Preserve in review starts on Fonts (Jeremy, 2026-12-21).
  // Otherwise, after a refinement, it goes straight to its results on Look and Feel (Jeremy, 2026-12-09).
  if (!tabs.some((t) => t[0] === view.tab)) view.tab = review && fontsNeedAnswer(c) ? 'fonts' : review && c.lastRoundAt ? 'check' : tabs[0][0];
  const pg = pageNow(c);
  // The Brand step shows the page as visitors see it, Tour included, so the picks can be tried on it.
  const asVisitor = review && view.tab === 'brand';
  const key = `${id}|${pg?.id || ''}|${view.layout}|${asVisitor ? 'v' : ''}`;
  // A Preserve in review opens only with a signed link from the database, good for 12 hours; ask again after six.
  if (review && store.reviewToken && !(view.reviewToken?.id === id && Date.now() - view.reviewToken.at < 6 * 3600e3)) {
    const rt = view.reviewToken = { id, at: Date.now(), t: view.reviewToken?.id === id ? view.reviewToken.t : null, waiting: true };
    store.reviewToken(id).catch(() => null).then((t) => {
      rt.waiting = false; rt.t = t || rt.t;
      if (!t) rt.at = 0;  // no link this time (a network blip): the next visit asks again instead of reusing nothing
      if (view.id === id) copyPage(id);
    });
    return;  // the frame is drawn once the link is here, so it never opens with a link the viewer would turn down
  }
  // Any other redraw while that link is on its way waits for it too. The ready email's link redraws this page three
  // times at once (its own route, the address change, the sign-in finishing), and the second used to draw the frame
  // with no link, so the viewer said "This review link has expired" (Jeremy, 2026-12-31).
  if (review && view.reviewToken?.id === id && view.reviewToken.waiting && !view.reviewToken.t) return;
  if (view.frameKey !== key || !$('#fr')) {
    view.frameKey = key;
    const frameSrc = `${store.view}/c/${c.id}/${pg?.path ? pg.path + '/' : ''}${view.layout}?review=${encodeURIComponent(view.reviewToken?.t || 1)}${asVisitor ? '&visitor' : ''}`;
    // The desktop frame shrinks a 1440-wide page to fit, which on rare designs makes a hairline appear or vanish
    // (Air Skydiving Club, 1 of 58 test sites, 2026-12-03; the live site does the same when shrunk). "View full size"
    // shows the same page, same link, in its own tab at full size so the person can double-check (Jeremy, 2026-12-03),
    // drawn as visitors will see it once Live, Tour & Talent included (&visitor; Jeremy, 2026-12-05).
    // Title, link and the preview controls share one row so the preview starts high and gets the height.
    shell(`<div class="head copyhead"><div class="ttlwrap"><div class="ttlrow"><h1 id="ttl"></h1><div class="morewrap"><button class="link more" id="morebtn" aria-label="More actions" aria-haspopup="true">${ic('more', 18)}</button><div class="pop menu" id="more" hidden><button class="link danger" id="del">Delete this Preserve</button></div></div></div><p class="sub"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a></p></div>
          <div class="toolbar"><div class="seg"><button data-l="desktop" class="${view.layout === 'desktop' ? 'on' : ''}">Desktop</button><button data-l="mobile" class="${view.layout === 'mobile' ? 'on' : ''}">Phone</button></div>
            ${review && view.layout === 'desktop' ? `<a class="btn small secondary" id="full" href="${esc(frameSrc)}&amp;visitor" target="_blank" rel="noopener">View full size</a>` : ''}
            <button class="btn small secondary" id="expand"></button></div></div>
      <div class="split ${view.wide ? 'wide' : ''}">
        <div class="stage">
          <nav class="ptabs" id="ptabs" hidden></nav>
          <div class="frame ${view.layout}" id="fw"><div class="pinbar" id="hint" hidden></div><iframe id="fr" src="${esc(frameSrc)}" title="Preserve preview"></iframe></div>
        </div>
        <aside class="side"><nav class="tabs" id="tabs"></nav><div id="panel"></div></aside>
      </div>
      <dialog id="dlg"><form method="dialog" id="dlgf"></form></dialog>`, { back: '#/' });
    app.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { view.layout = b.dataset.l; view.pinFor = null; copyPage(id); }));
    $('main').classList.add('full');
    $('#expand').onclick = () => { view.wide = !view.wide; $('.split').classList.toggle('wide', view.wide); copyPage(id); fitFrame(); };
    fitFrame();
    window.onmessage = (m) => onFrameMessage(m, id);
    if (asVisitor) $('#fr').addEventListener('load', () => previewBrandInFrame(brandDraft, true));
    $('#morebtn').onclick = () => { $('#more').hidden = !$('#more').hidden; };
    $('#del').onclick = async () => { $('#more').hidden = true; if (await confirmDelete()) { await store.remove(id); location.hash = '#/'; } };
  } else {
    refreshHeader();
  }
  const [pill, ptone] = c.manualReviewAt && review ? WITH_TEAM_PILL : STATUS[c.status];
  $('#ttl').innerHTML = `${esc(c.title)} <span class="pill ${ptone}">${pill}</span>`;
  $('#expand').textContent = `${view.wide ? 'Show' : 'Hide'} ${review ? 'review panel' : 'panel'}`;
  const nf = fontsNeedAnswer(c);
  $('#tabs').innerHTML = tabs.map(([k, l]) => `<button data-t="${k}" class="${view.tab === k ? 'on' : ''}">${l}${k === 'fonts' && nf ? ` <span class="count">${nf}</span>` : ''}</button>`).join('');
  app.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { view.tab = b.dataset.t; view.pinFor = null; sendMode(); copyPage(id); }));
  // The page tabs: each with how many suspected issues on it still need an answer (in review), a page left out marked.
  // A page still being made has a tab of its own, which opens once the page is ready. With one page and room for more,
  // the bar shows the home page and "+ Page".
  const pt = $('#ptabs'), ps = pagesOf(c), add = canAddPages(c);
  pt.hidden = !ps && !add;
  if (ps || add) {
    pt.innerHTML = (ps || [{ id: '', path: '', url: c.url }]).map((g) => { const n = review && !g.leftOut && !g.waiting ? findingsOf(onPage(c, g)).filter((p) => !verdictOf(p)).length : 0;
      return g.waiting ? `<button class="wait" disabled title="${esc(g.url || '')}">${esc(pageName(g))} <small>being made</small></button>`
        : `<button data-pg="${esc(g.id)}" class="${!pg || g.id === pg.id ? 'on' : ''}${g.leftOut ? ' out' : ''}" title="${esc(g.url || '')}">${esc(pageName(g))}${g.leftOut ? ' <small>left out</small>' : n ? ` <span class="count">${n}</span>` : ''}</button>`; }).join('')
      + (add ? `<button class="addpg" id="addpg">${ic('plus')} Page</button>` : '');
    pt.querySelectorAll('[data-pg]').forEach((b) => (b.onclick = () => { if (!pg || b.dataset.pg === pg.id) view.frameKey = null;   // pressing the page's own tab opens it again
      view.page = b.dataset.pg || null; view.pinFor = null; view.missing = []; copyPage(id); }));
    if ($('#addpg')) $('#addpg').onclick = () => addPagesCard(c);
  }
  panel(scoped(c), review);
  // A site with Adobe fonts: offer the connection first thing in its review, before any lookalike choice, once per visit.
  if (review && usesAdobe(c) && store.adobe && !store.adobe() && !adobeLater() && view.adobeAsked !== id && !$('#cdlg').open) { view.adobeAsked = id; adobeCard(c); }
  if (areaFor(view.pinFor)) areaHint();
  else {
    $('#hint').classList.remove('act');
    $('#hint').textContent = !view.pinFor ? '' : view.pinFor === 'check' ? 'Click the spot that looks wrong. Esc to cancel.'
      : 'Click the spot on the page. Esc to cancel.';
  }
  $('#hint').hidden = !view.pinFor;
  // The boxes around a font's words belong to the Fonts step only (Jeremy, 2026-11-16).
  if (view.fontShown && view.tab !== 'fonts') showFont(null);
  sendPins(scoped(c));
  sendFonts(c);
}

// With no bell (Jeremy, 2026-11-19), the browser tab says how many Preserves are ready to review: "(2) Preserve".
function readyTitle() {
  const n = store.copies().filter((c) => c.status === 'review').length;
  document.title = n ? `(${n}) Preserve` : 'Preserve';
}
function refreshHeader() { readyTitle(); }

function fitFrame() {
  const fw = $('#fw'), fr = $('#fr');
  if (!fw || !fr) return;
  if (view.layout === 'desktop') {
    const s = fw.clientWidth / DESKTOP_W;
    fr.style.width = DESKTOP_W + 'px'; fr.style.height = fw.clientHeight / s + 'px';
    fr.style.transform = `scale(${s})`; fr.style.transformOrigin = '0 0';
  } else {
    // The phone layout is drawn PHONE_W wide. On a phone the window is narrower than that (about 357 on Jeremy's
    // iPhone), and the right edge was cut off (2026-12-22): it shrinks to fit, as the desktop layout does.
    const s = Math.min(1, fw.clientWidth / PHONE_W);
    fr.style.width = PHONE_W + 'px'; fr.style.height = s < 1 ? fw.clientHeight / s + 'px' : '100%';
    fr.style.transform = s < 1 ? `scale(${s})` : ''; fr.style.transformOrigin = '0 0';
  }
}
addEventListener('resize', fitFrame);

const frameWin = () => $('#fr')?.contentWindow;
// Outline every place one font shows on the page, or (null) take the outlines away (worker: preserve-show-font).
function showFont(f) { view.fontShown = f ? f.id : null; frameWin()?.postMessage({ type: 'preserve-show-font', name: f ? f.name : '' }, '*'); }
// A Tour stop is placed by selecting what it is about (Jeremy, 2026-12-15/18): parts of the page, not a point. Issues
// still take a single spot.
const areaFor = (f) => f === 'tour' || !!f?.startsWith('move:');
function sendMode() {
  const area = areaFor(view.pinFor);
  if (!area) view.area = null;
  frameWin()?.postMessage({ type: 'preserve-pin-mode', on: !!view.pinFor && !area }, '*');
  const was = view.pinFor?.startsWith('move:') ? scoped(store.copy(view.id)).pins.find((x) => String(x.id) === view.pinFor.slice(5)) : null;
  frameWin()?.postMessage({ type: 'preserve-area-mode', on: area, sels: area ? (view.area?.sels || (was ? areaAt(was) : [])) : [] }, '*');
}
// The person's font choices, drawn in the preview at once (the viewer adds the same for visitors).
let lastFonts = '';
function sendFonts(c, force) {
  const css = store.fontCss ? store.fontCss(c) : '';
  if (css + adobeNoAccount(c) === lastFonts && !force) return;
  lastFonts = css + adobeNoAccount(c);
  frameWin()?.postMessage({ type: 'preserve-fonts', css, adobeLive: !adobeNoAccount(c) }, '*');
}
let lastPins = '';
// Where a tour stop sits on a layout. Phone and desktop each keep their own spot once the stop has been moved on that
// layout (meta.layouts[layout]); until then both use the spot it was first placed at. Moving it on one layout leaves
// the other where it was (Jeremy, 2026-12-02). Visitors' pages read the same (runner tour data `at`, tour.js spot()).
const stopAt = (p, layout = view.layout) => ({ blockId: p.blockId, x: p.x, y: p.y, ...(p.meta?.layouts?.[layout] || {}) });
// The parts a stop is about on a layout: its own selection there, else the one it was first given.
const areaAt = (p, layout = view.layout) => p.meta?.layouts?.[layout]?.area || (p.meta?.layouts?.[layout]?.blockId ? [] : p.meta?.area) || [];

function sendPins(c, force) {
  const kind = KIND_FOR[view.tab];
  const list = kind ? pinsFor(c, view.tab) : [];
  const pins = list.filter((p) => kind === 'tour' ? onScreen(c, p) : p.layout === view.layout || !p.layout).map((p) => ({ id: p.id, kind: p.kind, blockId: p.blockId, x: p.x, y: p.y, ...(p.kind === 'tour' ? stopAt(p) : {}), body: p.body, n: list.indexOf(p) + 1 }));
  // On the Tour tab, suggested stops show too, marked S1, S2… in grey.
  if (view.tab === 'tour') suggestedOf(c).filter((p) => !p.meta?.intro).forEach((p) => { const at = stopAt(p); pins.push({ id: p.id, kind: 'tour-draft', blockId: at.blockId, x: at.x, y: at.y, body: p.body, n: sLabel(c, p) }); });
  // While checking, the quality check's findings show too, lettered A, B, C… (grey once marked).
  // Every suspected issue has its own letter (Jeremy, 2026-11-21); the page nudges markers on the same spot apart so
  // none hides another. One about the whole page (the first screen, or no one block) shows as a band, not a dot.
  if (view.tab === 'check') letteredOf(c).forEach((p, i) => { const at = spotIn(p); pins.push({ kind: p.meta.verdict || outcomeOf(p) ? 'finding-done' : 'finding', blockId: p.blockId, x: at.x, y: at.y, body: fText(p), n: letter(i),
    ...(pageWide(p) ? { wide: true, top: p.meta.code === 'first-screen-differs' ? 0 : at.pageY ?? 0 } : {}) }); });
  const key = JSON.stringify(pins);
  if (key === lastPins && !force) return;   // unchanged: don't touch the page
  lastPins = key;
  frameWin()?.postMessage({ type: 'preserve-pins', pins }, '*');
}
// Findings for the layout on screen, top to bottom (lettered in that order, on the page and in the list).
// A suspected issue the person called "Not an issue" in an earlier round stays answered in later refinements, on
// phone and desktop alike (runner.mjs carries the answer). It drops out of the list and off the page, into a collapsed
// list where the answer can still be changed (Jeremy, 2026-11-20).
const dismissedEarlier = (p) => !!p.meta.carried && verdictOf(p) === 'not-a-problem' && !outcomeOf(p);
// Suspected issues the person can see and judge in review (Jeremy, 2026-11-20). Older Preserves still carry markers the
// check now keeps to itself: our own leftovers, and part-by-part findings seen only at a window size between the two
// layouts (their text names a width but no layout).
const reviewable = (p) => !HIDDEN.has(p.meta.code) && !(/pixels wide/.test(p.body || '') && !/on (computers|phones)/.test(p.body || ''));
// Shown in today's wording, by kind (review-messages.js); the stored text stays as it was.
// The AI's plain description of this very spot (ai-vet.mjs) when it looked; otherwise today's wording for the kind.
const fText = (p) => (!p.meta.code ? p.body : p.meta.codes ? groupMessage(p.meta.codes) : p.meta.say ? p.meta.say : p.blockId ? spotMessage(p.meta.code, p.meta.noun) : pageMessage(p.meta.code));
// A finding the check couldn't place on the page has no block and no layout (runner.mjs): it is listed in both views,
// after the lettered ones, and answered like any other.
// One issue found on both layouts is one item (runner.mjs, Jeremy 2026-11-24): it lives on desktop and also shows in the
// phone view, at its phone spot (meta.spots), with the same answer.
const inView = (p, layout) => p.layout === layout || !p.layout || !!p.meta?.spots?.[layout];
const spotIn = (p, layout = view.layout) => (p.layout !== layout && p.meta?.spots?.[layout]) || { x: p.x, y: p.y, pageY: p.meta?.pageY };
const dismissedOf = (c, layout = view.layout) => c.pins.filter((p) => p.kind === 'finding' && inView(p, layout) && reviewable(p) && dismissedEarlier(p));
// Letters are given out fresh, in page order, every time the list is drawn, so none is skipped.
const findingsOf = (c, layout = view.layout) => c.pins.filter((p) => p.kind === 'finding' && inView(p, layout) && reviewable(p) && !dismissedEarlier(p)).sort((a, b) => !a.blockId - !b.blockId || (spotIn(a, layout).pageY ?? 1e9) - (spotIn(b, layout).pageY ?? 1e9) || a.sort - b.sort);
const placedOf = (c, layout = view.layout) => findingsOf(c, layout).filter((p) => p.blockId);
// Everything lettered on the page: the suspected issues in the list, plus last round's that the refinement appears to
// have fixed (refinedOf), all in page order so the letters run top to bottom.
const letteredOf = (c, layout = view.layout) => [...placedOf(c, layout), ...(refinedOf(c, layout)?.goneQc || []).filter((p) => p.blockId)]
  .sort((a, b) => (spotIn(a, layout).pageY ?? 1e9) - (spotIn(b, layout).pageY ?? 1e9) || a.sort - b.sort);
const letter = (i) => String.fromCharCode(65 + (i % 26));
const pageWide = (p) => p.meta.code === 'first-screen-differs' || p.blockId === 'el:body';
// The "Your site" and "Preserve" pictures the runner cut for a finding (finding-crops.mjs), from the viewer on the
// owner's signed link. A picture that can't load takes its pair away rather than leave a broken image.
function cropPair(c, p) {
  return '';   // Pictures taken out of the review (Jeremy, 2026-11-23): markers and short descriptions only.
  const src = p.meta.demoCrop ? (w) => `${p.meta.demoCrop}-${w}.webp`
    : p.meta.crop && store.view ? (w) => `${store.view}/c/${c.id}/findings/${p.meta.crop}-${w}.webp?review=${encodeURIComponent(view.reviewToken?.t || 1)}` : null;
  if (!src) return '';
  return `<button type="button" class="crops ${p.layout === 'mobile' ? 'phone' : ''}" title="See larger" onclick="showCrops(this)">${[['site', 'Your site'], ['preserve', 'Preserve']].map(([w, t]) =>
    `<figure><img src="${esc(src(w))}" alt="${t}" loading="lazy" onerror="this.closest('.crops').remove()"><figcaption>${t}</figcaption></figure>`).join('')}</button>`;
}
// The pair at full size, side by side over the page (the side panel is too narrow to judge a desktop picture).
window.showCrops = (btn) => {
  const d = document.createElement('dialog');
  d.className = 'cropview';
  d.innerHTML = `<div class="cropview-in ${btn.classList.contains('phone') ? 'phone' : ''}">${btn.innerHTML}</div><button class="btn secondary" autofocus>Close</button>`;
  d.onclick = (e) => { if (e.target === d || e.target.closest('button')) d.close(); };
  d.onclose = () => d.remove();
  document.body.appendChild(d); d.showModal();
};
// The person's answer for each suspected issue: two answers since user testing (Jeremy, 2026-11-12). Older answers
// stay as stored and show as "Not an issue": 'fine' (the first "Looks fine") and 'ignore' (the dropped "Ignore issue").
const VERDICTS = [['fix', 'Fix issue'], ['not-a-problem', 'Not an issue']];
// 'fixed' ("Issue is fixed" after a refinement) counts as answered the same way in later rounds.
const verdictOf = (p) => (['fine', 'ignore', 'fixed'].includes(p.meta.verdict) ? 'not-a-problem' : p.meta.verdict);

// Review after a refinement (Jeremy, 2026-12-03). Every issue the refinement worked on, the person's pins and our
// suspected issues together, is listed under "Appear fixed" or "Do not appear fixed", by what the check saw after the
// refinement; each keeps its number or letter, so the numbers aren't in strict order. The person answers each one with
// "Issue is fixed" or "Issue is not fixed" (meta.outcome). Any "not fixed" turns Refine Preserve into Request Manual
// Review.
//   Pins: the refinement's verdict on each (meta.round_result). Looks fixed = Appear fixed; still different, or the
//     spot couldn't be found = Do not appear fixed.
//   Suspected issues marked "Fix issue": found again (the answer carried, runner.mjs) = Do not appear fixed; no longer
//     found = Appear fixed (last round's row, closed by the refinement: store pastFindings).
const OUTCOMES = [['fixed', 'Issue is fixed'], ['not-fixed', 'Issue is not fixed']];
const outcomeOf = (p) => p.meta?.outcome || null;
const codesOf = (p) => p.meta.codes || [p.meta.code];
const sameIssue = (a, b) => a.blockId === b.blockId && codesOf(a).some((k) => codesOf(b).includes(k));
function refinedOf(c, layout = view.layout) {
  if (!c.lastRoundAt) return null;
  const seen = (p) => !layout || inView(p, layout);
  const mine = pinsFor(c, 'check').filter((p) => p.meta?.round_result && p.at <= c.lastRoundAt);
  const now = c.pins.filter((p) => p.kind === 'finding' && reviewable(p));
  const stillQc = now.filter((p) => p.meta.carried && (p.meta.verdict === 'fix' || outcomeOf(p)) && seen(p));
  const past = c.pastFindings || [], lastV = Math.max(0, ...past.map((p) => p.version || 0));
  const goneQc = past.filter((p) => p.version === lastV && p.meta.verdict === 'fix' && reviewable(p) && seen(p) && !now.some((q) => sameIssue(p, q)));
  const fixed = [...mine.filter((p) => p.meta.round_result === 'looks-fixed'), ...goneQc];
  const notFixed = [...mine.filter((p) => p.meta.round_result !== 'looks-fixed'), ...stillQc];
  return { fixed, notFixed, stillQc, goneQc, all: [...fixed, ...notFixed] };
}
// One issue in those two groups: its number (a pin) or letter (a suspected issue), and the three actions.
function refinedItem(c, p) {
  const mine = p.kind === 'issue';
  const mark = mine ? pinsFor(c, 'check').indexOf(p) + 1 : p.blockId ? letter(letteredOf(c).indexOf(p)) : '';
  return `<li class="${mark ? '' : 'nopin'}">${mark ? `<b class="ltr ${mine ? 'num' : ''}">${mark}</b>` : ''}<span class="pbody">${esc(mine ? p.body : fText(p))}</span>
    ${mine ? `<small>${esc(LAYOUT_NAME[p.layout] || p.layout || '')}</small>${aiNote(p)}` : ''}
    <span class="row wrap">${p.blockId ? `<button class="link" data-goto="${esc(p.blockId)}" data-n="${mark}"${mine && p.layout ? ` data-layout="${p.layout}"` : ''}>Show on page</button>` : ''}${OUTCOMES.map(([o, t]) => `<button class="chip ${outcomeOf(p) === o ? 'on' : ''}" data-outcome="${o}" data-oid="${p.id}">${t}</button>`).join('')}${isSaved(p) ? SAVED_TICK : ''}</span></li>`;
}
// Old Preserve-level Tour buttons were Talent rows of type 'cta' (retired 2026-12-15: one studio CTA, schema-cta-global.sql); still kept out of Team.
// AI-written Tour (Jeremy, 2026-12-07; schema-tour-draft.sql). The draft arrives as suggestions (kind 'tour-draft') that
// visitors never see: an intro card (meta.intro, no spot on the page) and stops. The designer keeps, edits or discards
// each. A kept intro is a 'tour' row with no spot, shown to visitors as the Tour's first card.
const introOf = (c) => c.pins.find((p) => p.kind === 'tour' && p.meta?.intro);
const suggestedOf = (c) => c.pins.filter((p) => p.kind === 'tour-draft').sort((a, b) => !a.meta?.intro - !b.meta?.intro);
const sLabel = (c, p) => 'S' + (suggestedOf(c).filter((x) => !x.meta?.intro).indexOf(p) + 1);
// With inner pages the Tour is one list across every page, in the owner's order (copy_pin.sort), numbered that way
// (Jeremy, 2026-12-08); each page's preview shows its own stops with their Tour numbers.
const tourWide = (c) => !!pagesOf(c.whole || c);
const onScreen = (c, p) => !tourWide(c) || pinPage(c.whole || c, p) === pageNow(c.whole || c).id;
const pinsFor = (c, tab) => { if (tab === 'tour' && tourWide(c)) return (c.whole || c).pins.filter((p) => p.kind === 'tour' && !p.meta?.intro);
  const l = c.pins.filter((p) => tab === 'tour' ? p.kind === 'tour' && !p.meta?.intro : tab === 'talent' ? p.kind === 'credit' && p.meta?.type !== 'cta'
  : p.kind === 'issue' && !p.meta?.report); return tab === 'tour' ? byPlace(l) : l; };
// Tour stops are numbered by where they sit on the page in the layout on screen: top to bottom, and left to right for
// stops level with each other (Jeremy, 2026-11-30). The frame reports where each stop landed (view.places, by layout);
// stops it hasn't placed keep the order they were made in, after the placed ones. Visitors' pages number them the
// same way (platform/tour/tour.js order()).
const ROW = 24;   // page units: stops this close in height count as level
function byPlace(list) {
  const at = view.places[view.layout] || {};
  return list.map((p, i) => ({ p, i, a: at[p.id] })).sort((m, n) => (!m.a || !n.a ? (!m.a - !n.a) || m.i - n.i
    : Math.abs(m.a[0] - n.a[0]) < ROW ? m.a[1] - n.a[1] || m.i - n.i : m.a[0] - n.a[0])).map((m) => m.p);
}

function onFrameMessage(m, id) {
  if (m.source !== frameWin()) return;
  const d = m.data || {};
  const c = scoped(store.copy(id));
  // The frame says which page it shows: a link inside the Preserve moves the page tab with it, so the tab, the issues
  // listed and new pins all go with the page on screen.
  const shown = d.type === 'preserve-ready' ? pageAtPath(c, d.page) : null;
  if (shown && shown.id !== pageNow(c)?.id) {
    view.page = shown.id; view.pinFor = null; view.missing = []; view.frameKey = `${id}|${shown.id}|${view.layout}|${view.frameKey?.endsWith('|v') ? 'v' : ''}`;
    copyPage(id);
    return onFrameMessage(m, id);
  }
  if (d.type === 'preserve-ready') { view.fontShown = null; sendPins(c, true); if (store.fontCss) sendFonts(c, true); sendMode(); if (view.gotoAfter) { frameWin()?.postMessage({ type: 'preserve-scroll-to', ...view.gotoAfter }, '*'); view.gotoAfter = null; } }
  // Pins the page couldn't place (their block isn't there, e.g. after a refinement): tour stops are marked to move.
  if (d.type === 'preserve-missing') {
    const k = (d.blockIds || []).join('|');
    // Where the tour stops landed: a new order renumbers them on the page and in the list.
    const before = pinsFor(c, 'tour').map((p) => p.id).join('|');
    if (d.places && view.tab === 'tour') view.places[d.layout || view.layout] = d.places;
    const moved = pinsFor(c, 'tour').map((p) => p.id).join('|') !== before;
    if (k !== view.missing.join('|') || moved) { view.missing = d.blockIds || []; copyPage(id); if (moved) sendPins(c); }
  }
  if (d.type === 'preserve-area' && areaFor(view.pinFor)) { view.area = d.sels?.length ? d : null; areaHint(); if (d.done && view.area) areaDone(); return; }
  if (d.type === 'preserve-pin' && view.pinFor?.startsWith('move:')) {
    const p = c.pins.find((x) => String(x.id) === view.pinFor.slice(5));
    view.pinFor = null; sendMode();
    if (p) { markSaved({ id: p.id }); store.updatePin(id, p.id, { body: p.body, meta: { ...p.meta, layouts: { ...p.meta?.layouts, [d.layout || view.layout]: { blockId: d.blockId, x: d.x, y: d.y } } } }).then(() => toast('Stop moved')); }
    copyPage(id); return;
  }
  if (d.type === 'preserve-pin' && view.pinFor) {
    const forWhat = view.pinFor;
    view.pinFor = null; sendMode(); $('#hint').textContent = ''; $('#hint').hidden = true;
    noteDialog(forWhat, null, async (vals) => {
      const pin = { blockId: d.blockId, x: d.x, y: d.y, layout: d.layout, label: d.label, pageId: (pageAtPath(c, d.page) || pageNow(c))?.id };
      markSaved({ kind: forWhat === 'tour' ? 'tour' : 'issue', body: vals.body });
      // The note shows in the list at once, marked "Saving…", until the save comes back (2 to 3 seconds); the list used
      // to stay unchanged until then, as if nothing had been captured (product QA, 2026-12-09; Jeremy agreed).
      const here = () => view.id === id && location.hash.includes(id);
      view.saving = { tab: forWhat === 'tour' ? 'tour' : 'check', body: vals.body }; if (here()) copyPage(id);
      try {
      if (forWhat === 'tour') await store.addPin(id, { ...pin, kind: 'tour', body: vals.body, meta: { title: vals.title }, ...(tourWide(c) ? { sort: Math.max(-1, ...pinsFor(c, 'tour').map((p) => p.sort ?? 0)) + 1 } : {}) });
      else await store.addPin(id, { ...pin, kind: 'issue', body: vals.body, meta: {} });
      } finally { view.saving = null; if (here()) copyPage(id); }
      toast(forWhat === 'tour' ? 'Tour stop saved' : 'Issue saved');
    });
    copyPage(id);
  }
}
// The "…" menu next to a Preserve's title closes on a click anywhere else, or Esc.
addEventListener('click', (e) => { const m = $('#more'); if (m && !m.hidden && !e.target.closest('#more,#morebtn')) m.hidden = true; });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#more') && !$('#more').hidden) $('#more').hidden = true; });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && view.fontShown && !view.pinFor) { showFont(null); if (view.id) copyPage(view.id); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && view.pinFor) { view.pinFor = null; sendMode(); if (view.id) copyPage(view.id); } });

// A small form in a dialog (instead of the browser's prompt box). kind: issue | tour.
// kind 'intro' is the Tour's intro card (a 'tour' row with meta.intro and no spot); editing one passes kind 'tour'.
function noteDialog(kind, current, save) {
  const dlg = $('#dlg'), f = $('#dlgf');
  const intro = kind === 'intro' || !!current?.meta?.intro;
  const tour = kind === 'tour' || intro;
  const fnote = kind === 'finding';
  // An intro card's title is optional: the card reads well as its words alone (Jeremy's Capital Group intro, 2026-12-23).
  f.innerHTML = `<h2>${intro ? 'Intro card' : tour ? (current ? 'Edit tour stop' : 'New tour stop') : fnote ? 'Add a note' : 'What’s wrong here?'}</h2>
    ${intro ? `<label>Title <span class="opt">optional</span><input name="title" value="${esc(current?.meta?.title || '')}" placeholder="The challenge in a few words"></label>`
      : tour ? `<label>Title<input name="title" value="${esc(current?.meta?.title || '')}" placeholder="Layered hero portrait" required></label>` : ''}
    <label>${intro ? 'Text' : tour ? 'Note' : fnote ? 'What do you see? Anything you add helps us fix it.' : 'Describe it in your own words'}<textarea name="body" rows="${intro ? 6 : 4}" required placeholder="${intro ? 'The project’s challenge and goals. Visitors read this before the stops.' : tour ? 'What visitors should notice here, and why it matters.' : fnote ? 'For example: on my site you can drag the pictures sideways.' : 'For example: this slideshow doesn’t move, or the logo is the wrong color.'}">${esc(current?.body || '')}</textarea></label>
    <div class="row end"><button class="btn secondary" value="cancel" formnovalidate>Cancel</button><button class="btn" value="ok">Save</button></div>`;
  f.onsubmit = (e) => { if (e.submitter?.value !== 'ok') return; const v = Object.fromEntries(new FormData(f));
    // Spaces alone used to close the box and save nothing, without a word (product QA, 2026-12-09).
    if (!v.body?.trim()) { e.preventDefault(); const t = f.querySelector('textarea'); t.value = ''; t.reportValidity(); return; }
    save({ title: (v.title || '').trim(), body: v.body.trim() }); };
  dlg.showModal();
  f.querySelector('input,textarea')?.focus();
}

// The bar over the preview while a stop's area is being selected: what to do, and Write tour stop once something is
// selected (Jeremy's words, 2026-12-29). A touch screen has no Shift, and a tap picks one element and goes straight on
// to writing the stop, so there it says only how to pick one.
const areaWords = (n) => matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches
  ? 'Tap an element on the page to highlight at this tour stop.'
  : n ? `${n === 1 ? '1 element' : `${n} elements`} selected. Shift-click to select more.`
    : 'Select elements on the page to highlight at this tour stop. Shift-click to select multiple elements.';
function areaHint() {
  const h = $('#hint'); if (!h) return;
  const n = view.area?.sels?.length || 0;
  h.classList.add('act');
  h.innerHTML = `<span class="grip" title="Drag to move" aria-hidden="true">⠿</span><span>${areaWords(n)}</span> <button type="button" class="pbtn" id="adone" ${n ? '' : 'disabled'}>Write tour stop</button> <button type="button" class="pbtn ghost" id="acancel">Cancel</button>`;
  $('#adone').onclick = areaDone;
  $('#acancel').onclick = () => { view.pinFor = null; sendMode(); copyPage(view.id); };
  moveableBar(h);
}
// The bar sits over the top of the preview, often right on the site's own menu, and it takes clicks while a stop's
// area is being selected: Dave couldn't pick the location menu under it on his Judge Global Preserve (2026-12-21).
// It can be dragged anywhere over the preview, and stays where it was put while this Preserve is open.
function moveableBar(h) {
  const fw = $('#fw'); if (!fw) return;
  const place = () => {
    if (!view.hintAt) return;
    const x = Math.max(0, Math.min(view.hintAt.x, fw.clientWidth - h.offsetWidth)), y = Math.max(0, Math.min(view.hintAt.y, fw.clientHeight - h.offsetHeight));
    Object.assign(h.style, { left: `${x}px`, top: `${y}px`, transform: 'none' });
  };
  place();
  h.onpointerdown = (e) => {
    if (e.target.closest('button') || e.button) return;
    e.preventDefault();
    const r = h.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    h.setPointerCapture(e.pointerId); h.classList.add('drag');
    h.onpointermove = (m) => { const f = fw.getBoundingClientRect(); view.hintAt = { x: m.clientX - f.left - dx, y: m.clientY - f.top - dy }; place(); };
    h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; h.classList.remove('drag'); };
  };
}
function areaDone() {
  const a = view.area, forWhat = view.pinFor, id = view.id; if (!a?.sels?.length) return;
  const c = scoped(store.copy(id));
  view.pinFor = null; sendMode();
  if (forWhat.startsWith('move:')) {
    const p = c.pins.find((x) => String(x.id) === forWhat.slice(5));
    if (p) { markSaved({ id: p.id }); store.updatePin(id, p.id, { body: p.body, meta: { ...p.meta, layouts: { ...p.meta?.layouts, [a.layout || view.layout]: { blockId: a.blockId, x: a.x, y: a.y, area: a.sels } } } }).then(() => toast('Stop updated')); }
    copyPage(id); return;
  }
  noteDialog('tour', null, async (vals) => {
    const pin = { blockId: a.blockId, x: a.x, y: a.y, layout: a.layout, label: a.label, pageId: (pageAtPath(c, a.page) || pageNow(c))?.id };
    markSaved({ kind: 'tour', body: vals.body });
    const here = () => view.id === id && location.hash.includes(id);
    view.saving = { tab: 'tour', body: vals.body }; if (here()) copyPage(id);
    try { await store.addPin(id, { ...pin, kind: 'tour', body: vals.body, meta: { title: vals.title, area: a.sels }, ...(tourWide(c) ? { sort: Math.max(-1, ...pinsFor(c, 'tour').map((p) => p.sort ?? 0)) + 1 } : {}) }); }
    finally { view.saving = null; if (here()) copyPage(id); }
    toast('Tour stop saved');
  });
  copyPage(id);
}
function startPin(forWhat) { view.pinFor = view.pinFor === forWhat ? null : forWhat; sendMode(); copyPage(view.id); }
// While a pin is being placed its button turns green; the label stays the same (the hint above the preview says what to do).
const pinButton = (forWhat, label) => `<button class="btn small ${view.pinFor === forWhat ? '' : 'secondary'}" data-pin="${forWhat}" aria-pressed="${view.pinFor === forWhat}">${label}</button>`;
// The words of the block a pin is on are kept for us (refinement, the team) but not shown: "Show" finds the pin,
// and the label was often noisy, a whole menu in capitals (Jeremy, 2026-12-09).
const pinList = (c, tab, opts = {}) => {
  const list = pinsFor(c, tab), shown = opts.only ? list.filter(opts.only) : list;
  const pending = view.saving?.tab === tab && !list.some((p) => p.body === view.saving.body)
    ? `<li class="saving"><span class="pbody">${esc(view.saving.body)}</span><small>Saving…</small></li>` : '';
  if (!shown.length && !pending) return opts.empty ? `<p class="sub">${opts.empty}</p>` : '';
  return `<ol class="pins ${tab === 'tour' ? 'tour' : ''}">${shown.map((p) => `<li value="${list.indexOf(p) + 1}">${p.meta?.title ? `<b>${esc(p.meta.title)}</b>` : ''}<span class="pbody">${esc(p.body)}</span>
    <small>${esc([tab === 'tour' ? '' : LAYOUT_NAME[p.layout] || p.layout, tab === 'check' && c.lastRoundAt && p.at <= c.lastRoundAt && !p.meta?.round_result ? 'earlier round' : ''].filter(Boolean).join(' · '))}</small>
    ${tab === 'check' && p.meta?.round_result ? aiNote(p) : ''}
    ${tab === 'tour' && tourWide(c) ? `<small>${esc(pageName((c.whole || c).pages.find((g) => g.id === pinPage(c.whole || c, p)) || { path: '' }))} page</small>` : ''}
    ${tab === 'tour' && onScreen(c, p) && view.missing.includes(stopAt(p).blockId) ? '<small class="warn">This stop no longer lands on the page. Move it to the right spot.</small>' : ''}
    <span class="row">${isSaved(p) ? SAVED_TICK : ''}<button class="link" data-goto="${esc(tab === 'tour' ? stopAt(p).blockId : p.blockId)}" data-n="${list.indexOf(p) + 1}"${tab === 'tour' && !onScreen(c, p) ? ` data-page="${esc(pinPage(c.whole || c, p))}"` : ''}>Show</button>${opts.edit ? `<button class="link" data-edit="${p.id}">Edit</button>${onScreen(c, p) ? `<button class="link" data-pin="move:${p.id}">${view.pinFor === 'move:' + p.id ? 'Selecting…' : tab === 'tour' ? 'Change area' : 'Move'}</button>` : ''}` : ''}${tab === 'tour' && tourWide(c) && opts.edit ? `<button class="link" data-up="${p.id}" aria-label="Earlier in the Tour" ${list.indexOf(p) ? '' : 'disabled'}>↑</button><button class="link" data-down="${p.id}" aria-label="Later in the Tour" ${list.indexOf(p) < list.length - 1 ? '' : 'disabled'}>↓</button>` : ''}${opts.remove !== false ? `<button class="link" data-rm="${p.id}">Remove</button>` : ''}</span></li>`).join('')}${pending}</ol>`;
};


// What the refinement made of the pin's note, when AI read it (harness/ai-pins.mjs). Fixed wording per pick; the
// model's own words are never shown.
const BY_DESIGN_TEXT = {
  'contact-details': 'Preserves replace email addresses, phone numbers and street addresses with placeholders, so a Preserve never stands in for your real site.',
  'pop-ups': 'Preserves leave out pop-ups, announcement bars, cookie banners and promo tabs.',
  'video-still': 'Preserves show a static frame for YouTube and Vimeo videos, except section backgrounds.',
  'looping-video': 'Preserves clip looping background video to a short loop.',
  'shopping-forms': 'In a Preserve, buttons that buy, book or send a form show a note that it’s a snapshot.',
};
const aiNote = (p) => {
  const m = p.meta || {};
  const t = m.ai_action === 'fonts' ? 'This looks like a font difference. You can choose the font in the Fonts step.'
    : m.ai_action === 'by-design' && BY_DESIGN_TEXT[m.ai_by_design] ? BY_DESIGN_TEXT[m.ai_by_design] + ' This stays as it is.'
    : m.ai_action === 'live-same' ? 'Your live site shows the same thing here, so a refinement can’t change it.'
    : m.ai_action === 'still' ? 'This part now shows a picture of your live site, so it looks right but doesn’t respond to clicks.'
    : '';
  return t ? `<small>${esc(t)}</small>` : '';
};

// The two groups after a refinement (Jeremy, 2026-12-03). An empty group isn't shown.
// After Request Manual Review, until our team hands the Preserve back (schema-refined-review.sql): Accept and Refine wait.
const WITH_TEAM = 'Our team is working on this Preserve, and will email you with an update within 72 hours.';
const refinedGroups = (c, rf) => [['Appear fixed', rf.fixed], ['Do not appear fixed', rf.notFixed]].filter(([, l]) => l.length)
  .map(([t, l]) => `<p class="fgroup"><b>${t}</b></p><ol class="pins findings refined">${l.map((p) => refinedItem(c, p)).join('')}</ol>`).join('');

// The button at the foot of a step leads to the step after it, whichever steps this Preserve has.
function nextButton(tab) {
  const k = view.steps?.[view.steps.indexOf(tab) + 1];
  const label = { brand: 'Next: Brand', cta: 'Next: Tour CTA', talent: 'Next: Add Your Team' }[k];
  return label ? `<button class="btn wide" data-t2="${k}">${label}</button>` : '';
}
function panel(c, review) {
  const id = c.id, P = $('#panel');
  const flash = view.flash ? `<p class="note ok">${view.flash}</p>` : '';
  const fix = review ? toFix(c) : 0;
  // Talent is typed straight into the panel (stored as copy_pin kind 'credit'): once drawn, the rows are left alone (a row takes its id from its own save), so a
  // save when a field loses focus never redraws the panel under the next click.
  const key = `${id}|${view.tab}|${view.talentKind || 'person'}|${c.status}|${view.flash || ''}`;
  if (view.tab === 'talent' && P.dataset.k === key) {
    return;
  }
  P.dataset.k = view.tab === 'talent' ? key : '';
  // Refine Preserve (user test, Jeremy 2026-12-07): no issue count, and it says the refinement can wait until the Tour
  // and Talent are done. The same button waits on the Talent tab, above Accept Preserve.
  const refineButton = `<button class="btn wide secondary" id="refine">Refine Preserve</button>
        <p class="fine">You can also refine later, after you create your Tour and add your Team.</p>`;
  const canRefine = fix && (c.rounds || 0) < store.MAX_ROUNDS && !c.manualReviewAt && !refinedOf(keptOf(c), null)?.all.some((p) => outcomeOf(p) === 'not-fixed');
  if (view.tab === 'check') {
    const capped = (c.rounds || 0) >= store.MAX_ROUNDS;
    // After a refinement: what it worked on, in two groups, then anything new (refinedOf).
    const rf = refinedOf(c), rfAll = refinedOf(c, null);
    const found = findingsOf(c).filter((p) => !rf?.stillQc.includes(p)), gone = dismissedOf(c);
    const newPin = (p) => !rf?.all.includes(p);
    const manual = !!rfAll?.all.some((p) => outcomeOf(p) === 'not-fixed');
    const other = view.layout === 'desktop' ? 'mobile' : 'desktop', otherN = findingsOf(c, other).filter((p) => p.layout === other && !inView(p, view.layout)).length;
    // Preserves checked before unplaced findings became answerable (2026-11-21) keep them only as text: listed with the
    // rest, without buttons.
    const older = found.some((p) => !p.blockId) ? [] : (c.findings || []).map((f) => (typeof f === 'string' ? { text: f } : f))
      .filter((f) => !f.pinned && !HIDDEN.has(f.code) && !/pixels wide|browser window/.test(f.text || ''))
      .map((f) => ({ ...f, text: f.code ? pageMessage(f.code) : f.text }));
    const notMade = !waitingPages(c).length && c.pagesJob?.dropped?.length && Date.now() - Date.parse(c.pagesJob.finishedAt || 0) < 3 * 864e5 ? c.pagesJob.dropped : [];
    P.innerHTML = `<h2>Look and Feel</h2>${c.refineFailed ? '<p class="note">This refinement didn’t finish and we’re investigating.</p>' : ''}${notMade.length ? `<p class="note">We couldn’t preserve ${notMade.length === 1 ? 'the ' + esc(pageName({ path: notMade[0] })) + ' page' : 'these pages: ' + esc(notMade.map((x) => pageName({ path: x })).join(', '))}, so ${notMade.length === 1 ? 'it isn’t' : 'they aren’t'} part of this Preserve.</p>` : ''}
      <p class="fgroup">You can flag components that don’t match the look and feel of the live site, and we’ll attempt to address by refining this Preserve.</p>
      ${rf?.all.length ? refinedGroups(c, rf) : ''}
      <p class="fgroup"><b>${rf?.all.length ? 'New issues' : 'Your review'}</b>: Flag and describe anything that doesn’t match the look and feel of the live site.</p>
      <p>${pinButton('check', `${ic('plus')} Issue`)}</p>
      ${pinList(c, 'check', { only: newPin })}
      ${capped ? `<p class="note">We’ve refined this Preserve as far as we can for now. What’s still off is logged, and we’ll let you know when we can do better. You can accept it as it is, or leave it here.</p>`
        : ''}
      ${found.length || older.length || gone.length || otherN ? '<p class="fgroup"><b>Our review</b>: Let us know whether issues we identified through an automated quality check should be fixed.</p>' : ''}
      ${found.length || older.length ? `
        <ol class="pins findings">${found.map((p, i) => `<li class="${p.blockId ? '' : 'nopin'}">${p.blockId ? `<b class="ltr">${letter(letteredOf(c).indexOf(p))}</b>` : ''}<span class="pbody">${esc(fText(p))}</span>${cropPair(c, p)}${p.meta?.note ? `<small class="fnote">${esc(p.meta.note)}</small>` : ''}
          <span class="row wrap">${VERDICTS.map(([v, t]) => `<button class="chip ${verdictOf(p) === v ? 'on' : ''}" data-verdict="${v}" data-fid="${p.id}">${t}</button>`).join('')}${p.blockId ? `<button class="link" data-goto="${esc(p.blockId)}" data-n="${letter(letteredOf(c).indexOf(p))}">Show</button>` : ''}${verdictOf(p) === 'fix' ? `<button class="link" data-fnote="${p.id}">${p.meta?.note ? 'Edit note' : 'Add note'}</button>` : ''}${isSaved(p) ? SAVED_TICK : ''}</span></li>`).join('')}${older.map((f) => `<li class="nopin"><span class="pbody">${esc(f.text)}</span></li>`).join('')}</ol>` : ''}
      ${gone.length ? `<details class="dismissed"><summary>${cap(count(gone.length, 'issue'))} you said ${gone.length === 1 ? 'is' : 'are'} fine</summary>
        <ul class="pins findings">${gone.map((p) => `<li><span class="pbody">${esc(fText(p))}</span>
          <span class="row wrap"><button class="chip on" data-verdict="not-a-problem" data-fid="${p.id}" title="Press to ask about it again">Not an issue</button></span></li>`).join('')}</ul></details>` : ''}
      ${otherN ? `<p class="fine"><button class="link" data-l2="${other}">${cap(count(otherN, 'more issue'))} on ${other === 'mobile' ? 'Phone' : 'Desktop'} view</button></p>` : ''}
      ${blanket(c) && ownFonts(c).length && !ownFontsShown(c) ? '<p class="fine">Rather not use one of your site’s fonts? <button class="link" id="subsfor">Use a substitute font</button></p>' : ''}
      <div class="stack"><button class="btn wide" data-t2="tour">Next: Create Tour</button>
      ${c.manualReviewAt ? `<p class="fine">${WITH_TEAM}</p>`
        : manual ? `<button class="btn wide secondary" id="manual">Request Manual Review</button>
        <p class="fine">Our team will work on this Preserve, and will email you with an update within 72 hours.</p>`
        : fix && !capped ? refineButton : ''}
</div>`;
    // An inner page that didn't come out right can be left out, and the rest accepted (Jeremy, 2026-12-07). The home
    // page always stays. Until Accept it can be put back.
    const pg = review && pageNow(c);
    if (pg?.path && pg.leftOut) {
      P.innerHTML = `<h2>Look and Feel</h2><p class="note">This page is left out. It won’t be part of your Preserve when you accept it.</p>
        <p><button class="btn small secondary" id="putback">Put this page back</button></p>
        <div class="stack"><button class="btn wide" data-t2="tour">Next: Create Tour</button></div>`;
    } else if (pg?.path) {
      P.querySelector('h2').insertAdjacentHTML('afterend', '<p class="fine">Can’t get this page right? <button class="link" id="leaveout">Leave this page out</button> and accept the rest.</p>');
    }
  } else if (view.tab === 'fonts') {
    loadSubstitutes(c);
    P.innerHTML = `<h2>Fonts</h2>${fontGroups(c)}
      <div class="stack"><button class="btn wide" data-t2="check">Next: Look and Feel</button></div>`;
  } else if (view.tab === 'tour') {
    // Saving the button redraws this panel; keep what is being typed in the other box.
    const ae = document.activeElement, keepCta = ae && /^(sc[lu]|tdsrc)$/.test(ae.id || '') ? { id: ae.id, v: ae.value, s: ae.selectionStart } : null;
    const lost = pinsFor(c, 'tour').filter((p) => onScreen(c, p) && view.missing.includes(stopAt(p).blockId)).length;
    P.innerHTML = `${flash}<h2>Guided Tour <span class="opt">optional</span></h2><p class="fgroup">Create a tour through your Preserve by directing visitors to components that reflect your strategic, creative, or technical work.</p>
      ${lost ? `<p class="note">${cap(count(lost, 'stop'))} no longer ${lost === 1 ? 'lands' : 'land'} on the page. Move ${lost === 1 ? 'it' : 'them'} below.</p>` : ''}
      ${tourBody(c)}
      ${review && view.brandStep === c.id ? '' : brandLink(c)}
      ${review && view.ctaStep === c.id ? '' : ctaSection(true)}
      ${review ? `<div class="stack">${nextButton('tour')}</div>` : ''}`;
    if (keepCta) { const el = $('#' + keepCta.id); if (el) { el.value = keepCta.v; el.focus(); try { el.setSelectionRange(keepCta.s, keepCta.s); } catch {} } }
    wireStudioCta(() => keepTyping(() => copyPage(c.id)));
    wireDraft(c);
    wireTourPath(c);
  } else if (view.tab === 'brand') {
    P.innerHTML = `${flash}${brandSection(true)}<div class="stack">${nextButton('brand')}</div>`;
    wireBrand(() => keepTyping(() => copyPage(c.id)));
  } else if (view.tab === 'cta') {
    P.innerHTML = `${flash}${ctaSection(true, true)}<div class="stack">${nextButton('cta')}</div>`;
    wireStudioCta(() => keepTyping(() => copyPage(c.id)));
  } else if (view.tab === 'talent') {
    // Two kinds of Talent (Jeremy, 2026-11-18): people (individuals, agencies) and tools (Squarespace, Claude, ...).
    // The toggle picks which list is being edited; entries made before it have no type and count as people.
    const tk = view.talentKind || 'person';
    const cr = pinsFor(c, 'talent').filter((p) => talentKind(p) === tk);
    P.innerHTML = `${flash}<h2>Team <span class="opt">optional</span></h2><p class="fgroup">Credit the people behind this design.</p>
      <div class="seg tk">${TALENT_KINDS.map(([k, l]) => `<button data-tk="${k}" class="${k === tk ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="crl">${cr.map((p) => credRow(p, tk)).join('')}</div>
      <p><button class="btn small secondary" id="addcr">${ic('plus')} ${tk === 'tool' ? 'Tool' : 'Team Member'}</button></p>
      ${review ? `<div class="stack">${canRefine ? '<button class="btn wide secondary" id="refine">Refine Preserve</button>' : ''}${c.manualReviewAt ? `<p class="fine">${WITH_TEAM}</p>` : unanswered(c).length ? `<p class="fine">Before you can accept this Preserve, you’ll need to finish the <button class="link" data-t2="fonts">Fonts</button> step.</p>` : ''}${waitingPages(c).length ? `<p class="fine">You can accept once your other ${waitingPages(c).length === 1 ? 'page is' : 'pages are'} ready.</p>` : ''}${acceptByLine(c)}<button class="btn wide" id="acc" ${unanswered(c).length || c.manualReviewAt || offerEnded(c) || waitingPages(c).length ? 'disabled' : ''}>${esc(acceptLabel(c))}</button></div>` : ''}`;
  } else if (view.tab === 'share') {
    const base = store.link({ name: '' }).slice(0, -1);
    P.innerHTML = `${flash}<h2>Share</h2><label>Link <span class="fine">(click the name to change it)</span>
        <div class="linkedit"><span>${esc(base.replace(/^https?:\/\//, ''))}</span><input id="nm" value="${esc(c.name)}" spellcheck="false" aria-label="Name in the link"><span>/</span></div></label>
      <div class="row"><button class="btn small" id="cl">Copy link</button><button class="btn small secondary" id="ce">Copy embed code</button><a class="btn small secondary" href="${esc(store.link(c))}" target="_blank" rel="noopener">View</a></div>
      <p class="fine">Old links keep working after a name change. Embed codes never change.</p>
      ${unacceptUntil(c) ? `<p class="fine">Changed your mind? <button class="link" id="unacc">Unaccept</button> (until ${esc(unacceptUntil(c).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }))})</p>` : ''}
      <h3>Start with Tour &amp; Team open</h3><p class="fine">Visitors see a “Take the design tour” button. Turn this on to show your tour stops and Team right away instead. On phones it always starts as the button.</p>
      <div class="stack tstart">${START_VIEWS.map(([k, t]) => `<label class="switch"><input type="checkbox" data-start="${k}" ${c.tourStart?.[k] === true ? 'checked' : ''}><span class="knob"></span><span>${t}</span></label>`).join('')}</div>
`;
  }
  const on = (sel, f) => { const el = P.querySelector(sel); if (el) el.onclick = f; };
  on('#leaveout', async () => {
    const g = pageNow(c);
    if (!g || !(await confirmCard({ title: 'Leave this page out?', body: `Visitors won’t see the ${pageName(g)} page. You can put it back any time until you accept or refine this Preserve.`, ok: 'Leave it out' }))) return;
    const err = await store.setPageLeftOut(id, g.id, true); if (err) alert(err); else toast('Page left out');
  });
  on('#putback', async () => { const g = pageNow(c); const err = g && await store.setPageLeftOut(id, g.id, false); if (err) alert(err); else toast('Page put back'); });
  P.querySelectorAll('[data-pin]').forEach((b) => (b.onclick = () => startPin(b.dataset.pin)));
  P.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => store.removePin(id, b.dataset.rm)));
  P.querySelectorAll('[data-goto]').forEach((b) => (b.onclick = () => {
    // A pin placed on the other layout: switch to it, then scroll once the page is loaded.
    // Scroll to the marker itself (its letter or number), not the middle of the block it sits on: a finding about the
    // first screen sits on the whole page, whose middle is far from the marker (Jeremy, 2026-11-23).
    const go = { blockId: b.dataset.goto, n: b.dataset.n };
    if (b.dataset.layout && b.dataset.layout !== view.layout) { view.layout = b.dataset.layout; view.gotoAfter = go; copyPage(id); return; }
    // A Tour stop on another page: open that page, then scroll to it.
    if (b.dataset.page && b.dataset.page !== pageNow(c)?.id) { view.page = b.dataset.page; view.missing = []; view.gotoAfter = go; copyPage(id); return; }
    frameWin()?.postMessage({ type: 'preserve-scroll-to', ...go }, '*');
  }));
  P.querySelectorAll('[data-l2]').forEach((b) => (b.onclick = () => { view.layout = b.dataset.l2; view.pinFor = null; copyPage(id); }));
  P.querySelectorAll('[data-verdict]').forEach((b) => (b.onclick = () => {
    const p = c.pins.find((x) => String(x.id) === b.dataset.fid);
    const v = verdictOf(p) === b.dataset.verdict ? null : b.dataset.verdict;   // clicking the chosen answer again clears it
    markSaved({ id: p.id });
    store.updatePin(id, p.id, { body: p.body, meta: { ...p.meta, verdict: v, marked_at: v ? new Date().toISOString() : null } });
  }));
  // "Issue is fixed" / "Issue is not fixed" after a refinement; pressing the chosen one again clears it. On a suspected
  // issue found again, "fixed" is also its answer for later rounds (verdict 'fixed': never asked again) and the
  // refinement leaves it alone; otherwise it stays "Fix issue". The person's own pins marked fixed are left out of the
  // next refinement (refine_copy).
  P.querySelectorAll('[data-outcome]').forEach((b) => (b.onclick = () => {
    const p = [...c.pins, ...(c.pastFindings || [])].find((x) => String(x.id) === b.dataset.oid);
    if (!p) return;
    const o = outcomeOf(p) === b.dataset.outcome ? null : b.dataset.outcome;
    const meta = { ...p.meta, outcome: o, outcome_at: o ? new Date().toISOString() : null };
    if (p.kind === 'finding' && c.pins.includes(p)) meta.verdict = o === 'fixed' ? 'fixed' : 'fix';
    markSaved({ id: p.id });
    store.updatePin(id, p.id, { body: p.body, meta });
  }));
  // A note on one of our findings (Jeremy, 2026-11-24): what the person sees, in their words. The refinement reads it
  // with our description when it picks a fix.
  P.querySelectorAll('[data-fnote]').forEach((b) => (b.onclick = () => { const p = c.pins.find((x) => String(x.id) === b.dataset.fnote); noteDialog('finding', { body: p.meta?.note || '' }, async (v) => { markSaved({ id: p.id }); await store.updatePin(id, p.id, { body: p.body, meta: { ...p.meta, note: v.body } }); }); }));
  // Moving a stop earlier or later in a Tour across pages: the whole order is saved (copy_pin.sort).
  const reorder = (pid, by) => { const l = pinsFor(c, 'tour').map((p) => p.id), i = l.indexOf(pid), j = i + by;
    if (i < 0 || j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; markSaved({ id: pid }); store.setPinOrder(id, l); };
  P.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => reorder(b.dataset.up, -1)));
  P.querySelectorAll('[data-down]').forEach((b) => (b.onclick = () => reorder(b.dataset.down, 1)));
  P.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { const p = (c.whole || c).pins.find((x) => String(x.id) === b.dataset.edit); noteDialog('tour', p, async (v) => { markSaved({ id: p.id }); await store.updatePin(id, p.id, { body: v.body, meta: { ...p.meta, title: v.title } }); toast(p.meta?.intro ? 'Intro card saved' : 'Tour stop saved'); }); }));
  P.querySelectorAll('[data-t2]').forEach((b) => (b.onclick = () => { view.tab = b.dataset.t2; view.pinFor = null; sendMode(); copyPage(id); }));
  // The small way to use a substitute for one of the site's fonts (Preserves under the terms): the Fonts step, with them.
  if ($('#subsfor')) $('#subsfor').onclick = () => { view.subsFor = id; view.tab = 'fonts'; view.pinFor = null; sendMode(); copyPage(id); };
  on('#acc', () => oneAtATime(() => accept(id)));
  on('#unacc', () => oneAtATime(() => unacceptCopy(id)));
  P.querySelectorAll('[data-font]').forEach((b) => (b.onclick = () => store.setFont(id, b.dataset.fid, b.dataset.font)));
  P.querySelectorAll('[data-showfont]').forEach((b) => (b.onclick = () => {
    const f = c.fonts.find((x) => x.id === b.dataset.showfont);
    if (view.fontShown === f.id) { showFont(null); copyPage(id); return; }
    frameWin()?.postMessage({ type: 'preserve-scroll-to', blockId: f.block }, '*');
    showFont(f); copyPage(id);
  }));
  P.querySelectorAll('[data-adobe]').forEach((b) => (b.onclick = () => adobeCard(c)));
  // "I don't have an Adobe account" sets each Adobe font to its substitute; "I have an Adobe account" undoes it.
  P.querySelectorAll('[data-adobeno]').forEach((b) => (b.onclick = async () => {
    const choice = b.dataset.adobeno === '1' ? 'lookalike' : 'keep';
    for (const f of (c.fonts || []).filter((x) => x.holder === 'platform')) await store.setFont(id, f.id, choice);
    if (choice === 'keep') adobeCard(store.copy(id) || c);
  }));
  on('#manual', () => oneAtATime(async () => {
    await store.requestManualReview(id);
    if (!store.copy(id)?.manualReviewAt) return;   // the database said no (the reason was shown)
    toast('Sent to our team');
  }));
  on('#refine', () => oneAtATime(async () => {
    // A refinement takes a while, so it never starts on one click (user test, Jeremy 2026-12-07).
    const go = await confirmCard({ title: 'Start the refinement now?',
      points: ['Your refined Preserve will usually take about half an hour, sometimes up to an hour.',
        'We’ll email you when it’s ready.',
        'You don’t have to start it now. You can create your Tour and add your Team first, then refine when you’re done.',
        // A page left out isn't captured again (schema-inner-pages.sql refine_copy), so it can't be put back afterwards.
        ...((c.whole || c).pages || []).filter((g) => g.leftOut).map((g) => `The ${pageName(g)} page you left out won’t be in the refined Preserve.`)],
      ok: 'Start refinement', cancel: 'Not yet' });
    if (!go) return;
    await store.refine(id);
    const c2 = store.copy(id);
    if (c2?.status !== 'processing') return;   // the database said no (the reason was shown)
    goDashboard();
    underwayCard(c2, true);
  }));
  on('#cl', () => copyText(store.link(c), 'Link'));
  on('#ce', () => embedCard(c));
  P.querySelectorAll('[data-start]').forEach((b) => (b.onchange = async () => {
    const start = Object.fromEntries([...P.querySelectorAll('[data-start]')].filter((x) => x.checked).map((x) => [x.dataset.start, true]));
    const err = await store.setTourStart(id, start);
    toast(err || 'Saved. Visitors see the change in a minute or two.');
  }));
  P.querySelectorAll('[data-tk]').forEach((b) => (b.onclick = () => { view.talentKind = b.dataset.tk; panel(scoped(store.copy(id)) || c, review); }));  // the current Preserve, not the one drawn with: saved Talent isn't in that one  // the current Preserve, not the one drawn with: saved Talent isn't in that one
  on('#addcr', () => { $('#crl > p.fine')?.remove(); const row = document.createElement('div'); row.innerHTML = credRow(null, view.talentKind || 'person'); $('#crl').appendChild(row.firstElementChild); wireCred(id); row.remove(); $('#crl').lastElementChild.querySelector('input').focus(); });
  wireCred(id);
  const nm = $('#nm');
  if (nm) {
    const save = async () => { if (nm.value.trim() === c.name) return; const err = await store.rename(id, nm.value); toast(err || 'Link updated. The old one still works.'); if (err) nm.value = c.name; };
    nm.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); nm.blur(); } if (e.key === 'Escape') { nm.value = c.name; nm.blur(); } };
    nm.onblur = save;
    nm.oninput = () => { nm.style.width = Math.max(4, nm.value.length + 1) + 'ch'; }; nm.oninput();
  }
}

// One row per font (font licensing decisions, 2026-10-26): the original's name, a before/after sample, where it shows,
// and the choices that fit who holds the license.
const FOX = 'The quick brown fox';   // capture.mjs FOX_TEXT
// The weight and capitals the lookalike is drawn in for the face the comparison shows (runner.mjs fontRows faces[].look).
// Preserves made before 2026-11-17 have neither: the original's weight, as written.
const lookOf = (f) => {
  const face = (f.faces || []).find((x) => x.look && x.weight === f.fox?.weight && x.style === f.fox?.style) || (f.faces || []).find((x) => x.look);
  return { weight: face?.look.weight || f.fox?.weight || '400', caps: !!(f.fox?.caps || face?.look.caps) };
};
// The Fonts step in groups, each with one line saying what it needs (Jeremy, 2026-11-23); no overview paragraph.
//   Licensed fonts: ones the owner added to their site; the person confirms their rights or picks the substitute.
//   Adobe fonts: shown with their lookalike; what the line says depends on the Adobe connection.
function fontGroups(c) {
  const shown = fontsShown(c), adobe = store.adobe?.();
  const lic = shown.filter((f) => f.holder !== 'platform'), ado = shown.filter((f) => f.holder === 'platform');
  const steps = '<button class="link" data-adobe="1">these steps</button>';
  // Until Adobe is connected, the review shows these fonts as the site does; visitors get them only with a connection.
  const real = adobeReal(c), none = adobeNoAccount(c);
  const adoLine = adobe?.state === 'ok' ? 'Your Adobe account can’t show these fonts, so they will be replaced by a substitute.'
    : none ? 'You haven’t connected your Adobe Creative Cloud account, so your Preserve is using substitutes for these fonts.'
    : adobe?.state === 'checking' ? `Connecting to your Adobe account. ${real ? 'Until then, your Preserve shows these fonts as your site does.' : 'Until it’s connected, these fonts show their substitute.'}`
    : adobe ? `We can’t reach your Adobe account. ${real ? 'Your Preserve shows these fonts as your site does while you review, but visitors will see a substitute unless you' : 'These fonts will be replaced by a substitute unless you'} connect again with a new token by following ${steps}.`
    // Not connected yet (Jeremy, 2026-12-08): one line and two buttons.
    : 'Connect your Adobe Creative Cloud account to use these Adobe Fonts. If you don’t have a Creative Cloud account, use the suggested substitute.';
  // "I don't have an Adobe account" (Jeremy, 2026-12-01): asked for each Preserve; the substitutes show at once.
  const choice = adobe?.state === 'ok' || adobe?.state === 'checking' ? ''
    : none ? '<div class="row wrap"><button class="chip" data-adobeno="0">I have an Adobe account</button></div>'
    : adobe ? '<div class="row wrap"><button class="chip" data-adobeno="1">I don’t have an Adobe account</button></div>'
    : '<div class="row wrap"><button class="btn small" data-adobe="1">Connect account</button><button class="btn small secondary" data-adobeno="1">Use substitute</button></div>';
  const licLine = blanket(c) ? '<b>Your site’s fonts</b>: Your Preserve uses these fonts as your site does. To use a substitute instead, select it.'
    : '<b>Licensed fonts</b>: Confirm you have the right to use these fonts or select the substitute.';
  return (lic.length ? `<p class="fgroup">${licLine}</p>${lic.map((f) => fontRow(c, f)).join('')}` : '')
    + (ado.length ? `<p class="fgroup"><b>Adobe Fonts</b>: ${adoLine}</p>${choice}${ado.map((f) => fontRow(c, f, real)).join('')}` : '');
}
function fontRow(c, f, adobeShown = false) {
  const adobeFont = f.holder === 'platform';
  const look = adobeFont ? !adobeShown : f.decision === 'lookalike';
  const chip = (v, t) => `<button class="chip ${f.decision === v ? 'on' : ''}" data-font="${v}" data-fid="${f.id}">${t}</button>`;
  // Fonts whose file was uploaded on this Preserve before uploads were dropped (2026-11-23) keep using it.
  const actions = adobeFont ? ''
    : f.decision === 'upload' ? `<span class="fine">Using your file ${esc(f.file)}.</span>${chip('lookalike', 'Use substitute')}`
    // Under the terms a font with no choice is kept, so "Keep font" shows as picked (set_font_choice 'keep' is the same).
    : blanket(c) ? `<button class="chip ${f.decision !== 'lookalike' ? 'on' : ''}" data-font="keep" data-fid="${f.id}">Keep font</button>${chip('lookalike', 'Use substitute')}`
    : `${chip('keep', 'I have the rights')}${chip('lookalike', 'Use substitute')}`;
  // "The quick brown fox" in both fonts (Jeremy, 2026-11-16): a picture of it drawn by the live site in the original
  // (capture.mjs foxPicture; Adobe files can't be shipped, pictures can), and the same words set here in the lookalike,
  // same size, weight and style. Preserves captured before that have a picture of the page's own words instead.
  const fam = (n) => `font-family:'${esc(n || '')}',sans-serif`;
  let site, alt = null;
  if (f.fox) {
    site = `<img class="fox" src="${esc(f.fox.file)}" alt="${FOX} in ${esc(f.name)}">`;
    // As the Preserve would draw it: in the weight that looks as heavy as the original (not the same number), and in
    // capitals when the site shows these words in capitals or the lookalike stands in for a capitals-only face.
    const lk = lookOf(f);
    if (f.look) alt = `<span class="fsample fox" style="${fam(f.look)};font-weight:${esc(lk.weight)};font-style:${esc(f.fox.style)}${lk.caps ? ';text-transform:uppercase' : ''}">${FOX}</span>`;
  } else {
    // A font we couldn't photograph on the live site shows its name in place of the picture.
    const words = f.text || f.name;
    site = f.sample ? `<img src="${esc(f.sample)}" alt="${esc(words)} in ${esc(f.name)}">` : `<span class="fsample">${esc(words)}</span>`;
    if (f.look) alt = `<span class="fsample" style="${fam(f.look)}">${esc(words)}</span>`;
  }
  // The second row is always the lookalike, so there's something to compare (Jeremy, 2026-11-16).
  const second = f.decision === 'upload' || !alt ? '' : `<span class="fl">${look ? `In your Preserve: ${esc(f.look)}` : `Substitute: ${esc(f.look)}`}</span>${alt}`;
  return `<div class="font ${!adobeFont && !f.decision && !blanket(c) ? 'todo' : ''}"><div class="row spread"><b>${esc(f.name)}</b><button class="link" data-showfont="${f.id}">${view.fontShown === f.id ? 'Hide on page' : 'Show on page'}</button></div>
    <div class="fsamples ${f.fox ? 'fox' : ''}"><span class="fl">${look ? 'On your site' : 'On your site and in your Preserve'}</span>${site}
      ${second}</div>
    ${actions ? `<div class="row wrap">${actions}</div>` : ''}
    ${view.fontErr?.fid === f.id ? `<p class="fine bad">${esc(view.fontErr.text)}</p>` : f.problem ? `<p class="fine bad">${esc(f.problem)}</p>` : ''}</div>`;
}
// No checkbox above Accept (Jeremy, 2026-11-23): each right is confirmed where it's given, one font at a time, and
// recorded with who and when ("I have the rights"). Accept waits only for licensed fonts that haven't been answered.
const unanswered = (c) => blanket(c) ? [] : (c.fonts || []).filter((f) => f.holder === 'user' && !f.decision && !f.covered);
let lookLoaded = '';
function loadSubstitutes(c) {
  const fams = [...new Set(c.fonts.map((f) => f.look).filter(Boolean))].sort();
  if (!fams.length) return;
  const href = `https://fonts.googleapis.com/css2?${fams.map((f) => 'family=' + f.replace(/ /g, '+')).join('&')}&display=swap`;
  if (lookLoaded === href) return;
  lookLoaded = href;
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${href}">`);
  // The weight and style each comparison sets the lookalike in, one family per request: Google refuses a whole request
  // that names a weight one family lacks, and the plain request above stays as the fallback.
  for (const fm of fams) {
    const faces = [...new Set(c.fonts.filter((f) => f.look === fm && f.fox).map((f) => `${f.fox.style === 'normal' ? 0 : 1},${parseInt(lookOf(f).weight, 10) || 400}`))].sort();
    if (!faces.length || faces.join() === '0,400') continue;
    document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${fm.replace(/ /g, '+')}:ital,wght@${faces.join(';')}&display=swap">`);
  }
}

// Accept, Refine Preserve and Request Manual Review run one at a time: a second click while the first is still being
// saved used to send it twice, and the database's "no" to the second showed as a confusing message (product QA,
// 2026-12-09: a second Accept said the Preserve "isn't ready", a second Refine that its fonts can't change).
let acting = false;
async function oneAtATime(f) {
  if (acting) return;
  acting = true;
  try { await f(); } finally { acting = false; }
}
// Accept: the last step of review. Accepted Preserves can't be refined. It goes live if the plan has room for another
// live Preserve, and otherwise starts in Archived (the database decides, so two tabs can't both take the last spot).
async function accept(id) {
  // One more word about Adobe before accepting (Jeremy, 2026-12-01): the review shows the real Adobe fonts, but without
  // a connection visitors will see substitutes. Not while a key just pasted is still being checked: that is a
  // connection, and asking for it again was the third prompt Dave saw (2026-12-21).
  const c0 = store.copy(id);
  if (c0 && adobeReal(c0) && usesAdobe(c0) && store.adobe?.()?.state !== 'checking') {
    const connect = await confirmCard({ title: 'Connect Adobe Fonts?', body: 'Your Preserve shows your Adobe fonts while you review. Unless you connect your Adobe Creative Cloud account, visitors will see a substitute for them.', ok: 'Connect Adobe Fonts', cancel: 'Accept with substitutes' });
    if (connect) { view.tab = 'fonts'; copyPage(id); adobeCard(c0); return; }
  }
  const fix = toFix(store.copy(id));
  // Paid for at Accept (platform/schema-payments.sql): the same card lists the price, and its button goes to Stripe's
  // page. With a Preserve left from a pack and no pages to pay for, Accept takes one off the balance, no payment.
  const q = pay().on ? store.acceptPrice(store.copy(id)) : null;
  const lines = q && q.total ? [
    q.fromBalance ? `Home page: one of your ${num(pay().left)} Preserves` : `Home page: ${usd(q.home)}`,
    ...(q.pages ? [`${cap(count(q.pages, 'extra page'))}: ${q.free ? 'free with the launch special' : usd(q.pagesCents)}`] : []),
    `Total: ${usd(q.total)}. Sales tax, if any, is added on the next step.`] : q?.fromGift ? [`This uses one of your ${num(pay().gifts)} free Preserves, extra pages included.`] : q?.fromBalance ? [`This uses one of your ${num(pay().left)} Preserves.`] : null;
  // Paying by card: just this one, or a pack with this one in it (the rest go on the balance). Pages cost the same either way.
  const packs = q?.total && !q.fromBalance ? pay().packs : [];
  const choices = packs.length ? [{ value: 0, label: `Just this one: ${usd(q.total)}`, ok: `Pay ${usd(q.total)} and accept` },
    ...packs.map((k) => { const t = k.cents + q.pagesCents; return { value: k.preserves,
      label: `${cap(num(k.preserves))} Preserves for ${usd(k.cents)}${q.pagesCents ? `, plus ${usd(q.pagesCents)} for extra pages` : ''}: this one now, ${num(k.preserves - 1)} for later`,
      ok: `Pay ${usd(t)} and accept` }; })] : undefined;
  // Issues marked to fix but never refined get a clear warning of their own (user test, Jeremy 2026-12-07).
  const yes = await confirmCard({ choices, title: fix ? 'Accept without refining?' : 'Accept this Preserve?',
    warn: fix ? `You marked ${count(fix, 'issue')} to fix, but you haven’t refined this Preserve yet. Once you accept, it can’t be refined, so ${fix === 1 ? 'that issue stays' : 'those issues stay'} as ${fix === 1 ? 'it is' : 'they are'}.` : '',
    body: 'After you accept, you won’t be able to change the content or structure of this Preserve, but you will still be able to edit its Tour, Team, and custom link.',
    points: lines || undefined,
    ok: q?.total ? `Pay ${usd(q.total)} and accept` : fix ? 'Accept without refining' : 'Accept Preserve', cancel: fix ? 'Go back' : 'Review Preserve' });
  if (yes === false) { view.tab = 'check'; copyPage(id); return; }
  if (q?.total) {
    const err = await store.checkout(id, typeof yes === 'number' ? yes : 0);   // on to Stripe's page; back at ?paid= or ?unpaid= (paidArrival)
    if (err) alert(err);
    return;
  }
  await store.approve(id, null);
  const c = store.copy(id);
  if (!c || c.status === 'review') return;   // the database said no (the reason was shown)
  view.tab = 'share';
  view.flash = c.status === 'archived'
    ? `Accepted. ${planFull()} This Preserve is currently Archived but can be made Live by Archiving a Live Preserve or by upgrading your plan.`
    : 'Accepted and Live. Your link and embed code are below. You can change the Tour and Team any time.';
  copyPage(id);
}

// Unaccept (checkout sketches 4b and 4c): offline and off the Dashboard for good, money or the Preserve back.
async function unacceptCopy(id) {
  const c = store.copy(id);
  if (!c || !unacceptUntil(c)) return;
  const fromPack = c.paidWith === 'balance';
  const yes = await confirmCard({ title: 'Unaccept this Preserve?', danger: true,
    body: `It goes offline and leaves your Dashboard for good. ${fromPack ? 'You’ll get the Preserve back to use on another site, and anything you paid for its extra pages back on your card.' : 'We’ll refund what you paid to your card. It can take five to ten days to show.'}`,
    ok: fromPack ? 'Unaccept' : 'Unaccept and refund', cancel: 'Keep it' });
  if (!yes) return;
  const r = await store.unaccept(id);
  if (r.error) { alert(r.error); return; }
  location.hash = '#/';
  toast(r.refund ? `Unaccepted. ${usd(r.refund)} is on its way back to your card.` : r.back ? `Unaccepted. You have ${count(pay().left, 'Preserve')} remaining.` : 'Unaccepted.');
}

// Back from Stripe's page: ?paid=<purchase> (Stripe's notice may take a second or two) or ?unpaid=<purchase>.
let paidReturn = null;
(() => {
  const q = new URLSearchParams(location.search), p = q.get('paid'), u = q.get('unpaid');
  if (!p && !u) return;
  paidReturn = p ? 'paid' : 'unpaid';
  q.delete('paid'); q.delete('unpaid');
  history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
})();
async function paidArrival(kind) {
  const id = location.hash.startsWith('#/copy/') ? location.hash.split('/')[2] : null;
  if (kind === 'unpaid') {
    if (id) { view.flash = 'No payment was taken. Your Preserve is still ready to accept.'; copyPage(id); }
    else { toast('No payment was taken.'); dashboard(); }
    return;
  }
  if (!id) { toast('Payment received. Thank you!'); dashboard(); return; }
  view.flash = 'Finishing up your payment...'; copyPage(id);
  const done = await store.waitPaid(id);
  view.tab = 'share';
  view.flash = done ? 'Your Preserve is Live. Share it with a link or put it on your site. Within 24 hours you can still unaccept it.'
    : 'Your payment went through, and we’re still finishing up. This page updates by itself in a minute.';
  copyPage(id);
}

// Where the visitors' Tour & Talent panel starts open (Jeremy, 2026-12-05; platform/schema-tour-start.sql). Off by default
// (Jeremy, 2026-12-05: open felt too prominent); changes reach links and embeds already shared, since the panel is added when the Preserve is viewed. Always closed
// on phones (Jeremy, 2026-12-05), so the switches are for visitors on computers.
const START_VIEWS = [['link', 'Link'], ['desktop', 'Desktop embed'], ['phone', 'Phone embed']];
const TALENT_KINDS = [['person', 'Team'], ['tool', 'Tools']];  // toggle labels (Jeremy, 2026-12-14: "Team" replaces "Talent" everywhere people read it)
const talentKind = (p) => (p.meta?.type === 'tool' ? 'tool' : 'person');
const credRow = (p, kind) => `<div class="cred" data-cid="${p?.id ?? ''}" data-kind="${kind}"><input placeholder="${kind === 'tool' ? 'Purpose' : 'Role'}" value="${esc(p?.meta?.role || '')}" data-f="role"><input placeholder="${kind === 'tool' ? 'Tool' : 'Name'}" value="${esc(p?.body || '')}" data-f="name"><input placeholder="Website" value="${esc(p?.meta?.url || '')}" data-f="url"><button class="link" data-crm>Remove</button></div>`;
// Two ways into a Tour (Jeremy, 2026-12-17, Version B of https://claude.ai/artifact/GjxM2wR1VSRea6Qkq4qjCE): Generate
// with AI or Draft manually, each folded away until picked. The AI path is offered until its one draft is asked for;
// after that the tab is the draft's progress, your stops (above the suggestions) and "+ Tour Stop Manually".
const SPARK = '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.5l1.6 4.4 4.4 1.6-4.4 1.6L8 13.5 6.4 9.1 2 7.5l4.4-1.6z"/></svg>';
const PEN = '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2.5l2.5 2.5L6 12.5H3.5V10z"/></svg>';
const aiOffered = (c) => !!store.draftsOn?.() && !c.tourDraft;
function tourPath(c) {
  if (!aiOffered(c)) return 'manual';
  if (view.tourPath) return view.tourPath;
  return pinsFor(c, 'tour').length || introOf(c) || view.pinFor === 'tour' ? 'manual' : 'start';
}
function tourBody(c) {
  const path = tourPath(c);
  if (path === 'start') return `<div class="tpaths">
    <button class="tpath" data-tpath="ai"><span class="tpic">${SPARK}</span><span><b>Generate with AI</b><small>Share a case study, brief or notes. We suggest an intro and stops; you keep the ones you like.</small></span></button>
    <button class="tpath" data-tpath="manual"><span class="tpic">${PEN}</span><span><b>Draft manually</b><small>Pick parts of your Preserve and write each stop yourself.</small></span></button></div>`;
  // Saved stops stay in view on either path (Jeremy, 2026-12-17: hidden stops looked unsaved), and each path offers
  // the other in the same slim row.
  const any = pinsFor(c, 'tour').length || introOf(c);
  if (path === 'ai') return `${draftBox(c)}
    <button class="tpath slim" data-tpath="manual"><span class="tpic">${PEN}</span><span>Rather write it yourself? <u>Draft manually</u></span></button>
    ${any ? `<p class="fgroup"><b>Your stops</b></p>${introBox(c)}${pinList(c, 'tour', { edit: true })}` : ''}`;
  const used = !!c.tourDraft;
  return `${used ? draftBox(c, 'status') : ''}${introBox(c)}
    ${introOf(c) ? '' : `<p><button class="btn small secondary" id="addintro">${ic('plus')} Intro Card</button></p>`}
    <p>${pinButton('tour', `${ic('plus')} ${used ? 'Tour Stop Manually' : 'Tour Stop'}`)}</p>
    ${pinList(c, 'tour', { edit: true })}
    ${aiOffered(c) ? `<button class="tpath slim" data-tpath="ai"><span class="tpic">${SPARK}</span><span>Want a head start? <u>Generate with AI</u></span></button>` : ''}
    ${used ? draftBox(c, 'suggestions') : ''}`;
}
function wireTourPath(c) {
  $('#panel').querySelectorAll('[data-tpath]').forEach((b) => (b.onclick = () => { view.tourPath = b.dataset.tpath; copyPage(c.id); }));
  const files = $('#tdfiles'); if (files) files.onclick = () => { view.draftFiles = true; copyPage(c.id); };
  const ce = $('#ctaedit'); if (ce) ce.onclick = () => { view.ctaOpen = true; copyPage(c.id); };
  // "+ Intro Card" (Jeremy, 2026-12-23): a Tour drafted by hand gets the same intro card an AI draft offers, the first
  // card visitors read. It has no spot on the page; the runner serves it with the stops (platform/runner.mjs syncServing).
  const ai = $('#addintro');
  if (ai) ai.onclick = () => noteDialog('intro', null, async (v) => {
    if (introOf(c)) return toast('This Tour already has an intro card.');
    const pid = await store.addPin(c.id, { kind: 'tour', body: v.body, meta: { intro: true, basis: 'designer', ...(v.title ? { title: v.title } : {}) } });
    if (pid) { markSaved({ id: pid }); toast('Intro card saved'); }
  });
}
// The AI draft, once per Preserve, ever (Jeremy, 2026-12-07: no rewrites). Offered until it has been asked for; then
// the box gives way to how the draft is going, and to the suggestions once they arrive.
// A link is opened only when it is all the box holds (harness/tour-draft.mjs readSource); with other words around it,
// the whole box is read as notes. Say so while typing (Jeremy, 2026-12-18).
const linkPlusText = (v) => { const t = String(v || '').trim(); return /https?:\/\/\S+/i.test(t) && !/^https?:\/\/\S+$/i.test(t); };
const LINK_NOTE = 'We’ll read this as notes and won’t open the link. To use a case study page, paste only its link.';
// part: 'status' (how the draft is going) or 'suggestions' (what came back); left out, the box for asking.
function draftBox(c, part) {
  if (!store.draftsOn?.()) return '';
  const d = c.tourDraft, sug = suggestedOf(c);
  if (!d) return `<div class="draftbox on"><h3>${SPARK} Generate with AI</h3>
    <textarea id="tdsrc" rows="4" maxlength="20000" placeholder="Paste a link to a case study or project brief, or type what you’d want a viewer of this Preserve to know." aria-label="Project context">${esc(view.draftSrc || '')}</textarea>
    <p class="fine warn" id="tdlink" aria-live="polite"${linkPlusText(view.draftSrc) ? '' : ' hidden'}>${LINK_NOTE}</p>
    ${view.draftFiles || view.draftBrief ? uploadSlots() : '<p><button class="link" id="tdfiles">+ Add your writing voice or a project brief</button></p>'}
    <button class="btn small" id="tdgo">Generate Tour</button>
    <p class="fine">Takes about two minutes. AI can draft this Tour once.</p></div>`;
  if (part === 'status') {
    if (d.state === 'queued' || d.state === 'working') return '<p class="note">Generating your Tour. This takes about two minutes, and the suggestions will show up below. You can keep adding your own stops meanwhile.</p>';
    if (d.state === 'failed') return `<p class="note">We couldn’t generate this Tour. We’ve logged it and will look into it.</p>`;
    return '';
  }
  if (!sug.length) return '';
  const intro = sug.find((p) => p.meta?.intro), stops = sug.filter((p) => !p.meta?.intro);
  return `<div class="draftbox"><h3>Suggested for your Tour</h3>
    <p class="fine">Keep the ones you like. Visitors only see what you keep.</p>
    <ol class="pins tour suggested">${intro ? sugItem(intro, 'Intro card', true, introOf(c)) : ''}${stops.map((p) => sugItem(p, sLabel(c, p))).join('')}</ol>
    ${sug.length > 1 ? '<p><button class="btn small secondary" id="tdall">Keep all</button></p>' : ''}</div>`;
}
// A Tour has one intro card: with one written by hand, the suggested intro replaces it instead of being kept beside it.
const sugItem = (p, mark, intro, mine) => `<li class="nopin${intro ? ' intro' : ''}">${intro ? '<small class="kicker">Intro card</small>' : `<b class="ltr sug">${esc(mark)}</b>`}${p.meta?.title ? `<b>${esc(p.meta.title)}</b>` : ''}<span class="pbody">${esc(p.body)}</span>
  <span class="row">${intro ? '' : `<button class="link" data-goto="${esc(stopAt(p).blockId || '')}" data-n="${esc(mark)}">Show</button>`}${intro && mine ? `<button class="link" data-keep="${p.id}" data-swap="${mine.id}">Use instead of mine</button>` : `<button class="link" data-keep="${p.id}">Keep</button><button class="link" data-skeep="${p.id}">Edit and keep</button>`}<button class="link" data-rm="${p.id}">Discard</button></span></li>`;
// The kept intro card: first card of the Tour for visitors.
function introBox(c) {
  const p = introOf(c);
  if (!p) return '';
  return `<div class="introbox"><h3>Intro card</h3><p class="fine">Visitors see this first.</p>
    <ol class="pins tour"><li class="nopin">${p.meta?.title ? `<b>${esc(p.meta.title)}</b>` : ''}<span class="pbody">${esc(p.body)}</span>
    <span class="row">${isSaved(p) ? SAVED_TICK : ''}<button class="link" data-edit="${p.id}">Edit</button><button class="link" data-rm="${p.id}">Remove</button></span></li></ol></div>`;
}
// Two upload slots under the box (Jeremy, 2026-12-08). The writing voice is saved for the studio and used on later
// Preserves too; on this Preserve it can be left out, or replaced (which also applies from then on). The project brief
// is for this Preserve only: text, Markdown or PDF.
function uploadSlots() {
  const v = store.voice?.(), b = view.draftBrief;
  return `<div class="slots">
    <div class="slot"><b>Writing voice</b>${v ? `<label class="check"><input type="checkbox" id="tdvoice" ${view.draftVoiceOff ? '' : 'checked'}><span>Write in my voice from ${esc(v.name || 'my file')}, saved ${day(v.at)}</span></label>
      <button class="link" data-up="voice">Upload a new one</button><p class="fine">A new one is used here and on your later Preserves.</p>`
      : `<p class="fine">Upload a file that describes or shows how you write, such as voice.md. We’ll keep it for your later Preserves too.</p><button class="btn small secondary" data-up="voice">Upload writing voice</button>`}</div>
    <div class="slot"><b>Project brief</b>${b ? `<p class="fine">${esc(b.name)} <button class="link" id="tdbriefrm">Remove</button></p>`
      : `<p class="fine">A brief for this project, as a text, Markdown or PDF file.</p><button class="btn small secondary" data-up="brief">Upload project brief</button>`}</div>
    <input type="file" id="tdfile" style="display:none"></div>`;
}
const readAs = (f, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); how === 'text' ? r.readAsText(f) : r.readAsDataURL(f); });
async function pickFile(kind, c) {
  const inp = $('#tdfile'); if (!inp) return;
  inp.accept = kind === 'voice' ? '.md,.txt,.markdown,text/plain,text/markdown' : '.md,.txt,.markdown,.pdf,text/plain,text/markdown,application/pdf';
  inp.value = '';
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    const pdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    if (kind === 'voice' && pdf) return toast('Upload your writing voice as a text or Markdown file.');
    if (pdf && f.size > 5 * 1024 * 1024) return toast('That file is too big. Upload one under 5 MB.');
    if (!pdf && f.size > 200 * 1024) return toast('That file is too long. Keep it under 30,000 characters.');
    const data = await readAs(f, pdf ? 'url' : 'text').catch(() => null);
    if (data == null) return toast('We couldn’t read that file.');
    if (kind === 'voice') {
      const err = await store.setVoice(f.name, data);
      if (err) return toast(err);
      view.draftVoiceOff = false; toast('Writing voice saved'); c ? copyPage(c.id) : settingsPage();
    } else {
      view.draftBrief = pdf ? { name: f.name, pdf: String(data).split(',')[1] || '' } : { name: f.name, text: data };
      copyPage(c.id);
    }
  };
  inp.click();
}

function wireDraft(c) {
  const P = $('#panel'), src = $('#tdsrc');
  if (src) src.oninput = () => { view.draftSrc = src.value; const n = $('#tdlink'); if (n) n.hidden = !linkPlusText(src.value); };
  const go = $('#tdgo');
  if (go) go.onclick = async () => {
    go.disabled = true;
    const b = view.draftBrief;
    const err = await store.requestTourDraft(c.id, ($('#tdsrc')?.value || '').trim(), { useVoice: !view.draftVoiceOff, brief: b?.text || '', briefPdf: b?.pdf || '', briefName: b?.name || '' });
    if (err) { go.disabled = false; toast(err); } else { view.draftSrc = ''; view.draftBrief = null; view.draftVoiceOff = false; view.tourPath = null; view.draftFiles = false; }
  };
  P.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => pickFile(b.dataset.up, c)));
  const vc = $('#tdvoice'); if (vc) vc.onchange = () => { view.draftVoiceOff = !vc.checked; };
  const brm = $('#tdbriefrm'); if (brm) brm.onclick = () => { view.draftBrief = null; copyPage(c.id); };
  const all = $('#tdall');
  if (all) all.onclick = () => store.keepAllPins(c.id, { stopsOnly: !!introOf(c) }).then(() => toast('Suggestions kept'));
  P.querySelectorAll('[data-keep]').forEach((b) => (b.onclick = async () => { if (b.dataset.swap) await store.removePin(c.id, b.dataset.swap); markSaved({ id: b.dataset.keep }); store.keepPin(c.id, b.dataset.keep).then(() => toast('Kept')); }));
  P.querySelectorAll('[data-skeep]').forEach((b) => (b.onclick = () => {
    const p = c.pins.find((x) => String(x.id) === b.dataset.skeep);
    noteDialog('tour', p, async (v) => { markSaved({ id: p.id }); await store.keepPin(c.id, p.id, { body: v.body, meta: { ...p.meta, title: v.title } }); toast('Kept'); });
  }));
}

function wireCred(id) {
  app.querySelectorAll('.cred').forEach((row) => {
    const get = (f) => row.querySelector(`[data-f="${f}"]`).value.trim();
    // Saves for one row go one at a time, each reading the fields as they are when its turn comes. Tabbing on to the next
    // box while the first save is still going used to send an update for an id that didn't exist yet, so Link and Role
    // edits were lost or an error showed (Jeremy, Talent and Tools saving, 2026-12-02).
    row._q ||= Promise.resolve();
    const save = () => (row._q = row._q.then(async () => {
      if (row._gone) return;
      const name = get('name'), role = get('role'), url = get('url').replace(/^(?!https?:\/\/)(?=\S)/, 'https://');
      // No name, nothing saved (a Talent entry is a name). It used to leave silently: a cleared name came back on the
      // next visit, and a role or website typed with no name was lost (product QA, 2026-12-09). A saved row emptied of
      // everything is removed; otherwise the row says what it needs.
      row.querySelector('.crneed')?.remove();
      if (!name) {
        if (row.dataset.cid && !role && !url) { const pid = row.dataset.cid; delete row.dataset.cid; await store.removePin(id, pid); toast(row.dataset.kind === 'tool' ? 'Tool removed' : 'Team member removed'); return; }
        if (role || url || row.dataset.cid) row.insertAdjacentHTML('beforeend', `<small class="fine bad crneed">Add a ${row.dataset.kind === 'tool' ? 'tool' : 'name'} to save this.</small>`);
        return;
      }
      const meta = { role, url: url || null, type: row.dataset.kind === 'tool' ? 'tool' : 'person' };
      let ok;
      if (row.dataset.cid) ok = await store.updatePin(id, row.dataset.cid, { body: name, meta });
      else { const pid = await store.addPin(id, { kind: 'credit', body: name, meta }); if (pid) row.dataset.cid = pid; ok = !!pid; }
      row.querySelector('.saved')?.remove();
      if (!ok) return;
      toast(row.dataset.kind === 'tool' ? 'Tool saved' : 'Team member saved'); row.insertAdjacentHTML('beforeend', SAVED_TICK);
    }).catch(() => {}));
    row.querySelectorAll('input').forEach((i) => { i.onchange = save; });
    row.querySelector('[data-crm]').onclick = () => { row.remove(); row._gone = true; row._q = row._q.then(() => { if (row.dataset.cid) return store.removePin(id, row.dataset.cid); }).catch(() => {}); };
  });
}

// Adobe Fonts in Account settings: connected or not, and the way to disconnect (it applies to every Preserve).
function adobeSection() {
  if (!store.adobe) return '';
  const a = store.adobe();
  const state = !a ? 'Connect to use Adobe fonts on your Preserves.'
    : a.state === 'checking' ? 'Connecting…'
    : a.state === 'ok' ? 'Connected. Your Preserves can use Adobe fonts.'
    : 'We can’t reach your Adobe Fonts account. Check your Adobe subscription, or connect again with a new token.';
  return `<section class="card adobebox" id="adobe"><h2>Adobe Fonts</h2><p class="sub">${state}</p>
    <div class="row">${!a || a.state !== 'ok' ? `<button class="btn small" id="adconnect">${a ? 'Connect again' : 'Connect Adobe Fonts'}</button>` : ''}${a ? '<button class="btn small secondary" id="addisc">Disconnect</button>' : ''}</div></section>`;
}

// 5. Account settings ------------------------------------------------------------------------------------------
// One page for what belongs to the studio rather than to one Preserve (Jeremy, 2026-12-14; plan
// https://claude.ai/artifact/Na7LWmrXoNZk12PNcMd5e7). It replaces the old plan page (#/plan now opens it). The writing
// voice here is the same record as the slot on a Preserve's Tour tab, so a change in either place shows in both. Brand,
// the Tour's end button, the Preserve balance and the payment card join it in later steps.
// The studio's brand (schema-brand.sql; plan https://claude.ai/artifact/Na7LWmrXoNZk12PNcMd5e7): colors and button shape
// for the Tour and the "snapshot" note on all the studio's Preserves, accepted ones included. Off until turned on. This
// step takes colors typed in or picked by hand; reading them from the studio's own site, fonts and the favicon come later.
const BRAND_DEFAULT = { panel: '#ffffff', ink: '#1d1a24', accent: '#1d1a24', onAccent: '#ffffff', shape: 'pill' };
const BRAND_SLOTS = [['panel', 'Tour card background', 'Behind the Tour’s words'], ['ink', 'Tour card text', 'The Tour’s words'],
  ['accent', 'Tour navigation', 'Tour button, stop markers, Back and Next'], ['onAccent', 'Tour navigation text', 'Words on the Tour navigation color']];
const BRAND_SHAPES = [['square', 'Square'], ['rounded', 'Rounded corners'], ['pill', 'Pill']];
const HEX6 = /^#[0-9a-f]{6}$/i;
let brandDraft = null;  // the form's values while picks are being saved
// Picks save as they are made (schema-brand-apply.sql); visitors see them only after "Apply brand to all Preserves".
let brandTimer = null, brandSaving = Promise.resolve(null);
function brandPreview(b) {
  const r = { square: ['0', '0'], rounded: ['8px', '12px'], pill: ['999px', '12px'] }[b.shape] || ['999px', '12px'];
  const ok = [b.panel, b.ink, b.accent, b.onAccent].every((c) => HEX6.test(c));
  if (!ok) return '<p class="fine">Pick all four colors to see a preview.</p>';
  previewFonts(b.fonts);
  const hf = previewFamily(b.fonts?.heading, '"Preserve Newsreader", Georgia, serif'), bf = previewFamily(b.fonts?.body, '"Preserve Inter", system-ui, sans-serif');
  return `<div class="bpv-card" style="background:${b.panel};color:${b.ink};border-radius:${r[1]};font-family:${esc(bf)}"><div class="bpv-step" style="color:${b.ink}">Stop 1 of 4</div>
      <div class="bpv-title" style="font-family:${esc(hf)}">A warm welcome</div><p>One line and one picture tell visitors what the practice does.</p>
      <div class="bpv-row"><span class="bpv-btn" style="border-color:color-mix(in srgb,${b.ink} 14%,${b.panel});border-radius:${r[0]}">Back</span><span class="bpv-btn" style="background:${b.accent};border-color:${b.accent};color:${b.onAccent};border-radius:${r[0]}">Next</span></div></div>
    <div class="bpv-pill" style="background:${b.accent};color:${b.onAccent};border-radius:${r[0]};font-family:${esc(bf)}"><i style="${b.icon ? `width:22px;height:22px;background:#fff url(&quot;${esc(b.icon)}&quot;) center/16px 16px no-repeat` : `background:${b.onAccent}`}"></i><b>Take the design tour</b><span> · 4 stops</span></div>
    <div class="bpv-note" style="background:${b.accent};color:${b.onAccent};border-radius:${r[0] === '999px' ? '14px' : r[0]};font-family:${esc(bf)}">You’re viewing an interactive replica of a real website: The original website’s look and feel has been preserved, but some links and functionality have been disabled.</div>`;
}
// The brand reader (schema-brand-audit.sql, harness/brand-audit.mjs): the owner gives their own site's address, our
// browser reads its colors, fonts and button shape, and our best guess fills the slots (unsaved, so nothing changes
// until they press Save). Each slot also offers what was found.
let auditPoll = null, auditApplied = null;
const siteHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u || ''; } };
function auditFound(r, k) {
  if (!r?.colors) return [];
  const c = r.colors, btn = (c.buttons || []).map((x) => ({ bg: x.bg, ink: x.ink }));
  const pool = { panel: c.backgrounds, ink: c.texts, accent: [...btn.map((x) => ({ color: x.bg })), ...(c.accents || [])], onAccent: [...btn.map((x) => ({ color: x.ink })), ...(c.texts || [])] }[k] || [];
  return [...new Set(pool.map((x) => x?.color).filter((x) => HEX6.test(x || '')))].slice(0, 5);
}
function readerBox() {
  if (!store.brandAuditReady?.()) return '';
  const a = store.brandAudit?.();
  if (a && (a.state === 'queued' || a.state === 'working')) return `<div class="breader"><p class="fine"><span class="spin"></span> Studying <b>${esc(siteHost(a.url))}</b>. This usually takes under a minute.</p></div>`;
  const r = a?.state === 'done' ? a.result : null;
  return `<div class="breader"><label for="burl"><b>Import my brand</b><small>Paste your own site’s address and we’ll import its colors, fonts, button shape and icon.</small></label>
    <div class="row"><input type="url" id="burl" placeholder="yourstudio.com" value="${esc(a?.url || '')}" spellcheck="false"><button class="btn small secondary" id="bread">${r ? 'Import again' : 'Import brand elements'}</button></div>
    ${a?.state === 'failed' ? `<p class="fine bad">${esc(a.error || 'We couldn’t read that site.')} You can also pick your colors by hand below.</p>` : ''}</div>`;
}
// Brand fonts (schema-brand-fonts.sql; Jeremy, 2026-12-15: free, Adobe and the studio's own font files, all in the
// first version). Each role offers our standard font, what the reader found on the studio's site (with the closest free
// font when theirs can't be used as it is), or any free font by name. A font from their own site's files needs their
// word that they may use it on the web, the same choice as on the Fonts step.
const FONT_ROLES = [['heading', 'Headline font', 'Tour stop titles and names in Team', 'Newsreader'], ['body', 'Text font', 'Everything else: stops, buttons and the visitor note', 'Inter']];
const FACE_W = /^([1-9]00( [1-9]00)?|normal|bold)$/;
const sameFont = (a, b) => (!a && !b) || (!!a && !!b && a.use === b.use && a.family === b.family);
// A font that comes with the computer (Helvetica Neue, Georgia) can't be served to visitors whose computer lacks it, and
// the reader looks for no substitute for it, so the menus used to offer only our standard fonts: Armin's site, set in
// Helvetica Neue, imported no fonts (2026-12-21). These free fonts are drawn to the same widths.
const SYSTEM_SUBS = { helvetica: 'Arimo', 'helvetica neue': 'Arimo', arial: 'Arimo', times: 'Tinos', 'times new roman': 'Tinos', georgia: 'Gelasio', courier: 'Cousine', 'courier new': 'Cousine', 'segoe ui': 'Inter', 'system-ui': 'Inter', '-apple-system': 'Inter', blinkmacsystemfont: 'Inter' };
function fontChoices(role, ar) {
  const f = ar?.fonts?.brand?.[role], out = [];
  if (f?.family) {
    if (f.google) out.push({ k: 'site', label: `${f.family}, from your site`, spec: { use: 'free', family: f.family } });
    else if (f.kind === 'adobe') out.push({ k: 'site', label: `${f.family}, from Adobe Fonts`, spec: { use: 'adobe', family: f.family }, adobe: true });
    else if (f.kind === 'upload') {
      const files = (f.faces || []).map((x) => ({ url: (x.urls || []).find((u) => /\.(woff2?|ttf|otf)(\?|#|$)/i.test(u)) || (x.urls || [])[0], weight: String(x.weight || '400'), style: x.style || 'normal' }))
        .filter((x) => /^https?:\/\//.test(x.url || '') && FACE_W.test(x.weight) && ['normal', 'italic', 'oblique'].includes(x.style)).slice(0, 12);
      if (files.length) out.push({ k: 'site', label: `${f.family}, your site’s own font files`, spec: { use: 'upload', family: f.family, files }, upload: true });
    }
    const sub = f.substitute || (f.kind === 'system' ? SYSTEM_SUBS[f.family.toLowerCase()] : null);
    if (sub && sub !== f.family) out.push({ k: 'sub', label: `${sub}, the closest free font to ${f.family}`, spec: { use: 'substitute', family: sub, of: f.family } });
  }
  return out;
}
// The preview loads the chosen fonts where it can: free ones from Google Fonts, the studio's own files from its site
// (its site may not allow that; the Tour itself serves our copy). Adobe fonts show in the Tour, not here.
const previewFontsLoaded = new Set();
function previewFonts(fonts) {
  for (const role of ['heading', 'body']) {
    const f = fonts?.[role];
    if (!f) continue;
    const key = JSON.stringify(f);
    if (previewFontsLoaded.has(key)) continue;
    previewFontsLoaded.add(key);
    if (f.use === 'free' || f.use === 'substitute') {
      const l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family).replace(/%20/g, '+')}:wght@400;700&display=swap`;
      l.onerror = () => {}; document.head.append(l);
    } else if (f.use === 'upload') {
      const st = document.createElement('style');
      st.textContent = (f.files || []).map((x) => `@font-face{font-family:"${f.family.replace(/"/g, '')}";src:url("${x.url.replace(/"/g, '%22')}");font-weight:${x.weight};font-style:${x.style};font-display:swap}`).join('');
      document.head.append(st);
    }
  }
}
const previewFamily = (f, std) => (f ? `"${f.family.replace(/"/g, '')}", ${std}` : std);
function fontSection(b, ar) {
  if (!store.brandFontsReady?.()) return '';
  const fonts = b.fonts || {}, adobe = store.adobe?.();
  return `<div class="bfonts">${FONT_ROLES.map(([role, label, hint, std]) => {
    const cur = fonts[role] || null, list = fontChoices(role, ar);
    const sel = !cur ? 'std' : list.find((c) => sameFont(c.spec, cur))?.k || 'other';
    const pick = list.find((c) => c.k === sel);
    const found = ar?.fonts?.brand?.[role];
    return `<div class="bslot bfont" data-role="${role}"><span><b>${label}</b><small>${hint}</small></span>
      <select data-bf="${role}" aria-label="${label}"><option value="std"${sel === 'std' ? ' selected' : ''}>Standard (${std})</option>
        ${list.map((c) => `<option value="${c.k}"${sel === c.k ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}
        <option value="other"${sel === 'other' ? ' selected' : ''}>Another free font</option></select>
      ${sel === 'other' ? `<div class="row"><input type="text" data-bfname="${role}" value="${esc(cur?.family || '')}" placeholder="A Google Fonts name, like Fraunces" maxlength="80" spellcheck="false" aria-label="${label}: a free font’s name"></div>` : ''}
      ${pick?.adobe && !(adobe && adobe.state !== 'disconnected') ? `<p class="fine bad">${esc(found.family)} comes from Adobe Fonts. <a href="#/settings" data-jump="adobe">Connect Adobe Fonts</a> to use it${found.substitute ? `, or use ${esc(found.substitute)} instead` : ''}.</p>` : ''}
      ${pick?.upload && store.terms?.() ? (found.substitute ? `<p class="fine">Rather not use it? <button class="link" data-bfsub="${role}">Use ${esc(found.substitute)} instead</button></p>` : '')
        : pick?.upload ? `<label class="check"><input type="checkbox" data-bfrights="${role}" ${cur?.rights ? 'checked' : ''}> I have the rights to use ${esc(found.family)} on the web</label>${found.substitute ? `<p class="fine">Not sure? <button class="link" data-bfsub="${role}">Use ${esc(found.substitute)} instead</button></p>` : ''}` : ''}
      ${!list.length && found?.family ? `<p class="fine">Your site uses ${esc(found.family)}, which we can’t serve. Pick a free font instead.</p>` : ''}
    </div>`;
  }).join('')}</div>`;
}
// The picks match what was last applied (colors, shape and fonts).
function brandMatches(b, ap) {
  if (!ap) return false;
  if (['panel', 'ink', 'accent', 'onAccent', 'shape'].some((k) => (b[k] || '').toLowerCase() !== (ap[k] || '').toLowerCase())) return false;
  if ((b.icon || null) !== (ap.icon || null)) return false;
  return ['heading', 'body'].every((r) => sameFont(b.fonts?.[r], ap.fonts?.[r]) && !!b.fonts?.[r]?.rights === !!ap.fonts?.[r]?.rights);
}
// The site's icons the reader found that can stand in for the pill's dot: favicons, the phone home-screen icon and the
// Safari pinned-tab mark (not the share picture), largest first, at most four.
function iconChoices(ar) {
  const size = (i) => Math.max(0, ...String(i.sizes || '').split(/\s+/).map((x) => parseInt(x, 10) || 0)) || (/svg/.test(i.type || i.href) ? 999 : 16);
  const seen = new Set();
  return (ar?.icons || []).filter((i) => /(^|\s)(icon|apple-touch-icon|mask-icon)(\s|$)/.test(i.rel || '') && i.href && !seen.has(i.href) && seen.add(i.href))
    .sort((a, b) => size(b) - size(a)).slice(0, 4).map((i) => i.href);
}
function iconSlot(b, ar) {
  if (!store.brandIconReady?.()) return '';
  const ch = iconChoices(ar);
  if (b.icon && !ch.includes(b.icon)) ch.unshift(b.icon);
  const img = (u) => `<button type="button" class="bicn${b.icon === u ? ' on' : ''}" data-bicon="${esc(u)}" aria-label="Use this icon" aria-pressed="${b.icon === u}"><img src="${esc(u)}" alt="" width="20" height="20" referrerpolicy="no-referrer"></button>`;
  return `<div class="bslot bicon"><span><b>Tour button icon</b><small>On the “Take the design tour” button</small></span>
    ${ch.length ? `<div class="bicons"><button type="button" class="bicn bicn-none${b.icon ? '' : ' on'}" data-bicon="" aria-pressed="${!b.icon}">None</button>${ch.map(img).join('')}</div>` : '<small class="bicnhint">Import your brand to use your site’s icon here.</small>'}</div>`;
}
// The Brand step's picks, tried on the Tour in the review frame (the viewer's brand preview script takes them from
// this page only). The Tour opens the first time, so its panel and button are there to see.
function previewBrandInFrame(b, open) {
  const w = view.tab === 'brand' && $('#fr')?.contentWindow;
  if (w) w.postMessage({ type: 'preserve-brand-preview', css: brandColorCss(b || { ...BRAND_DEFAULT, ...(store.brand() || {}) }), open: !!open }, store.view);
}
function brandSection(inReview) {
  if (!store.brandReady?.()) return '';
  const b = brandDraft || { ...BRAND_DEFAULT, ...(store.brand() || {}) };
  const ar = store.brandAudit?.()?.state === 'done' ? store.brandAudit().result : null;
  const found = (k) => { const f = auditFound(ar, k); return f.length ? `<span class="bfound">${f.map((c) => `<button class="bchip${c === b[k] ? ' on' : ''}" data-bpick="${k}" data-v="${c}" style="background:${c}" title="${c}" aria-label="Use ${c}"></button>`).join('')}</span>` : ''; };
  // In review it is a step of its own (Jeremy, 2026-12-26), shown until a brand is applied, and plainly optional.
  const changed = !brandMatches(b, { ...BRAND_DEFAULT, fonts: {} });
  return `<section class="${inReview ? 'brandstep' : 'card setbox'}" id="brand"><h2>${inReview ? 'Tour Brand <span class="opt">optional</span>' : 'Branding'}</h2>
    <p class="${inReview ? 'fgroup' : 'sub'}">${inReview ? 'Match your Tour cards to your brand.' : 'Customize visitor Tours with your brand elements.'}</p>
    ${readerBox()}
    <div class="brandgrid"><div class="brandfields">
      ${BRAND_SLOTS.map(([k, label, hint]) => `<label class="bslot"><span><b>${label}</b><small>${hint}</small></span>
        <input type="color" data-bc="${k}" value="${HEX6.test(b[k]) ? b[k] : '#000000'}" aria-label="${label}"><input type="text" data-bh="${k}" value="${esc(b[k])}" maxlength="7" spellcheck="false" aria-label="${label}, as a code like #e8622c">${found(k)}</label>`).join('')}
      <div class="bslot bshape"><span><b>Button shape</b></span><div class="bshapes">${BRAND_SHAPES.map(([k, l]) => `<label><input type="radio" name="bshape" value="${k}" ${b.shape === k ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
      ${iconSlot(b, ar)}
      ${fontSection(b, ar)}
    </div><div class="brandpreview" id="bpv">${brandPreview(b)}</div></div>
    <div class="row"><button class="btn small" id="bapply">Apply brand to all Preserves</button>${inReview ? (changed ? '<button class="btn small secondary" id="breset">Reset defaults</button>' : '') : '<button class="btn small secondary" id="bdefault">Apply default styling</button>'}</div></section>`;
}
// A brand's fonts as they can be saved: a free font needs a name, the studio's own files its word on the rights.
function brandFontProblem(f) {
  for (const [role, label] of FONT_ROLES) {
    if (f?.[role]?.use === 'free' && !/^[A-Za-z0-9][A-Za-z0-9 ._'-]{0,79}$/.test(f[role].family || '')) return `Type the name of a free font for the ${label.toLowerCase()}, like Fraunces.`;
    if (f?.[role]?.use === 'adobe' && !(store.adobe?.() && store.adobe().state !== 'disconnected')) return 'Connect Adobe Fonts first to use a font from Adobe, or pick another font.';
    if (f?.[role]?.use === 'upload' && !f[role].rights) return `Confirm you have the rights to use ${f[role].family} on the web, or pick another ${label.toLowerCase()}.`;
  }
  return null;
}
// Saves what can be saved of the picks; a half-made choice (a font name not typed yet) waits. Returns an error or null.
async function saveBrandNow() {
  const b = brandDraft, st = store.brand() || {};
  if (!b) return null;
  if ([b.panel, b.ink, b.accent, b.onAccent].every((c) => HEX6.test(c)) && ['panel', 'ink', 'accent', 'onAccent', 'shape'].some((k) => (b[k] || '').toLowerCase() !== (st[k] || '').toLowerCase())) {
    const err = await store.setBrand(b);
    if (err) { toast(err); return err; }
  }
  if (store.brandIconReady?.() && (b.icon || null) !== (st.icon || null) && store.brand()) {
    const err = await store.setBrandIcon(b.icon || null);
    if (err) { toast(err); return err; }
  }
  // A role whose choice isn't finished keeps what was saved before.
  const fonts = b.fonts && Object.fromEntries(['heading', 'body'].map((r) => [r, brandFontProblem({ [r]: b.fonts[r] }) ? st.fonts?.[r] || null : b.fonts[r] || null]));
  if (store.brandFontsReady?.() && fonts && !['heading', 'body'].every((r) => sameFont(fonts[r], st.fonts?.[r]) && (fonts[r]?.rights ?? null) === (st.fonts?.[r]?.rights ?? null))) {
    const err = await store.setBrandFonts(fonts);
    if (err) { toast(err); return err; }
  }
  if (brandDraft === b && brandMatches(b, { ...store.brand(), fonts: store.brand()?.fonts || {} })) brandDraft = null;
  return null;
}
const saveBrandSoon = () => { clearTimeout(brandTimer); brandTimer = setTimeout(() => { brandSaving = brandSaving.then(saveBrandNow, saveBrandNow); }, 500); };
const saveBrandAll = () => { clearTimeout(brandTimer); return (brandSaving = brandSaving.then(saveBrandNow, saveBrandNow)); };
function wireBrand(again = settingsPage) {
  const box = $('#brand'); if (!box) return;
  const cur = () => brandDraft || { ...BRAND_DEFAULT, ...(store.brand() || {}) };
  // A box's change lands as it loses focus, before the click that took the focus elsewhere has put it in the next box:
  // redrawn at once, that next box was gone and the click with it. Drawn a moment later, the next box keeps the cursor.
  const redraw = () => setTimeout(() => { const y = scrollY, py = $('#panel')?.scrollTop; again(); scrollTo(0, y); if (py != null && $('#panel')) $('#panel').scrollTop = py; });
  const set = (k, v, again) => {
    brandDraft = { ...cur(), [k]: v }; saveBrandSoon();
    previewBrandInFrame(brandDraft);
    if (again) return redraw();
    $('#bpv').innerHTML = brandPreview(brandDraft);
  };
  box.querySelectorAll('[data-bc]').forEach((i) => { i.oninput = () => { set(i.dataset.bc, i.value); const t = box.querySelector(`[data-bh="${i.dataset.bc}"]`); if (t) t.value = i.value; }; i.onchange = () => set(i.dataset.bc, i.value, true); });
  box.querySelectorAll('[data-bh]').forEach((i) => { i.oninput = () => { const v = i.value.trim(); if (HEX6.test(v)) { set(i.dataset.bh, v.toLowerCase()); const c = box.querySelector(`[data-bc="${i.dataset.bh}"]`); if (c) c.value = v.toLowerCase(); } }; i.onchange = () => { const v = i.value.trim(); if (HEX6.test(v)) set(i.dataset.bh, v.toLowerCase(), true); else toast('Type a color as # and six letters or numbers, like #e8622c.'); }; });
  box.querySelectorAll('[name=bshape]').forEach((i) => (i.onchange = () => set('shape', i.value, true)));
  box.querySelectorAll('[data-bpick]').forEach((x) => (x.onclick = () => set(x.dataset.bpick, x.dataset.v, true)));
  box.querySelectorAll('[data-bicon]').forEach((x) => (x.onclick = () => set('icon', x.dataset.bicon || null, true)));
  const ar0 = () => (store.brandAudit?.()?.state === 'done' ? store.brandAudit().result : null);
  const setFont = (role, spec, again = true) => set('fonts', { ...(cur().fonts || {}), [role]: spec }, again);
  box.querySelectorAll('[data-bf]').forEach((x) => (x.onchange = () => {
    const role = x.dataset.bf, c = fontChoices(role, ar0()).find((y) => y.k === x.value);
    if (x.value === 'std') return setFont(role, null);
    if (x.value === 'other') return setFont(role, { use: 'free', family: '' });
    // Once the Terms of Use are live, they cover the studio's own font files too (Jeremy, 2026-12-30): no checkbox.
    setFont(role, c.upload ? { ...c.spec, rights: !!store.terms?.() } : c.spec);
  }));
  box.querySelectorAll('[data-bfname]').forEach((x) => (x.onchange = () => setFont(x.dataset.bfname, { use: 'free', family: x.value.trim().replace(/\s+/g, ' ') })));
  box.querySelectorAll('[data-bfrights]').forEach((x) => (x.onchange = () => setFont(x.dataset.bfrights, { ...cur().fonts[x.dataset.bfrights], rights: x.checked })));
  box.querySelectorAll('[data-bfsub]').forEach((x) => (x.onclick = () => setFont(x.dataset.bfsub, fontChoices(x.dataset.bfsub, ar0()).find((y) => y.k === 'sub').spec)));
  box.querySelectorAll('[data-jump]').forEach((x) => (x.onclick = (e) => { e.preventDefault(); document.getElementById(x.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  // The reader: ask, then look for the answer every two seconds for up to two minutes. The first time an answer comes
  // in, its best guess fills the form and is saved (not applied).
  const take = (a) => {
    if (a?.state !== 'done' || !a.result?.guess || auditApplied === a.done) return false;
    auditApplied = a.done; brandDraft = { ...cur(), ...a.result.guess, ...(iconChoices(a.result)[0] ? { icon: iconChoices(a.result)[0] } : {}) };
    // The font menus start on the site's fonts too, not on our standard ones (Jeremy, 2026-12-21): the font itself when
    // it can be used with no more steps, else its closest free font. One that needs a step first (an Adobe connection, or,
    // until the Terms of Use are live, the studio's word on its own font files) is left in the menu to pick.
    const adobeOn = store.adobe?.() && store.adobe().state !== 'disconnected';
    for (const [role] of FONT_ROLES) {
      const terms = !!store.terms?.();
      const ch = fontChoices(role, a.result), site = ch.find((c) => c.k === 'site' && (!c.upload || terms) && (!c.adobe || adobeOn)), pick = site || ch.find((c) => c.k === 'sub');
      if (pick && store.brandFontsReady?.()) brandDraft.fonts = { ...(brandDraft.fonts || {}), [role]: pick.upload ? { ...pick.spec, rights: true } : pick.spec };
    }
    saveBrandSoon(); return true;
  };
  const poll = () => {
    clearTimeout(auditPoll);
    const until = Date.now() + 120e3;
    const tick = async () => {
      const a = await store.checkBrandAudit().catch(() => null);
      if (!$('#brand')) return;
      if (a && (a.state === 'queued' || a.state === 'working')) {
        if (Date.now() < until) { auditPoll = setTimeout(tick, 2000); return; }
        toast('Importing from your site is taking longer than usual. Try again in a minute, or pick your colors by hand.');
      }
      auditPoll = null; take(a); redraw();
    };
    auditPoll = setTimeout(tick, 2000);
  };
  const st = store.brandAudit?.()?.state;
  if (st === 'queued' || st === 'working') { if (!auditPoll) poll(); }
  if ($('#bread')) $('#bread').onclick = async () => {
    const u = $('#burl').value.trim();
    if (!u) return toast('Paste your site’s address first.');
    auditApplied = null;
    const err = await store.requestBrandAudit(u);
    if (err) return toast(err);
    redraw(); poll();
  };
  if ($('#burl')) $('#burl').onkeydown = (e) => { if (e.key === 'Enter') $('#bread').click(); };
  $('#bapply').onclick = async () => {
    const b = cur();
    if (![b.panel, b.ink, b.accent, b.onAccent].every((c) => HEX6.test(c))) return toast('Pick all four colors first.');
    const fp = brandFontProblem(b.fonts);
    if (fp) return toast(fp);
    if (!brandDraft) brandDraft = b;  // a studio that never picked saves the standard colors first
    if (await saveBrandAll()) return;
    if (!store.brand()) { const err = await store.setBrand(b); if (err) return toast(err); }
    const err = await store.applyBrand(true);
    if (err) return toast(err);
    brandDraft = null; toast('Brand applied. Visitors see it on all your Preserves within a few minutes.'); redraw();
  };
  if ($('#breset')) $('#breset').onclick = () => { brandDraft = { ...BRAND_DEFAULT, fonts: {}, icon: null }; saveBrandSoon(); previewBrandInFrame(brandDraft); redraw(); };
  if ($('#bdefault')) $('#bdefault').onclick = async () => {
    await saveBrandAll();
    const err = await store.applyBrand(false);
    if (err) return toast(err);
    toast('Default styling applied. Visitors see the standard look within a few minutes, and your brand picks stay saved.'); redraw();
  };
}
// The Tour CTA for all the studio's Preserves (schema-tour-button.sql, schema-brand-apply.sql; Jeremy, 2026-12-14/15).
// Saved as typed; Tours show it only after "Apply CTA to all Preserves". A Preserve with its own CTA keeps it; the Tour
// tab offers to go back to this one.
const webLink = (raw) => {
  raw = (raw || '').trim();
  if (!raw) return '';
  if (/^(mailto|tel):|^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/i.test(raw)) return null;  // the button opens web pages only (tour.js)
  return raw.replace(/^(?!https?:\/\/)(?=\S)/, 'https://');
};
let ctaSetDraft = null, ctaSetTimer = null, ctaSetSaving = Promise.resolve(null);
// The Tour's look is the studio's brand, set in Settings (plan, piece 5): the Tour tab says which look visitors see and
// links straight to Branding.
function brandLink(c) {
  if (!store.brandReady?.()) return '';
  const on = !!store.brand()?.applied;
  return `<div class="brandlink"><h3>Tour style</h3><p class="fine">${on ? 'This Tour uses your brand, the same on all your Preserves.' : 'This Tour uses the standard look.'} <a href="#/settings/brand/${esc(c.id)}">${on ? 'Change your brand' : 'Style the Tour with your brand'}</a></p></div>`;
}
// One Tour CTA for the whole studio (Jeremy, 2026-12-15: a CTA set on one Preserve that outlived Settings changes was
// too much to keep track of). The Tour tab of every Preserve shows the same fields and buttons as Settings.
function ctaSection(inTour, asStep) {
  if (!store.studioCtaReady?.()) return '';
  const d = ctaSetDraft || store.studioCtaDraft?.() || { label: '', url: '' }, ap = store.studioCta();
  // On the Tour tab it starts folded to a preview of the button (Jeremy, 2026-12-17: less busy, but still noticeable).
  // A CTA saved but not yet applied stays open, so it isn't lost behind "Add".
  if (inTour && !asStep && !view.ctaOpen && !ctaSetDraft && (ap || !(d.label || d.url))) return `<section class="ctabox sum" id="ctasum"><div class="row spread"><h3>Tour CTA <span class="opt">optional</span></h3><button class="btn small secondary" id="ctaedit">${ap ? 'Edit' : 'Add'}</button></div>
    <p class="fine">The button on the last stop of all your Tours${ap ? '' : ', such as “Book a call” linking to your contact page'}.</p>
    ${ap ? `<span class="ctaprev">${esc(ap.label || 'Get in touch')} ${ic('arrow', 12)}</span>${ap.url ? `<p class="fine ctalink">Links to <a href="${esc(ap.url)}" target="_blank" rel="noopener">${esc(ap.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></p>` : ''}` : ''}</section>`;
  const head = asStep ? '<h2>Tour CTA <span class="opt">optional</span></h2>' : inTour ? '<h3>Tour CTA <span class="opt">optional</span></h3>' : '<h2>Tour CTA</h2>';
  return `<section class="${asStep ? 'ctastep' : inTour ? 'ctabox' : 'card setbox'}" id="cta">${head}
    <p class="${inTour ? 'fine' : 'sub'}">The last stop of your Tours can include a call to action, such as “Book a call” (linking to your contact page) or “See more work” (linking to your portfolio page).</p>
    <div class="ctaset"><input id="scl" maxlength="24" placeholder="Button text" value="${esc(d.label || '')}" aria-label="Button text">
      <input id="scu" placeholder="Link" value="${esc(d.url || '')}" aria-label="Link"></div>
    <div class="row"><button class="btn small" id="scapply">Apply CTA to all Preserves</button>${ap || d.label || d.url ? '<button class="btn small secondary" id="scclear">Clear</button>' : ''}</div>
    ${inTour ? `<p class="fine">This CTA is the same on all your Preserves.${asStep ? ' Once it’s set, you can change it on the Tour tab or in Settings.' : ''}</p>` : ''}</section>`;
}
async function saveCtaSetNow() {
  const d = ctaSetDraft;
  if (!d) return null;
  const err = await store.setStudioCta(d.label, d.url);
  if (err) { toast(err); return err; }
  if (ctaSetDraft === d) ctaSetDraft = null;
  return null;
}
const saveCtaSetAll = () => { clearTimeout(ctaSetTimer); return (ctaSetSaving = ctaSetSaving.then(saveCtaSetNow, saveCtaSetNow)); };
function wireStudioCta(again = settingsPage) {
  if (!$('#cta')) return;
  const redraw = () => { const y = scrollY; again(); scrollTo(0, y); };
  const typed = () => {
    ctaSetDraft = { label: $('#scl').value, url: $('#scu').value };
    clearTimeout(ctaSetTimer); ctaSetTimer = setTimeout(saveCtaSetAll, 600);
  };
  $('#scl').oninput = typed; $('#scu').oninput = typed;
  $('#scapply').onclick = async () => {
    const label = $('#scl').value.trim(), url = webLink($('#scu').value);
    if (url === null) return toast('Use a web address for the button, such as your contact page.');
    if (!url) return toast('Add the link the Tour CTA opens.');
    // From a Preserve's Tour tab it isn't obvious the change reaches every Tour (Jeremy, 2026-12-15), so it asks first.
    if (again !== settingsPage && !(await confirmCard({ title: 'Change the CTA on all your Preserves?', body: `Every Tour will end with “${label || 'Get in touch'}”, linking to ${url.replace(/^https?:\/\//, '')}. This isn’t just for this Preserve.`, ok: 'Apply to all Preserves' }))) return;
    ctaSetDraft = { label, url };
    if (await saveCtaSetAll()) return;
    const err = await store.applyStudioCta();
    if (err) return toast(err);
    // On a Preserve's Tour tab the fields close again once applied, back to the button and where it links (Jeremy,
    // 2026-12-22: they used to stay open after the save, under the note that it was saved).
    view.ctaOpen = false;
    toast('Tour CTA applied. It appears on your Tours within a few minutes.'); redraw();
  };
  if ($('#scclear')) $('#scclear').onclick = async () => {
    if (!(await confirmCard({ title: 'Clear your Tour CTA?', body: again === settingsPage ? 'Your Tours will end without a CTA.' : 'This removes the CTA from all your Preserves, not just this one.', ok: 'Clear' }))) return;
    clearTimeout(ctaSetTimer); await ctaSetSaving; ctaSetDraft = null;
    const err = await store.clearStudioCta();
    if (err) return toast(err);
    view.ctaOpen = false;
    toast('Tour CTA cleared.'); redraw();
  };
}
const framePreview = (f, l, w, h) => `<div class="fprev" style="width:${w}px;height:${h}px">${frameShell(frameOf(f), l).open}<div class="fsite"><b>Studio</b></div>${frameShell(frameOf(f), l).close}</div>`;
// The studio's default embed frame (schema-embed-default.sql): where each "Copy embed code" starts. Saves as it's picked.
function embedSection() {
  if (!store.embedDefaultReady?.()) return '';
  const f = studioFrame();
  return `<section class="card setbox" id="embedset"><h2>Embed frame</h2>
    <p class="sub">The frame new embed codes start with. You can still change it when you copy a code, and codes already on your site keep the frame they were copied with.</p>
    ${framePicker(f)}
    <div class="frameprev">${framePreview(f, 'desktop', 220, 140)}${framePreview(f, 'phone', 84, 150)}</div></section>`;
}
function wireEmbedSection() {
  const box = $('#embedset'); if (!box) return;
  wireFramePicker(box, studioFrame, async (f) => {
    const err = await store.setEmbedDefault(f);
    if (err) return toast(err);
    embedFrame = null;  // the next code starts from the new default
    const y = scrollY; settingsPage(); scrollTo(0, y);
  });
}
function voiceSection() {
  if (!store.voice) return '';
  const v = store.voice();
  return `<section class="card setbox" id="voice"><h2>Writing voice</h2>
    <p class="sub">${v ? `Tours we write for you use ${esc(v.name || 'your file')}, saved ${day(v.at)}.` : 'Upload a file that describes your writing voice (such as voice.md) so that AI-generated Tours sound like your brand.'}</p>
    <div class="row"><button class="btn small ${v ? 'secondary' : ''}" data-up="voice">${v ? 'Upload a new one' : 'Upload writing voice'}</button></div>
    ${v ? '<p class="fine">This document will be used to guide AI writing.</p>' : ''}</section>`;
}
function profileSection() {
  const me = store.me() || {}, st = store.studio?.() || {};
  return `<section class="card setbox" id="profile"><h2>Account</h2>
    <dl class="facts">${me.name ? `<dt>Name</dt><dd>${esc(me.name)}</dd>` : ''}${me.email ? `<dt>Email</dt><dd>${esc(me.email)}</dd>` : ''}${st.name ? `<dt>Business</dt><dd>${esc(st.name)}</dd>` : ''}</dl>
    <div class="row"><button class="btn small secondary" id="out2">Sign out</button></div></section>`;
}
// Settings redraws whenever anything changes: every five seconds while a Preserve is being made, and while a brand
// import is under way. That put back what was saved and dropped what was being typed, so Armin and Dave lost their
// site's address in Branding mid-word (Jeremy, 2026-12-21). The box being typed in now keeps its words and cursor.
const settingsPage = () => keepTyping(drawSettings);
function keepTyping(draw) {
  const ae = document.activeElement;
  const typing = ae && app.contains(ae) && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && /^(text|url|search|email)$/.test(ae.type)));
  const key = typing ? boxKey(ae) : null, was = key && { v: ae.value, s: ae.selectionStart, e: ae.selectionEnd };
  draw();
  const el = key && app.querySelector(key);
  if (!el || el === ae) return;
  el.value = was.v; el.focus();
  try { el.setSelectionRange(was.s, was.e); } catch {}
}
// A text box dragged bigger keeps that size. Every redraw (every five seconds while a Preserve is being made) drew it
// again at its first size: the AI Tour's context box shrank back as Jeremy typed in it (2026-12-22). Its size is
// noted when a drag ends and put back on the same box, by id or data- attribute, whenever the page is drawn again.
const boxSizes = new Map();
addEventListener('pointerup', () => app.querySelectorAll('textarea').forEach((t) => {
  const k = boxKey(t);
  if (k && (t.style.height || t.style.width)) boxSizes.set(k, { height: t.style.height, width: t.style.width });
}));
new MutationObserver(() => {
  if (!boxSizes.size) return;
  app.querySelectorAll('textarea').forEach((t) => { const z = boxSizes.get(boxKey(t)); if (z && !t.style.height && !t.style.width) Object.assign(t.style, z); });
}).observe(app, { childList: true, subtree: true });
// A box is found again by its id, or else by its first data- attribute (the brand color and font-name boxes).
function boxKey(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  const a = [...el.attributes].find((x) => x.name.startsWith('data-'));
  return a ? `${el.tagName.toLowerCase()}[${a.name}="${a.value.replace(/["\\]/g, '\\$&')}"]` : null;
}
// Opened from a Preserve (#/settings/brand/<id>, #/settings/cta/<id>): it goes straight to that section, and Back
// returns to that Preserve.
let brandJumped = null;
function drawSettings() {
  const jump = /^#\/settings\/(brand|cta)\/([a-z0-9]+)$/.exec(location.hash) || [], cur = store.plan(), from = jump[2];
  shell(`<div class="head"><div><h1>Settings</h1></div></div>
    ${profileSection()}
    ${brandSection()}
    ${ctaSection()}
    ${embedSection()}
    ${voiceSection()}
    ${adobeSection()}
    <div class="sethead" id="plan"><h2>Plan</h2><p class="sub">You have ${count(store.liveCount(), 'Live Preserve')}.</p></div>
    <section class="plans">${PLANS.map((p) => `<div class="plan ${p.id === cur.id ? 'cur' : ''}"><h2>${p.name}</h2><div class="price">${p.price ? `$${p.price}<small>/month</small>` : 'Free'}</div><p>${p.blurb}</p>
      ${p.id === cur.id ? '<span class="pill ok">Current plan</span>' : `<button class="btn ${p.price > cur.price ? '' : 'secondary'}" data-p="${p.id}">${p.price > cur.price ? 'Upgrade' : 'Downgrade'}</button>`}</div>`).join('')}</section>
    <p class="fine">Payment, receipts and card changes are handled by Stripe. <button class="link" id="portal">Manage billing</button> · Prices are placeholders.</p>
    <input type="file" id="tdfile" style="display:none">`, { back: from && store.copy(from) ? `#/copy/${from}` : '#/' });
  if (from && brandJumped !== location.hash) { brandJumped = location.hash; setTimeout(() => $('#' + jump[1])?.scrollIntoView({ block: 'start' })); }
  if (!from) brandJumped = null;
  if ($('#out2')) $('#out2').onclick = signOut;
  app.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => pickFile(b.dataset.up, null)));
  wireBrand();
  wireStudioCta();
  wireEmbedSection();
  if ($('#adconnect')) $('#adconnect').onclick = () => adobeCard(null);
  if ($('#addisc')) $('#addisc').onclick = async () => {
    if (await confirmCard({ title: 'Disconnect Adobe Fonts?', body: 'We’ll use substitutes for any Adobe fonts on your Preserves. Reconnect at any time to bring your Adobe fonts back.', ok: 'Disconnect', danger: true })) { store.disconnectAdobe(); toast('Disconnected. Your Preserves use substitute fonts.'); }
  };
  app.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => {
    const p = PLANS.find((x) => x.id === b.dataset.p);
    const over = store.liveCount() - p.copies;
    const msg = p.price > cur.price ? `Upgrade to ${p.name} for $${p.price}/month? (In the real app this opens Stripe checkout.)`
      : `Switch to ${p.name}? It takes effect at the end of this billing period.` + (over > 0 ? `\n\n${p.name} provides for ${count(p.copies, 'Live Preserve')}, so ${num(over)} of yours will be Archived then: their links will show “preview paused”. Nothing is deleted, and you can choose which Preserves stay Live or make them Live again by upgrading.` : '');
    if (confirm(msg)) { store.setPlan(p.id); toast(`You’re on ${p.name}.`); }
  }));
  $('#portal').onclick = () => alert('In the real app this opens Stripe’s billing page for your card, invoices and cancelling.');
}

// Starting with just an email (Jeremy, 2026-12-22) -------------------------------------------------------------
// Someone who arrives from the website with an address and isn't signed in gets New Preserve itself, with "Where
// should we send your Preserve?" in place of an account step. The build starts at once (platform/host/src/email-start.js);
// the "Preserve is ready" email's link signs them in, and the account appears then. Google signs in first instead.
const SENDER = 'hello@mail.preserve.studio';
const TOUR_GUIDE = `${HOME}/help/make-a-great-tour/`;
// Common address slips: a near miss of a big mail service, or of .com.
const MAIL_HOSTS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'me.com', 'live.com', 'proton.me', 'protonmail.com', 'msn.com', 'mac.com', 'googlemail.com'];
const near = (a, b) => {   // edit distance of at most two, with a swap counting as one
  if (Math.abs(a.length - b.length) > 2) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length] <= 2;
};
function emailSlip(email) {
  const m = /^([^@\s]+)@([^@\s]+)$/.exec(String(email).trim().toLowerCase());
  if (!m) return null;
  const host = m[2];
  if (MAIL_HOSTS.includes(host)) return null;
  const fix = MAIL_HOSTS.find((h) => near(host, h)) || (/\.(con|cmo|cm|om|comm|co\.m)$/.test(host) ? host.replace(/\.[^.]+$/, '.com') : null);
  return fix && fix !== host ? `${m[1]}@${fix}` : null;
}

let tsWidget = null, tsToken = null;
// Starting from the website without an account (Jeremy, 2026-12-22): two cards, the pages to Preserve, then the email
// address (pages first, so the next screen shows their own site; the email and Start Preserve close it). The pages card
// is skipped when the site lists no other pages. The address typed on the website comes along unseen, and shows only
// when it can't be opened.
function guestCards(from) {
  app.innerHTML = `<div class="signin"><div class="card narrow" id="newpf"><form id="f" novalidate>
    <div id="look"><div class="spin big"></div><p class="lede center">Looking at your site…</p></div>
    <div id="addr" hidden><h1>New Preserve</h1><label>Page address<input id="u" placeholder="https://www.clientsite.com/" value="${esc(from?.url || '')}"></label></div>
    <div id="step1" hidden><h1>Pages to Preserve</h1><p class="lede" id="pickline"></p><div id="pick" hidden></div></div>
    <div id="step2" hidden><h1>Email Address</h1><p class="lede">We’ll email you when your Preserve is ready.</p>
      <input type="email" id="email" required placeholder="you@studio.com" autocomplete="email" aria-label="Email address">
      <p class="fine typo" id="typo" hidden></p><div id="ts" class="ts"></div>${termsLine()}</div>
    <p class="err" id="err" hidden></p><p class="fine" id="back2" hidden><button type="button" class="link" id="back">Back to page selector</button></p>
    <button class="btn wide" id="go" hidden>Next</button></form>
    <div id="alt" hidden><div class="or">or</div><button class="btn wide google" id="g"><span>G</span> Continue with Google</button>
    <p class="fine">Already have an account? <a href="#/" id="signin">Sign in</a></p></div></div></div>`;
  wireGuest(() => [...picked]);
  let step = 0, picked = new Set(), hasPages = false, url = '';
  const label = () => (step === 2 ? 'Start Preserve' : step === 1 ? 'Next' : 'Continue');
  const fail = (m) => { $('#err').textContent = m; $('#err').hidden = false; $('#go').disabled = false; $('#go').textContent = label(); };
  const show = (n) => {
    step = n; $('#look').hidden = true; $('#addr').hidden = n !== 0; $('#step1').hidden = n !== 1; $('#step2').hidden = n !== 2;
    $('#alt').hidden = n !== 2; $('#back2').hidden = !(n === 2 && hasPages);
    $('#err').hidden = true; $('#go').hidden = false; $('#go').disabled = false; $('#go').textContent = label();
    if (n === 2) { botCheck(); $('#email').focus(); }
  };
  // Check the address and look for the site's other pages: at once with the address from the website, or after
  // "Continue" when it has to be typed or corrected.
  const look = async () => {
    url = $('#u').value.trim();
    if (!url) { show(0); return fail('Enter the address of the page you designed.'); }
    const problem = store.checkPage ? await store.checkPage(url) : null;
    if (problem) { show(0); return fail(problem); }
    const limit = store.pageLimit?.() || 0;
    const list = limit > 0 ? await store.sitePages(url) : [];
    hasPages = list.length > 0; picked = new Set();
    if (!hasPages) return show(2);
    $('#pickline').textContent = `Select up to ${num(limit)} ${limit === 1 ? 'page' : 'pages'} to Preserve, in addition to the page you entered.`;
    pagePicker(list, picked, limit, null, true);
    show(1);
  };
  $('#back').onclick = () => show(1);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    $('#err').hidden = true;
    if (step === 0) { $('#go').disabled = true; $('#go').textContent = 'Checking the address…'; return look(); }
    if (step === 1) return show(2);
    const em = $('#email');
    if (!em.value.trim() || !em.checkValidity()) return fail('Enter the email address we should send your Preserve to.');
    $('#go').disabled = true;
    return startAsGuest(url, [...picked], fail);
  };
  if (from?.url) look(); else show(0);
}

// Signing in from the email card (Google, or "Sign in" for an existing account) carries the address and the pages
// picked through sign-in, and go: the Preserve starts as soon as they're signed in and they land on the Dashboard with
// it underway (Jeremy, 2026-12-22: the picks were lost and New Preserve opened instead).
function wireGuest(picks = () => []) {
  const keep = () => { try { localStorage.setItem('preserve.start', JSON.stringify({ url: $('#u').value.trim(), pages: picks(), go: true, t: Date.now() })); } catch {} };
  $('#g').onclick = async () => { keep(); const err = await store.signInGoogle(); if (err) { $('#err').textContent = err; $('#err').hidden = false; } };
  $('#signin').onclick = (e) => { e.preventDefault(); keep(); guestLeft = true; signIn(); };
  const em = $('#email'), hint = $('#typo');
  em.oninput = () => { hint.hidden = true; };
  em.onblur = () => {
    const fix = emailSlip(em.value);
    hint.hidden = !fix;
    if (fix) { hint.innerHTML = `Did you mean <button type="button" class="link" id="fixem">${esc(fix)}</button>?`; $('#fixem').onclick = () => { em.value = fix; hint.hidden = true; }; }
  };
}

// The bot check (Cloudflare Turnstile): its script once, its box in #ts, drawn when that card shows.
function botCheck() {
  if (!$('#ts') || $('#ts').childElementCount) return;
  tsToken = null;
  const draw = () => { tsWidget = window.turnstile.render('#ts', { sitekey: store.turnstileKey, appearance: 'interaction-only', callback: (t) => (tsToken = t), 'expired-callback': () => (tsToken = null), 'error-callback': () => (tsToken = null) }); };
  if (window.turnstile) draw();
  else if (!document.getElementById('tsjs')) {
    const sc = document.createElement('script'); sc.id = 'tsjs'; sc.async = true;
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.onload = () => $('#ts') && draw();
    document.head.append(sc);
  }
}

async function startAsGuest(url, pages, fail) {
  const email = $('#email').value.trim();
  if (!tsToken) return fail('We’re still checking you’re not a bot. Try again in a few seconds, or tick the box if one appears.');
  $('#go').disabled = true;
  $('#go').textContent = 'Starting your Preserve…';
  const r = await store.startByEmail(email, url, pages, tsToken);
  tsToken = null; try { window.turnstile?.reset(tsWidget); } catch {}
  if (r.error) return fail(r.error);
  try { localStorage.removeItem('preserve.start'); } catch {}
  newFrom = null;
  location.hash = `#/started/${r.token}`;
}

// The waiting page, for someone who started with just an email: what to do while it's made (a guide to writing a
// great Tour, Jeremy 2026-12-22), with the time to finish kept small, and the address we'll email.
let waitTimer = null;
// The Adobe step on the waiting page (Jeremy, 2026-12-22): his words, with "Do it later".
const adobeStart = {};
const adobeStartLater = (token, set) => { const key = `preserve-adobe-later:${token.slice(0, 16)}`; try { if (set) localStorage.setItem(key, '1'); return localStorage.getItem(key) === '1'; } catch { return !!set; } };
function adobeStartStep(token) {
  const li = $('#adli');
  if (!li) return;
  li.hidden = false;
  li.innerHTML = `<b>Connect Adobe Creative Cloud</b>
    <p>The website you’re preserving uses fonts that require an Adobe Creative Cloud subscription. To connect your account, log in to your Adobe Creative Cloud account and create an API key, then paste it here. If you don’t have Adobe Creative Cloud, we’ll use close substitutes.</p>
    <p><a href="${ADOBE_TOKENS}" target="_blank" rel="noopener">How to create your Adobe Fonts API key</a></p>
    <input id="adkey" autocomplete="off" spellcheck="false" placeholder="Paste your key" aria-label="Adobe Fonts API key">
    <p class="fine bad" id="aderr" aria-live="polite"></p>
    <div class="row"><button class="btn" type="button" id="adgo">Save key</button><button class="btn secondary" type="button" id="adlater">Do it later</button></div>`;
  $('#adlater').onclick = () => { adobeStartLater(token, true); li.innerHTML = '<b>Connect Adobe Creative Cloud</b><p>You can connect it when you review your Preserve.</p>'; };
  $('#adgo').onclick = async () => {
    const b = $('#adgo'); b.disabled = true; b.textContent = 'Saving…';
    const err = await store.connectAdobeForStart(token, $('#adkey').value);
    if (err) { $('#aderr').textContent = err; b.disabled = false; b.textContent = 'Save key'; return; }
    li.innerHTML = '<b>Adobe Creative Cloud connected</b><p>Your Adobe fonts will show in your Preserve.</p>';
  };
}

async function waitingPage(token) {
  clearTimeout(waitTimer);
  if (!$('#waitpg')) app.innerHTML = '<div class="signin"><div class="card narrow" id="waitpg"><div class="spin big"></div></div></div>';
  const s = await store.startStatus(token);
  if (location.hash !== `#/started/${token}`) return;
  if (!s || s.error) return signIn({ note: 'We couldn’t find that Preserve. Sign in to see your Preserves.' });
  const pending = s.status === 'processing', failed = s.status === 'failed';
  const c = { id: s.id, job: s.job || {}, pages: Array.from({ length: s.pages || 1 }), queue: s.queue || undefined };
  const e = pending ? eta(c) : null;
  const unsupported = ['not-supported', 'not-squarespace'].includes(s.job?.code), address = ['page-unreachable', 'password-protected'].includes(s.job?.code);
  const top = pending
    ? `<h1>Your Preserve is underway</h1><p class="sub">${esc(hostOf({ url: s.url }))}${s.pages > 1 ? ` · ${num(s.pages)} pages` : ''}</p>
      <div class="eta"><div class="bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(e.pct)}"><i style="width:${e.pct.toFixed(1)}%"></i></div><p class="sub">${e.long ? 'We’re investigating why your Preserve is taking longer than usual.' : etaLine(e)}</p></div>`
    : failed ? `<h1>${unsupported ? 'We can’t preserve this site yet' : address ? 'We couldn’t open this page' : 'We couldn’t finish this Preserve'}</h1>
      <p class="sub">${unsupported ? 'We’ll let you know when we’ve expanded coverage to this site.' : address ? 'Check the address and that the site is public, then try again.' : 'We’ve been told and we’re on it.'}</p>`
    : `<h1>Your Preserve is ready</h1><p class="sub">${s.emailed ? `We’ve emailed <b>${esc(s.email)}</b> a link to review it.` : `We’re emailing <b>${esc(s.email)}</b> a link to review it now.`}</p>`;
  // Kept short (Jeremy, 2026-12-22: the spam advice and "Wrong address? Change it" were too much; bounces are to be
  // counted a few days after launch instead).
  const mail = pending ? `<div class="mailto" id="mailto"><p>We’ll email <b>${esc(s.email)}</b> from ${SENDER} when it’s ready to review.</p><p class="fine">You can close this page.</p></div>` : '';
  // Jeremy's words (2026-12-22 mockup): what to get ready while it's made. The Adobe step shows only while it's made,
  // when the page uses Adobe fonts, for a studio nobody has signed in to yet, before a key is saved, and until "Do it
  // later" (remembered on this device for this Preserve). The list is drawn once, so a half-typed key survives the
  // 30-second refresh, which only redraws the top.
  const later = adobeStartLater(token);
  const askAdobe = pending && s.guest && !s.adobe && !later && (adobeStart[token] ??= store.startAdobe ? store.startAdobe(token) : Promise.resolve(null));
  const k = `${pending}|${failed}|${!!askAdobe}`;
  const read = failed ? '' : `<section class="whilewait" id="wprep" data-k="${k}"><h2>Prepare to review and finalize your Preserve</h2>
      <ul><li>(Optional) Collect context for an AI-generated Tour:<ul><li>A voice.md file or other document that summarizes your brand voice</li><li>Materials related to this project, such as a brief or case study</li></ul></li>
      <li><a href="${TOUR_GUIDE}" target="_blank" rel="noopener">Learn</a> how to make an effective Tour through your Preserve.</li>
      <li id="adli" hidden></li></ul></section>`;
  if ($('#wprep') && $('#wprep').dataset.k === k) $('#wtop').innerHTML = `${top}${mail}`;
  else {
    $('#waitpg').innerHTML = `<div id="wtop">${top}${mail}</div>${read}${failed ? `<div class="row end"><a class="btn" href="#/" id="again">Try another page</a></div>` : ''}`;
    if (askAdobe) askAdobe.then((yes) => yes && location.hash === `#/started/${token}` && adobeStartStep(token));
  }
  if ($('#again')) $('#again').onclick = (ev) => { ev.preventDefault(); history.replaceState(null, '', location.pathname + '#/'); guestLeft = false; newFrom = { url: '' }; try { localStorage.setItem('preserve.start', JSON.stringify({ url: s.url, t: Date.now() })); } catch {} route(); };
  if (pending) waitTimer = setTimeout(() => location.hash === `#/started/${token}` && waitingPage(token), 30000);
  else if (!s.emailed && !failed) waitTimer = setTimeout(() => location.hash === `#/started/${token}` && waitingPage(token), 60000);
}

// The ready email's link (?ready=<token>): signed in at the moment it's opened, then straight to the Preserve.
let readyToken = null, guestLeft = false;
(() => {
  const q = new URLSearchParams(location.search), t = q.get('ready');
  if (!t) return;
  readyToken = t.slice(0, 200);
  q.delete('ready');
  history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
})();
async function readyArrival(t) {
  app.innerHTML = '<div class="signin"><div class="spin big"></div></div>';
  const was = store.me()?.email || null;
  const r = await store.readyLink(t);
  if (r.copy) {
    // Signed in as someone else before (Jeremy, 2026-12-23: another of his addresses): the link signs in as the
    // email's owner. Wait until that account's Preserves are in, or the review would find nothing and fall back to
    // the Dashboard, then say whose account this is now.
    if (was) await new Promise((done) => {
      const t0 = setTimeout(() => { off(); done(); }, 15000);
      const off = store.onChange(() => { if (store.copy?.(r.copy)) { clearTimeout(t0); off(); done(); } });
      if (store.copy?.(r.copy)) { clearTimeout(t0); off(); done(); }
    });
    location.hash = `#/copy/${r.copy}`; route();
    const now = store.me()?.email;
    if (was && now && now !== was) toast(`You’re now signed in as ${now}.`);
    return;
  }
  if (r.expired) return signIn({ email: r.email, note: 'That link has expired. We’ll email you a new one: it signs you in and takes you to your Preserve.' });
  signIn({ note: 'That link didn’t work. Sign in with your email to see your Preserve.' });
}

// Website handoff (preserve.studio, 2026-12-19): the website's address field sends people here with ?start=<address>.
// The address is kept through sign-in for a day (in localStorage, since the sign-in email link can open in a new tab),
// then New Preserve opens with it filled in.
(() => {
  const q = new URLSearchParams(location.search), u = q.get('start');
  if (!u) return;
  try { localStorage.setItem('preserve.start', JSON.stringify({ url: u.slice(0, 2000), t: Date.now() })); } catch {}
  q.delete('start');
  history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
})();
// The address waiting from the website, if any. It stays stored until New Preserve opens with it: signing in can move
// the screen to the dashboard right after this first sends it to New Preserve.
function startWaiting(whole = false) {
  try {
    const s = JSON.parse(localStorage.getItem('preserve.start') || 'null');
    if (s && typeof s.url === 'string' && Date.now() - s.t < 864e5) return whole ? s : s.url;
    localStorage.removeItem('preserve.start');
  } catch {}
  return null;
}

let routeWaiting = false;
function route() {
  if ($('#cdlg')?.open) { routeWaiting = true; return; }   // redrawn when the confirmation card closes
  if (store.ready && !store.ready()) { app.innerHTML = '<div class="signin"><div class="spin big"></div></div>'; return; }
  if (readyToken) {
    const t = readyToken; readyToken = null;
    const id = t.split('.')[0];
    // Already signed in to the account it belongs to: straight to it. Signed in to another account: the link signs in
    // as the account the email went to.
    if (!store.me() || !store.copy?.(id)) return readyArrival(t);
    location.hash = `#/copy/${id}`;
  }
  if (!store.me()) {
    if (location.hash.startsWith('#/started/')) return waitingPage(location.hash.slice(10));
    if (store.guestStart && !guestLeft) { const w = startWaiting(); if (w !== null) { if (!newFrom) newFrom = { url: w }; if (location.hash !== '#/new') history.replaceState(null, '', location.pathname + '#/new'); return newCopy(); } }
    return signIn();
  }
  if (paidReturn) { const k = paidReturn; paidReturn = null; return paidArrival(k); }
  const go = startWaiting(true);
  if (go?.go) {
    // Taken off the shelf before anything else, so a second redraw (sign-in fires several) can't start it twice.
    try { localStorage.removeItem('preserve.start'); } catch {}
    return startFromWebsite(go);
  }
  const started = startWaiting();
  if (started) {
    if (location.hash !== '#/new') { location.hash = '#/new'; return; }
    try { localStorage.removeItem('preserve.start'); } catch {}
    newFrom = { url: started };
  }
  const h = location.hash.slice(1) || '/';
  if (h === '/new') return newCopy();
  if (h === '/settings' || /^\/settings\/(brand|cta)\//.test(h)) return settingsPage();
  if (h === '/plan') { location.hash = '#/settings'; return; }
  // A refresh redraws the Preserve's page too: the box being typed in keeps its words (Armin lost letters in the Tour
  // CTA, 2026-12-21). A redraw after a save goes straight to copyPage, so a saved box isn't filled again.
  if (h.startsWith('/copy/')) return keepTyping(() => copyPage(h.split('/')[2]));
  if (h !== '/') location.hash = '#/';
  dashboard();
}
addEventListener('hashchange', () => { view.pinFor = null; view.flash = null; if (location.hash.startsWith('#/copy/')) view.layout = 'desktop'; route(); });
store.onChange(route);
route();

// A browser tab left open keeps running the version it first loaded. When the person comes back to the tab and a newer
// version has been published, reload it (unless a note is being written).
const FILES = ['app.js', 'app.css', 'store-supabase.js'];
const versionTag = async () => { try { return (await Promise.all(FILES.map((f) => fetch(f, { method: 'HEAD', cache: 'no-store' }).then((r) => r.headers.get('etag') || '')))).join('|'); } catch { return ''; } };
let loadedTag = '';
versionTag().then((t) => (loadedTag = t));
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !loadedTag.replace(/\|/g, '')) return;
  const t = await versionTag();
  if (t && t !== loadedTag && !$('#dlg')?.open) location.reload();
});
