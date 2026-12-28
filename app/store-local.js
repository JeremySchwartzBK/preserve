import { shell } from './embed-frame.js';
// Demo data store: keeps everything in this browser (localStorage) so the screens can be clicked through before the
// real database is connected. Same shape as platform/schema.sql; store-supabase.js will replace it with no screen changes.
// New copies are simulated here: the real copy job runs on a server, which this demo doesn't have.
const KEY = 'preserve-demo-v6';
const VIEW = 'https://view.preserve.studio';
const now = () => new Date().toISOString();
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();

const SEED_COPIES = [
  { id: 'q9398e5j', name: 'minaab', title: 'Minaa B.', url: 'https://www.minaab.com/', status: 'ready', created: ago(6), notes: [] },
  { id: 'znf7w3k9', name: 'breathpod', title: 'Breathpod', url: 'https://www.breathpod.com/', status: 'ready', created: ago(5), notes: [] },
  { id: '2h59u7sb', name: 'designforward', title: 'Design Forward', url: 'https://www.designforward.live/', status: 'ready', created: ago(4), notes: [] },
  { id: 'b4vhrecu', name: 'xanadu', title: 'Xanadu Roller Arts', url: 'https://www.xanadu.nyc/', status: 'ready', created: ago(3), notes: ['Embedded widgets (such as signup forms) are shown as pictures.'] },
  { id: '9x2arj4e', name: 'kosa', title: 'Kosa Artist Residency', url: 'https://hello-world-kosa.squarespace.com/', status: 'review', created: ago(0.1), notes: ['Videos play muted and on a loop.'],
    findings: [{ text: 'Gallery doesn’t move here. It moves on your site.', pinned: true }, { text: 'First screen differs from your site.', pinned: true }] },
];
// Where the quality check saw each problem on the kosa copy (from a real run, 2026-10-16), shown as lettered pins.
// crop: pictures for the "Your site" / "Preserve" pair, if the demo has them (demo/finding-<crop>-site.webp).
const f = (code, body, layout, blockId, x, y, crop) => ({ kind: 'finding', code, body, layout, blockId, x, y, meta: { code, ...(crop ? { demoCrop: `demo/finding-${crop}` } : {}) } });
const SEED_FINDINGS = { '9x2arj4e': [
  f('gallery-does-not-advance', 'Gallery doesn’t move here. It moves on your site.', 'desktop', 'block-yui_3_17_2_1_1784704282143_21527', 0.994, 0.02),
  f('first-screen-differs', 'First screen differs from your site.', 'desktop', 'el:body', 0.506, 0.067),
  f('first-screen-differs', 'First screen differs from your site.', 'mobile', 'el:body', 0.467, 0.047),
] };
// Fonts on the kosa copy that need the person's look (font licensing, Jeremy 2026-10-19/26): who holds each license
// decides what the Preserve uses. The three uploaded to kosa's site are real (trial builds); Omnes Pro (an Adobe font
// from Squarespace's menu) and the saved GT Standard upload are staged so the demo shows every kind of row.
// sample: a picture of the font in the page's own words, taken at capture (Adobe files can't be shipped, pictures can).
// fox: a picture of "The quick brown fox" in it, drawn by the live site (Omnes Pro is staged, so it has none).
// block: where it shows on the page. look: the open-license lookalike from Google Fonts.
const SEED_FONTS = { '9x2arj4e': [
  { id: 'omnes', name: 'Omnes Pro', holder: 'platform', sample: 'demo/font-omnes.png', text: 'KOSA RESIDENCE', look: 'Nunito', block: 'block-yui_3_17_2_1_1784647111340_5833', staged: true },
  { id: 'malamocco', name: 'Malamocco', holder: 'user', sample: 'demo/font-malamocco.png', fox: { file: 'demo/font-malamocco-fox.png', weight: '400', style: 'normal' }, text: '[ LIVE ]  [ EXPLORE ]  [ CREATE ]', look: 'Work Sans', block: 'block-yui_3_17_2_1_1784651790444_8028' },
  { id: 'pixel', name: 'That That New Pixel', holder: 'user', sample: 'demo/font-pixel.png', fox: { file: 'demo/font-pixel-fox.png', weight: '400', style: 'normal' }, text: 'Kosa', look: 'Pixelify Sans', block: 'block-e21d97e9c46d6622a3aa' },
  { id: 'gt', name: 'GT Standard', holder: 'user', sample: 'demo/font-gt-standard.png', fox: { file: 'demo/font-gt-standard-fox.png', weight: '400', style: 'normal' }, text: 'HOME  RESIDENCY  STORIES', look: 'Inter', block: 'el:header', covered: 'gt-standard' },
] };
// The studio's saved font files ("Your fonts"): a later Preserve using the same font is covered by the upload.
const SEED_STUDIO_FONTS = [{ id: 'gt-standard', name: 'GT Standard', file: 'GTStandard-M-Regular.woff2', at: ago(15) }];
// ?demo&states: sample cards for every pending and failed state, to review the dashboard (2026-11-24). They run in
// real time (speed 1); a Preserve made in the demo runs a minute a second.
const PAY = typeof location !== 'undefined' && /[?&]pay\b/.test(location.search);
const SAMPLE_STATES = typeof location !== 'undefined' && /[?&]states\b/.test(location.search);
const minsAgo = (m) => new Date(Date.now() - m * 60e3).toISOString();
const SAMPLES = () => [
  { id: 'smpl0001', name: 'saltandsage', title: 'Salt & Sage', url: 'https://www.saltandsage.studio/', status: 'processing', created: minsAgo(8), job: { state: 'working', step: 'export', attempt: 1, startedAt: minsAgo(7), speed: 1 } },
  { id: 'smpl0002', name: 'northfield', title: 'Northfield Ceramics', url: 'https://www.northfieldceramics.com/', status: 'processing', created: minsAgo(2), job: { state: 'queued', attempt: 1, speed: 1 }, queue: { ahead: 8, working: 2, slots: 2 } },
  { id: 'smpl0003', name: 'oakandiron', title: 'Oak & Iron', url: 'https://www.oakandiron.co/', status: 'processing', created: minsAgo(70), job: { state: 'working', step: 'quality-check', attempt: 1, startedAt: minsAgo(62), speed: 1 } },
  { id: 'smpl0004', name: 'bluehour', title: 'bluehour.design', url: 'https://bluehour.design/', status: 'failed', created: minsAgo(30), failKind: 'unsupported', message: '' },
  { id: 'smpl0006', name: 'oldstudio', title: 'oldstudio.net', url: 'https://www.oldstudio.net/', status: 'failed', created: minsAgo(40), failKind: 'address', message: 'We couldn’t open this page. Check the address and that the site is public.' },
  { id: 'smpl0005', name: 'fernway', title: 'fernway.com', url: 'https://www.fernway.com/', status: 'failed', created: minsAgo(90), failKind: 'ours', message: '' },
].map((c) => ({ notes: [], pins: [], versions: [], live: null, fonts: null, ...c }));
const FONT_FILE = /\.(woff2|woff|otf|ttf)$/i;
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export const PLANS = [
  { id: 'free', name: 'Starter', price: 0, copies: 1, blurb: 'One Live Preserve to try it out.' },
  { id: 'studio', name: 'Studio', price: 12, copies: 10, blurb: 'Ten Live Preserves, Tour and Team on every one.' },
  { id: 'agency', name: 'Agency', price: 39, copies: 50, blurb: 'Fifty Live Preserves for a whole portfolio.' },
];

function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
const GKEY = 'preserve.demo.gifts';
const demoGifts = () => { try { return JSON.parse(localStorage.getItem(GKEY)) || {}; } catch { return {}; } };
const saveGifts = (g) => { try { localStorage.setItem(GKEY, JSON.stringify(g)); } catch {} };
function save(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} }
let db = load();
const listeners = new Set();
const emit = () => { save(db); listeners.forEach((f) => f()); };

// Simulated copy job: the runner's steps (runner.mjs STEP), each its median length (app.js STEP_END) at a minute a second.
const DEMO_STEPS = [['check-url', 0.1], ['capture-and-build', 3.3], ['export', 3.6], ['scrub', 0.3], ['quality-check', 15.3]];
function run(c, attempt, finish) {
  c.job = { state: 'working', step: DEMO_STEPS[0][0], attempt, startedAt: now() }; emit();
  let i = 0;
  const next = () => {
    if (c.status !== 'processing') return;
    if (++i >= DEMO_STEPS.length) return finish();
    c.job = { ...c.job, step: DEMO_STEPS[i][0] }; emit(); setTimeout(next, DEMO_STEPS[i][1] * 1000 + (attempt > 1 && DEMO_STEPS[i][0] === 'quality-check' ? 4300 : 0));
  };
  setTimeout(next, DEMO_STEPS[0][1] * 1000);
}
export const store = {
  view: VIEW,
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  reset() { localStorage.removeItem(KEY); db = null; emit(); },
  me() { return db?.person || null; },
  signIn(email, name) {
    db = { person: { email, name: name || email.split('@')[0] }, studio: { slug: 'demo', name: (name || 'My') + ' Studio', plan: 'studio', fonts: SEED_STUDIO_FONTS },
      copies: [...(SAMPLE_STATES ? SAMPLES() : []), ...SEED_COPIES.map((c) => ({ ...c, fonts: SEED_FONTS[c.id] ? SEED_FONTS[c.id].map((x) => ({ ...x })) : null, pins: (SEED_FINDINGS[c.id] || []).map((p, i) => ({ ...p, id: 'f' + i, at: c.created })), versions: [{ v: 1, at: c.created }], live: c.status === 'ready' ? 1 : null, ...(SAMPLE_STATES && c.id === '9x2arj4e' ? { refineFailed: true } : {}) }))], notifications: [] };
    emit();
  },
  signOut() { db = null; emit(); },
  studio() { return db.studio; },
  plan() { return PLANS.find((p) => p.id === db.studio.plan); },
  // Paying at Accept (store-supabase.js). The demo is free; ?demo&pay shows paying, with $25 + $5 a page and a pretend
  // checkout that pays at once (Stripe's own page isn't part of the demo).
  pay() { return { on: PAY, home: 2500, page: 500, firstFree: false, packs: [{ preserves: 5, cents: 10000 }, { preserves: 10, cents: 15000 }], hours: 24, left: db.studio.left || 0, gifts: db.studio.gifts || 0 }; },
  acceptPrice(c) {
    const p = this.pay(), pages = (c.pages || []).filter((g) => g.path && !g.leftOut).length, fromBalance = p.left > 0;
    if (p.gifts > 0) return { pages, free: pages, home: 0, pagesCents: 0, total: 0, fromBalance: false, fromGift: true };
    return { pages, free: 0, home: fromBalance ? 0 : p.home, pagesCents: pages * p.page, total: (fromBalance ? 0 : p.home) + pages * p.page, fromBalance };
  },
  async checkout(id, pack = 0) { const c = this.copy(id); c.status = 'ready'; c.live = c.versions.at(-1).v; c.findings = []; c.paidWith = 'card'; c.acceptedAt = now(); c.paid = this.acceptPrice(c).total; if (pack > 1) db.studio.left = (db.studio.left || 0) + pack - 1; emit(); return null; },
  async unaccept(id) { const c = this.copy(id); c.status = 'deleted'; emit(); return { refund: c.paid || 0, back: 0 }; },
  async waitPaid() { return true; },
  // Over the new plan's live-copy limit: archive (never delete) the copies published longest ago.
  setPlan(id) { db.studio.plan = id; const lim = this.plan().copies; db.copies.filter((c) => ['ready', 'paused'].includes(c.status)).slice(lim).forEach((c) => (c.status = 'archived')); emit(); },
  copies() { return db.copies.filter((c) => c.status !== 'deleted'); },
  copy(id) { return db.copies.find((c) => c.id === id); },
  // Live Preserves are what a plan limits. Starting a new one also needs room among the ones in use (live, pending or
  // in review), as request_copy does.
  liveCount() { return db.copies.filter((c) => ['ready', 'paused'].includes(c.status)).length; },
  inUse() { return db.copies.filter((c) => !['archived', 'deleted', 'failed'].includes(c.status)).length; },
  link(c) { return `${VIEW}/${db.studio.slug}/${c.name}/`; },
  // Fills the block it's pasted into on Squarespace (Fluid Engine rows grow but never shrink, so a box sized from its
  // width left empty space); anywhere else, full width and 600 px tall. The layout is scaled to fit, never reflowed:
  // desktop (1440 px) when the box is 1024 px or wider, phone (390 px) below that; a layout change loads a fresh frame.
  // Tested on Jeremy's Squarespace page 2026-11-03 (thread "Fix embed height on Squarespace", v5). layout: 'auto' picks by
  // the frame's width (v5); 'desktop' always shows the 1440 layout scaled to fit, 'phone' always the 390 one (v6, so a
  // case-study page can show both whatever the visitor's device).
  embed(c, layout = 'desktop', frame = null) {   // 'auto' is no longer offered in the app but still builds the old code
    const pick = layout === 'desktop' ? "'desktop'" : layout === 'phone' ? "'mobile'" : "w>=1024?'desktop':'mobile'", kind = layout === 'auto' ? '' : `${layout} `;
    // Desktop on a phone or tablet: a live 1440-wide page in a frame runs them out of memory (Jeremy's iPhone, 2026-11-10),
    // so it shows the desktop still and opens the full-screen desktop view when tapped.
    const still = layout !== 'desktop' ? '' : "if(matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<1024){var a=document.createElement('a'),i=new Image(),t=document.createElement('span');a.href=u+'desktop?full=1';a.target='_blank';a.rel='noopener';a.setAttribute('aria-label',f.title);a.style.cssText='position:absolute;inset:0;display:block';i.src=u+'desktop-still.webp';i.alt='';i.style.cssText='width:100%;height:100%;object-fit:cover;object-position:top;display:block';t.textContent='Tap to view in a new tab';t.style.cssText='position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:#111;color:#fff;font:500 14px/1 system-ui,sans-serif;padding:10px 16px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.25);white-space:nowrap';a.appendChild(i);a.appendChild(t);d.replaceChild(a,f);return}";
    return `<style>.fe-block .sqs-block:has(.preserve-embed){position:relative}.fe-block .sqs-block:has(.preserve-embed) :has(.preserve-embed){position:static!important;padding:0!important;height:auto!important}.fe-block .preserve-embed{position:absolute!important;inset:0;height:auto!important;max-height:none!important}.preserve-embed-min{display:none}@media (max-width:767px){.fe-block .preserve-embed-min{display:block;height:70svh}.preserve-embed,.fe-block .preserve-embed{max-height:85svh!important}}</style>\n<div class="preserve-embed-min"></div>\n${shell(frame, layout).open}\n<iframe title="Interactive ${kind}snapshot of ${c.title}" style="position:absolute;top:0;left:0;border:0;transform-origin:0 0" loading="eager" referrerpolicy="no-referrer"></iframe>\n<script>(function(f){var d=f.parentNode,u='${VIEW}/c/${c.id}/',l,s=1;function post(){try{f.contentWindow.postMessage({type:'preserve-scale',scale:s},'*')}catch(e){}}${still}function fit(){var w=d.clientWidth,h=d.clientHeight;if(!w||!h)return;var m=${pick},v=m=='desktop'?1440:390;s=Math.min(1,w/v);if(m!=l){var n=f.cloneNode(false);n.removeAttribute('src');n.style.width=v+'px';n.onload=post;d.replaceChild(n,f);f=n;l=m;f.src=u+m}f.style.width=v+'px';f.style.height=Math.ceil(h/s)+'px';f.style.left=Math.max(0,(w-v*s)/2)+'px';f.style.transform='scale('+s+')';post()}fit();window.ResizeObserver?new ResizeObserver(fit).observe(d):addEventListener('resize',fit)})(document.currentScript.previousElementSibling)</script>\n${shell(frame, layout).close}`;
  },
  rename(id, name) {
    name = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!name) return 'Use letters and numbers.';
    if (db.copies.some((c) => c.id !== id && (c.name === name || (c.oldNames || []).includes(name)))) return 'That name is taken in your studio.';
    const c = this.copy(id); if (c.name !== name) { c.oldNames = [...(c.oldNames || []), c.name]; c.name = name; } emit(); return null;
  },
  setStatus(id, status) {
    const c = this.copy(id);
    if (status === 'ready' && c.status === 'archived' && this.liveCount() >= this.plan().copies) return 'Your plan’s Live Preserves are all in use. Archive a Live Preserve or upgrade your plan first.';
    c.status = status; emit(); return null;
  },
  draftsOn: () => true,
  voice() { return db.studio.voice || null; },
  setVoice(name) { db.studio.voice = { name, at: now() }; emit(); return Promise.resolve(null); },
  brandReady() { return true; },
  studioCtaReady() { return true; },
  studioCta() { return db.studio.cta?.applied || null; },
  studioCtaDraft() { return db.studio.cta ? { label: db.studio.cta.label, url: db.studio.cta.url } : null; },
  // Saved as typed, without a redraw (as the real store); applied or cleared with one.
  setStudioCta(label, url) { db.studio.cta = { applied: null, ...(db.studio.cta || {}), label: (label || '').trim().slice(0, 24), url: (url || '').trim() }; save(db); return Promise.resolve(null); },
  applyStudioCta() {
    const c = db.studio.cta;
    if (!c?.url) return Promise.resolve('Add the link the Tour CTA opens.');
    if (!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(c.url)) return Promise.resolve('That doesn’t look like a web address.');
    c.applied = { label: c.label || 'Get in touch', url: c.url }; emit(); return Promise.resolve(null);
  },
  clearStudioCta() { db.studio.cta = null; emit(); return Promise.resolve(null); },
  brand() { return db.studio.brand || null; },
  // Demo brand reader: a made-up studio site, read in two seconds; an address with "broken" in it fails.
  brandAuditReady() { return true; },
  brandAudit() { return db.studio.audit || null; },
  requestBrandAudit(url) {
    url = (url || '').trim(); if (!/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(url)) return Promise.resolve('That doesn’t look like a web address.');
    if (!/^https?:/i.test(url)) url = 'https://' + url;
    db.studio.audit = { url, state: 'working', at: now() }; emit();
    setTimeout(() => {
      db.studio.audit = /broken/.test(url) ? { url, state: 'failed', error: 'We couldn’t open that address. Check it and try again.', at: now() } : { url, state: 'done', at: now(), result: DEMO_AUDIT(url) };
      emit();
    }, 2000);
    return Promise.resolve(null);
  },
  checkBrandAudit() { return Promise.resolve(db.studio.audit || null); },
  brandFontsReady() { return true; },
  brandIconReady() { return true; },
  embedDefaultReady() { return true; },
  embedDefault() { return db.studio.embed || null; },
  setEmbedDefault(f) { db.studio.embed = { kind: f.kind, color: f.color, corners: f.corners }; save(db); return Promise.resolve(null); },
  setBrandIcon(url) { if (!db.studio.brand) return Promise.resolve('Pick your brand colors first.'); db.studio.brand.icon = url || null; save(db); return Promise.resolve(null); },
  setBrandFonts(f) {
    for (const x of [f.heading, f.body]) {
      if (x?.use === 'adobe' && !this.adobe()) return Promise.resolve('Connect Adobe Fonts first to use a font from Adobe, or pick another font.');
      if (x?.use === 'upload' && !x.rights) return Promise.resolve('Confirm you have the rights to use your own font on the web, or pick another font.');
    }
    db.studio.brand = { applied: null, panel: '#ffffff', ink: '#1d1a24', accent: '#1d1a24', onAccent: '#ffffff', shape: 'pill', ...(db.studio.brand || {}), fonts: Object.fromEntries(Object.entries({ heading: f.heading, body: f.body }).filter(([, v]) => v)) };
    save(db); return Promise.resolve(null);
  },
  setBrand(b) { db.studio.brand = { applied: null, fonts: {}, ...(db.studio.brand || {}), panel: b.panel.toLowerCase(), ink: b.ink.toLowerCase(), accent: b.accent.toLowerCase(), onAccent: b.onAccent.toLowerCase(), shape: b.shape }; save(db); return Promise.resolve(null); },
  applyBrand(on) {
    const b = db.studio.brand;
    if (on && !b) return Promise.resolve('Pick your brand colors first.');
    if (b) b.applied = on ? { panel: b.panel, ink: b.ink, accent: b.accent, onAccent: b.onAccent, shape: b.shape, fonts: { ...(b.fonts || {}) }, ...(b.icon ? { icon: b.icon } : {}) } : null;
    emit(); return Promise.resolve(null);
  },
  // Demo: the draft takes a few seconds and suggests an intro card and the spots of the first stops already there.
  requestTourDraft(id) {
    const c = this.copy(id); c.tourDraft = { state: 'working', at: now() }; emit();
    setTimeout(() => {
      c.tourDraft = { state: 'done', at: c.tourDraft.at };
      c.pins.push({ id: 'd0', kind: 'tour-draft', body: 'The studio needed a site that felt as considered as its work, for clients deciding in a few seconds whether to get in touch.', meta: { intro: true, title: 'A site that earns the first call' }, at: now() });
      emit();
    }, 2500);
    return Promise.resolve(null);
  },
  keepPin(id, pid, f) { const p = this.copy(id).pins.find((x) => x.id === pid); if (p) Object.assign(p, { kind: 'tour' }, f ? { body: f.body, meta: f.meta } : {}); emit(); return Promise.resolve(true); },
  keepAllPins(id, { stopsOnly } = {}) { this.copy(id).pins.forEach((p) => { if (p.kind === 'tour-draft' && !(stopsOnly && p.meta?.intro)) p.kind = 'tour'; }); emit(); return Promise.resolve(true); },
  setTourStart(id, start) { this.copy(id).tourStart = start; emit(); return Promise.resolve(null); },
  // Gifts to the Team (demo): links are kept in this browser apart from the account, so a claim works after signing
  // out and in again; claiming opens the giver's Preserve, which has the same id in every demo account.
  teamGifts(id) {
    const g = demoGifts();
    return Promise.resolve(this.copy(id).pins.filter((p) => p.kind === 'credit' && p.meta?.type !== 'tool' && p.meta?.type !== 'cta')
      .map((p) => ({ pin: p.id, name: p.body, role: p.meta?.role || '', gift: g[p.id] ? { ...g[p.id], state: g[p.id].claimed ? 'claimed' : 'open' } : null })));
  },
  makeGift(id, pin) { const g = demoGifts(); g[pin] ||= { token: `demo${id}${pin}`.replace(/[^a-z0-9]/gi, '').slice(0, 32), copy: id, name: this.copy(id).pins.find((p) => p.id === pin)?.body }; saveGifts(g); return Promise.resolve({ token: g[pin].token, state: 'open' }); },
  giftPreview(tok) {
    // A made-for-you link to try the outreach claim page: ?demo#/claim/madeforyou
    if (tok === 'madeforyou') return Promise.resolve({ kind: 'outreach', state: demoGifts().madeforyou?.claimed ? 'claimed' : 'open', for: 'Harbor & Pine Studio', from: 'Preserve', title: 'Kosa Artist Residency', site: 'https://hello-world-kosa.squarespace.com/', view: `${VIEW}/demo/kosa/`, expires_at: new Date(Date.now() + 14 * 864e5).toISOString(), mine: !!demoGifts().madeforyou?.claimed, copy: demoGifts().madeforyou?.claimed ? '9x2arj4e' : null });
    const g = Object.values(demoGifts()).find((x) => x.token === tok);
    const c = g ? SEED_COPIES.find((x) => x.id === g.copy) || db?.copies?.find((x) => x.id === g.copy) : db?.copies?.find((x) => x.status === 'ready');
    if (!c) return Promise.resolve({ error: 'not-found' });
    return Promise.resolve({ kind: 'team', expires_at: new Date(Date.now() + 182 * 864e5).toISOString(), state: g?.claimed ? 'claimed' : 'open', for: g?.name || 'Pat Rivera', from: db?.studio?.name || 'Northlight Studio', title: c.title, site: c.url, view: `${VIEW}/demo/${c.name}/`, mine: !!g?.claimed, copy: g?.claimed ? c.id : null });
  },
  claimGift(tok) { if (tok === 'madeforyou') { const all = demoGifts(); all.madeforyou = { claimed: true }; saveGifts(all); return Promise.resolve({ copy: '9x2arj4e' }); } const all = demoGifts(); const g = Object.values(all).find((x) => x.token === tok); if (g) { g.claimed = true; saveGifts(all); } const mine = this.copy(g?.copy || db.copies.find((x) => x.status === 'ready').id); if (mine) { mine.paidWith = 'claim'; emit(); } return Promise.resolve({ copy: g?.copy || db.copies.find((x) => x.status === 'ready').id }); },
  remove(id) { this.copy(id).status = 'deleted'; emit(); },
  notifications() { return db.notifications; },
  markRead() { db.notifications.forEach((n) => (n.read = true)); emit(); },
  addPin(id, pin) { const c = this.copy(id); const id2 = Math.random().toString(36).slice(2, 10); c.pins.push({ meta: {}, ...pin, at: now(), id: id2 }); emit(); return id2; },
  updatePin(id, pid, fields) { const c = this.copy(id); const p = [...c.pins, ...(c.pastFindings || [])].find((x) => String(x.id) === String(pid)); if (p) Object.assign(p, fields); emit(); return true; },
  removePin(id, pid) { const c = this.copy(id); c.pins = c.pins.filter((x) => x.id !== pid); emit(); },
  setPinOrder(id, pids) { const c = this.copy(id); pids.forEach((pid, i) => { const p = c.pins.find((x) => x.id === pid); if (p) p.sort = i; }); c.pins.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)); emit(); return Promise.resolve(true); },
  setPageLeftOut(id, pid, out) { const p = (this.copy(id).pages || []).find((x) => x.id === pid && x.path); if (p) p.leftOut = !!out; emit(); return Promise.resolve(null); },
  // Font choices during review. decision: keep | lookalike | upload (null until the person has looked). Each change is
  // recorded with who and when; changing a font rebuilds only the fonts (seconds), not a refinement.
  studioFonts() { return db.studio.fonts || []; },
  // Adobe Fonts connection (schema-adobe.sql). The demo takes any 20+ letter token, "checks" it for a moment, and has
  // every Adobe font in its catalog except ones named "unnamed".
  adobe() { return db.studio.adobe && db.studio.adobe.state !== 'disconnected' ? db.studio.adobe : null; },
  connectAdobe(key) {
    if (!/^[A-Za-z0-9]{20,80}$/.test(String(key).trim())) return Promise.resolve('That doesn’t look like an Adobe Fonts API token. Copy the whole token from your Adobe Fonts token page and paste it again.');
    db.studio.adobe = { state: 'checking', acceptedToo: db.studio.adobe?.acceptedToo ?? null, families: {}, connectedAt: now() }; emit();
    setTimeout(() => {
      const fams = {}; for (const c of db.copies) for (const f of c.fonts || []) if (f.holder === 'platform') for (const x of f.faces || [{ family: f.id }]) fams[x.family] = /unnamed/.test(x.family) ? null : /omnes/i.test(x.family) && /free/.test(key) ? { id: 'demo', css: null, plan: false } : { id: 'demo', css: x.family + '-1' };
      Object.assign(db.studio.adobe, { state: 'ok', families: fams }); emit();
    }, 1500);
    return Promise.resolve(null);
  },
  disconnectAdobe() { if (db.studio.adobe) db.studio.adobe.state = 'disconnected'; emit(); },
  // The demo's quick check at submit: these test sites load Adobe fonts from Squarespace's menu.
  adobeCheck(id) { const c = this.copy(id); return new Promise((ok) => setTimeout(() => ok(!!c && ['xanadu.nyc', 'hello-world-kosa.squarespace.com'].includes(new URL(c.url).hostname.replace(/^www\./, ''))), 900)); },
  setAdobeAcceptedToo(yes) { if (db.studio.adobe) db.studio.adobe.acceptedToo = yes; emit(); },
  setFont(id, fid, decision) {
    const c = this.copy(id), f = c.fonts.find((x) => x.id === fid);
    f.decision = decision; if (decision === 'lookalike') f.covered = null;
    (c.fontLog ||= []).push({ font: f.name, decision, by: db.person.email, at: now() }); emit();
  },
  // The real check reads the file's name table and compares letter widths with the original; the demo goes by the file
  // name, so a file named after a different font is turned down the same way.
  certifyFont(id, cert) { const c = this.copy(id); (c.fontLog ||= []).push({ ...cert, by: db.person.email, at: now() }); },
  uploadFont(id, fid, file) {
    const c = this.copy(id), f = c.fonts.find((x) => x.id === fid);
    if (!FONT_FILE.test(file.name)) return 'That isn’t a font file. Upload a .woff2, .woff, .otf or .ttf file.';
    if (!squash(file.name).includes(squash(f.name.split(' ').sort((a, b) => b.length - a.length)[0]))) return `That file looks like a different font, so we kept what’s there. Upload a file of ${f.name}.`;
    const saved = { id: squash(f.name), name: f.name, file: file.name, at: now() };
    db.studio.fonts = [...this.studioFonts().filter((x) => x.id !== saved.id), saved];
    Object.assign(f, { decision: 'upload', file: file.name, uploadedAt: saved.at, covered: null });
    (c.fontLog ||= []).push({ font: f.name, decision: 'upload', file: file.name, by: db.person.email, at: now() }); emit(); return null;
  },
  // Accepting goes live if the plan has room, and otherwise starts archived (approve_copy in schema-review-flow.sql).
  approve(id, fontCert) { const c = this.copy(id); if (fontCert) (c.fontLog ||= []).push({ ...fontCert, by: db.person.email, at: now() }); c.status = this.liveCount() < this.plan().copies ? 'ready' : 'archived'; c.live = c.versions.at(-1).v; c.findings = []; c.pins = c.pins.filter((p) => (p.kind !== 'issue' || p.meta?.report) && p.kind !== 'finding'); emit(); },
  // The quick address check (store-supabase.js checkPage): the demo can only make its five test sites.
  checkPage(url) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return 'That doesn’t look like a web address.'; }
    const bare = (h) => h.replace(/^www\./, '');
    return SEED_COPIES.some((x) => bare(new URL(x.url).hostname) === bare(u.hostname)) ? null : /notcovered/.test(u.hostname) ? 'We can’t preserve this site yet. We’ll let you know when we’ve expanded coverage to this site.' : 'This demo can only preserve its five test sites: minaab.com, breathpod.com, designforward.live, xanadu.nyc and hello-world-kosa.squarespace.com.';
  },
  // The page picker (schema-inner-pages.sql): off in the demo unless ?pages, which offers a few sample pages.
  pageLimit() { return typeof location !== 'undefined' && /[?&]pages\b/.test(location.search) ? 3 : 0; },
  sitePages(url) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return Promise.resolve([]); }
    const pg = (p, menu, group) => ({ url: `${u.origin}/${p}`, path: p, name: (p.split('/').pop().replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())), menu, ...(group ? { group } : {}) });
    return Promise.resolve([pg('about', true), pg('work', true), pg('contact', true), pg('journal'), ...['spring-show', 'studio-visit', 'new-prints'].map((x) => pg('journal/' + x, false, 'journal')), ...['blue-mug', 'tall-vase'].map((x) => pg('shop/p/' + x, false, 'shop'))]);
  },
  // A new Preserve, simulated (run, above).
  create(url, pages = []) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return { error: 'That doesn’t look like a web address.' }; }
    if (this.inUse() >= this.plan().copies) return { error: `Your ${this.plan().name} plan’s Preserves are all in use. Archive one or upgrade your plan to make another.` };
    const bare = (h) => h.replace(/^www\./, '');
    const known = SEED_COPIES.find((s) => bare(new URL(s.url).hostname) === bare(u.hostname));  // the hint says "xanadu.nyc"; the seed is www.xanadu.nyc
    const id = known ? known.id : Math.random().toString(36).slice(2, 10);
    let name = (known?.name || u.hostname.replace(/^www\./, '').split('.')[0]).replace(/[^a-z0-9]+/g, '-');
    while (db.copies.some((c) => c.name === name && c.status !== 'deleted')) name += '-2';
    const c = { id, name, title: known?.title || u.hostname.replace(/^www\./, ''), url: u.href, ...(pages.length ? { chosenPages: pages } : {}), status: 'processing', created: now(), notes: [], pins: [], versions: [], live: null, simulated: !known };
    db.copies.unshift(c); emit();
    // The real steps (runner.mjs), each as long as its median, at a minute a second: about 23 seconds in all.
    run(c, 1, () => {
      if (!known) { c.status = 'failed'; c.failKind = 'ours'; c.message = ''; }
      else { c.status = 'review'; c.versions.push({ v: 1, at: now() }); c.findings = known.findings || []; c.notes = known.notes; }
      emit();
    });
    return { id };
  },
  // A refinement round, guided by the user's pinned notes (at least one new since the last round); up to 20 per copy.
  MAX_ROUNDS: 20,
  requestManualReview(id) { this.copy(id).manualReviewAt = now(); emit(); },
  refine(id) {
    const c = this.copy(id); c.status = 'processing'; c.refineFailed = false; c.rounds = (c.rounds || 0) + 1; c.lastRoundAt = now();
    // The demo can't compare with the live site: the oldest open pin stays "still different", the rest "look fixed".
    const judge = () => c.pins.filter((p) => p.kind === 'issue' && !p.meta?.report).forEach((p, i) => { p.meta = { ...p.meta, round_result: i === 0 ? 'still-different' : 'looks-fixed', round_version: c.versions.length + 1 }; });
    // Suspected issues marked "Fix issue": the first is found again (its answer carries), the rest are gone and are
    // listed under Appear fixed (store-supabase.js pastFindings).
    run(c, c.rounds + 1, () => {
      judge();
      const v = c.versions.length, olds = c.pins.filter((p) => p.kind === 'finding'), fixes = olds.filter((p) => p.meta?.verdict === 'fix');
      c.pastFindings = olds.map((p) => ({ ...p, version: v, meta: { ...p.meta } }));
      c.pins = c.pins.filter((p) => p.kind !== 'finding').concat(fixes.slice(0, 1).map((p) => ({ ...p, id: Math.random().toString(36).slice(2, 10), meta: { code: p.meta.code, verdict: 'fix', carried: true } })));
      c.status = 'review'; c.findings = []; c.versions.push({ v: v + 1, at: now(), from: 'refinement' }); emit();
    });
  },
};

// What the demo brand reader "finds" (the shape of harness/brand-audit.mjs's answer).
function DEMO_AUDIT(url) {
  return {
    ok: true, url, title: 'Field & Ferro Studio',
    // The demo studio's icon: a small round mark, as a data address since the demo reaches no site.
    icons: [{ rel: 'icon', href: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#c4622d"/><path d="M10 22V10h12v3h-8v2h6v3h-6v4z" fill="#fff"/></svg>'), sizes: '32x32', type: 'image/svg+xml' }, { rel: 'og:image', href: 'https://example.com/share.jpg' }],
    colors: {
      backgrounds: [{ color: '#f2ede3', share: 0.62 }, { color: '#ffffff', share: 0.21 }, { color: '#2f3b33', share: 0.12 }, { color: '#d9cfbf', share: 0.05 }],
      texts: [{ color: '#2f3b33', share: 0.7 }, { color: '#6b675f', share: 0.2 }, { color: '#ffffff', share: 0.1 }],
      accents: [{ color: '#c4622d', share: 0.5 }, { color: '#2f3b33', share: 0.3 }, { color: '#d9cfbf', share: 0.2 }],
      buttons: [{ bg: '#c4622d', ink: '#ffffff', radius: 4, height: 44, words: 'Start a project' }],
    },
    fonts: {
      heading: [{ family: 'Fraunces', source: 'free?' }], body: [{ family: 'Founders Grotesk', source: 'site' }], button: { family: 'Founders Grotesk' },
      // An address with "adobe" in it finds a heading font from Adobe Fonts instead.
      // One with "helvetica" in it is set in fonts that come with the computer (Armin's site, 2026-12-21).
      brand: /helvetica/.test(url) ? { heading: { family: 'Helvetica Neue', kind: 'system', google: false, faces: [] }, body: { family: 'Georgia', kind: 'system', google: false, faces: [] } } : {
        heading: /adobe/.test(url) ? { family: 'freight-display-pro', kind: 'adobe', google: false, faces: [], substitute: 'Playfair Display', class: 'serif' } : { family: 'Fraunces', kind: 'free', google: true, faces: [] },
        body: { family: 'Founders Grotesk', kind: 'upload', google: false, substitute: 'Hanken Grotesk', class: 'sans',
          faces: [{ weight: '400', style: 'normal', urls: [`${url.replace(/\/$/, '')}/fonts/founders-regular.woff2`] }, { weight: '700', style: 'normal', urls: [`${url.replace(/\/$/, '')}/fonts/founders-bold.woff2`] }] },
      },
    },
    shape: 'rounded',
    guess: { panel: '#f2ede3', ink: '#2f3b33', accent: '#c4622d', onAccent: '#ffffff', shape: 'rounded' },
  };
}
