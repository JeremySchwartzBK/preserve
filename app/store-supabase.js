// Real data store: Supabase sign-in and database, with the same API as store-local.js so the screens don't change.
// Reads go straight to tables (row-level rules limit them to the person's studio); every change goes through a
// database function (schema-actions.sql), which enforces plan limits, refinement rounds, and who may approve.
import { shell } from './embed-frame.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { PLANS } from './store-local.js';
import { SUPABASE_URL, SUPABASE_KEY, VIEW, HOST, TURNSTILE_SITEKEY, TERMS_VERSION } from './config.js';
import { source } from './track.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce' } });
let sourceSentFor = null;
// Tracking never gets in the way: no waiting on it, and a failure is ignored.
const track = (fn, args) => { sb.rpc(fn, args).then(() => {}, () => {}); };
// Address problems: the person can fix these by giving another address (runner.mjs FAILED, platform/host/src/alerts.js).
const ADDRESS_CODES = ['page-unreachable', 'password-protected'];
const UNSUPPORTED_CODES = ['not-supported', 'not-squarespace'];  // a site on a platform we don't cover yet
const ERRORS = { 'not-a-font': 'That isn’t a font file. Upload a .woff2, .woff, .otf or .ttf file.', 'font-too-big': 'That file is too big for a web font. Upload one under 5 MB.', 'not-in-review': 'This Preserve has been accepted or is being refined, so that can’t change now.', 'plan-limit': null, 'daily-limit': null, 'too-many-pins': 'This Preserve has reached its limit of 300 notes.', 'note-too-long': 'That note is too long. Keep it under 2,000 characters.', 'too-many-fonts': 'Your studio has uploaded 30 font files in the last 24 hours. You can upload more tomorrow.', 'bad-url': 'That doesn’t look like a web address.', 'name-taken': 'That name is taken in your studio.', 'bad-name': 'Use letters and numbers.', 'no-new-notes': 'Flag at least one new issue first.', 'refine-cap': 'This Preserve has had all 20 refinement rounds.', 'not-an-adobe-key': 'That doesn’t look like an Adobe Fonts API token. Copy the whole token from your Adobe Fonts token page and paste it again.', 'not-connected': 'Connect your Adobe Fonts account first.', 'with-our-team': 'Our team is working on this Preserve. We’ll email you with an update.', 'payment-needed': 'This Preserve needs paying for first. Reload the page to see its price.', 'offer-ended': 'The 14 days to accept this Preserve have ended.', 'nothing-not-fixed': 'Mark the issues that aren’t fixed first.', 'already-drafted': 'A Tour has already been generated for this Preserve.', 'not-a-pdf': 'That file isn’t a PDF.', 'file-too-big': 'That file is too big. Upload one under 5 MB.', 'file-too-long': 'That file is too long. Keep it under 30,000 characters.', 'empty-file': 'That file is empty.', 'not-ready': 'This Preserve changed in another tab or window, so that can’t be done now. The page now shows where it stands.', 'page-limit': 'Your plan doesn’t include that many extra pages.', 'bad-page': 'One of those pages can’t be preserved. Pick pages from the same site.', 'not-signed-in': 'You’ve been signed out. Sign in again to carry on.', 'bad-color': 'Pick each color again: one of them isn’t a color we can use.', 'bad-shape': 'Pick a button shape.', 'busy': 'We’re still studying your site. Give it a few more seconds.', 'too-many': 'You’ve imported from sites 30 times today. Try again tomorrow, or pick your colors by hand.', 'no-link': 'Add the link the Tour CTA opens.', 'no-brand': 'Pick your brand colors first.', 'adobe-not-connected': 'Connect Adobe Fonts first to use a font from Adobe, or pick another font.', 'font-rights': 'Confirm you have the rights to use your own font on the web, or pick another font.', 'bad-font': 'One of the fonts can’t be used. Pick it again, or pick another font.', 'pages-being-made': 'Your new pages are still being made. You can accept once they’re ready.', 'unpaid-limit': 'You have three other Preserves waiting to be accepted. Accept or delete one of them first, then add pages here.', 'accepted': 'This Preserve has been accepted, so pages can’t be added to it.' };

let fontsOn = false, drafts = new Map(), draftsOn = false, voice = null, brand = null, brandOn = false, iconOn = false, embedDef = null, embedOn = false, studioCta = null, studioCtaOn = false, audit = null, auditOn = false;
let prices = null;   // schema-payments.sql's price_list(): null until that's in the database
let me = null, studio = null, copies = [], queue = null, notes = [], studioFonts = [], ready = false, timer = null, adobeConn = null;
// Each refresh gets a number, and only the newest one may change what the screens show. Refreshes overlap (a save, the
// 5-second check while a Preserve is being made, the sign-in check when the tab comes back into view), and an older,
// slower one used to land last and put back the list from before a save: saved Talent vanished, then came back on the
// next refresh (Jeremy, Coulson PC, 2026-11-30).
let latest = 0;
let signedInAs = null;   // who the data on screen belongs to
// Font files uploaded in this browser, kept as data: addresses so the preview shows them while the file is checked.
const justUploaded = {};
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());
// What a start with just an email can be refused for (start_by_email, schema-email-start.sql), as people read it.
const START_ERRORS = {
  'bad-email': 'That doesn’t look like an email address.',
  'bot-check': 'We couldn’t confirm you’re not a bot. Refresh the page and try again.',
  'starts-paused': 'We’ve paused new Preserves for a little while. Try again later, or sign in to your account.',
  'busy-today': 'We’ve had a lot of new Preserves today. Try again tomorrow, or sign in to your account.',
  'email-limit': 'This email address has started three Preserves today. Try again tomorrow, or sign in to your account.',
  'email-busy': 'A Preserve for this email address is already being made. We’ll email you when it’s ready, and you can start another then.',
  'ip-limit': 'Several Preserves have been started from here today. Try again tomorrow, or sign in to your account.',
  'site-limit': 'This site has had several Preserves started today. Try again tomorrow.',
  'daily-limit': 'This account has made its limit of new Preserves for today. You can make more tomorrow.',
  'plan-limit': 'This account’s Live Preserves are all in use. Sign in to archive one or upgrade.',
  'already-sent': 'We’ve already sent the email, so the address can’t change now.',
  'too-many': 'The address has been changed too many times.',
};
const AUDIT_COLS = 'url,state,result,error,requested_at,finished_at';
const auditOf = (r) => ({ url: r.url, state: r.state, result: r.result, error: r.error, at: r.requested_at, done: r.finished_at });
const PAY_ERRORS = { 'not-signed-in': 'You’ve been signed out. Sign in again to carry on.', 'not-ready': 'This Preserve changed in another tab or window. The page now shows where it stands.', 'with-our-team': 'Our team is working on this Preserve. We’ll email you with an update.', 'too-late': 'The time to unaccept this Preserve has passed.', 'already-unaccepted': 'This Preserve has already been unaccepted.', 'not-paid': 'This Preserve wasn’t paid for, so there’s nothing to unaccept.', 'nothing-to-pay': null, 'offer-ended': 'The 14 days to accept this Preserve have ended.', 'not-paying': 'Payments aren’t open yet. Try again later.' };
const say = (e) => { const m = e?.message || String(e); return ERRORS[m] ?? (m === 'daily-limit' ? `Your studio has made ${studio?.daily_limit ?? 20} new Preserves in the last 24 hours, which is the limit. You can make more tomorrow. Refinements aren’t counted.` : m === 'plan-limit' ? `Your ${planOf().name} plan’s Live Preserves are all in use. Archive a Live Preserve or upgrade your plan first.` : unsaid(m)); };
// Anything without a sentence of its own: a database code ("not-allowed") or a network failure never shows as it is
// (product QA, 2026-12-09).
const unsaid = (m) => (/fetch|network|load failed/i.test(m) ? 'We couldn’t reach Preserve. Check your connection and try again.'
  : /^[a-z]+(-[a-z]+)*$/.test(m) || !m ? 'Something went wrong. Refresh the page and try again.' : m);
// The plan's name and price come from the plan list; the copy allowance is whatever the database says (it can be raised per studio).
const planOf = () => { const p = PLANS.find((x) => x.id === studio?.plan) || (studio?.plan === 'unlimited' ? { id: 'unlimited', name: 'Unlimited', price: 0, blurb: 'Set by the Preserve team.' } : PLANS[0]); return { ...p, copies: studio?.copy_limit ?? p.copies }; };

async function refresh() {
  const run = ++latest;
  const { data: { session } } = await sb.auth.getSession();
  if (run !== latest) return;
  if (!session) { signedInAs = null; me = null; studio = null; copies = []; ready = true; emit(); return; }
  const uid = session.user.id;
  signedInAs = uid;
  // Where this studio came from (track.js, schema-tracking.sql): kept once by the database, so once a page load is plenty.
  if (sourceSentFor !== uid) { sourceSentFor = uid; const src = source(); if (src) sb.rpc('record_source', { src }).then(() => {}, () => {}); }
  const [{ data: person }, { data: st }, { data: cs }, { data: nt }, { data: sf }, { data: ad }, td, { data: sv }, bq, scq, baq, bfq, biq, beq, pl] = await Promise.all([
    sb.from('person').select('*').eq('id', uid).maybeSingle(),
    sb.from('studio').select('*').limit(1).maybeSingle(),
    sb.from('copy').select('*, copy_name(name,is_current,created_at), copy_version(version,verdict,findings,notes,fonts,created_at,pages), copy_job(attempt,state,step,error,queued_at,started_at,finished_at,pages_left_out), copy_pin(*), copy_font(*), copy_page(page_id,path,source_url,title,sort,created_at,left_out_at,waiting)').order('created_at', { ascending: false }),
    sb.from('notification').select('*').order('created_at', { ascending: false }).limit(30),
    sb.from('studio_font').select('id,font_key,name,file_name,asset,state,problem,created_at').order('created_at', { ascending: false }),
    // The Adobe Fonts connection (schema-adobe.sql): whether it works, never the key.
    sb.from('studio_adobe').select('state,accepted_too,families,connected_at,checked_at').maybeSingle(),
    // AI-written Tour drafts (schema-tour-draft.sql). Asked for on its own, so the app works before that table exists:
    // until then the Tour tab doesn't offer a draft.
    sb.from('tour_draft').select('copy_id,state,error,requested_at'),
    // The studio's saved writing voice for AI-written Tours (schema-tour-draft.sql); its name and date only.
    sb.from('studio_voice').select('file_name,updated_at').maybeSingle(),
    // The studio's brand (schema-brand.sql). Asked for on its own, so the app works before that table exists: until
    // then Account settings doesn't offer it.
    sb.from('studio_brand').select('panel,ink,accent,on_accent,shape,applied').maybeSingle(),
    // The studio's Tour end button (schema-tour-button.sql), asked for on its own for the same reason.
    sb.from('studio_cta').select('label,url,applied').maybeSingle(),
    // The brand reader's latest answer (schema-brand-audit.sql), on its own for the same reason.
    sb.from('brand_audit').select(AUDIT_COLS).maybeSingle(),
    // The brand's fonts (schema-brand-fonts.sql), on their own for the same reason.
    sb.from('studio_brand').select('fonts').maybeSingle(),
    // The brand's icon for the Tour pill (schema-brand-icon.sql), on its own for the same reason.
    sb.from('studio_brand').select('icon').maybeSingle(),
    // The studio's default embed frame (schema-embed-default.sql), on its own for the same reason.
    sb.from('studio_embed').select('kind,color,corners').maybeSingle(),
    // What Accept costs (schema-payments.sql), on its own for the same reason: until then Accept is free, as before.
    sb.rpc('price_list'),
  ]);
  if (run !== latest) return;
  adobeConn = ad && ad.state !== 'disconnected' ? { state: ad.state, acceptedToo: ad.accepted_too, families: ad.families || {}, connectedAt: ad.connected_at } : null;
  studioFonts = sf || [];
  me = person ? { email: person.email, name: person.name } : { email: session.user.email };
  studio = st;
  notes = (nt || []).map((n) => ({ at: n.created_at, copy: n.copy_id, text: n.body, read: !!n.read_at, id: n.id }));
  draftsOn = !td.error;
  voice = sv ? { name: sv.file_name, at: sv.updated_at } : null;
  brandOn = !bq.error;
  studioCtaOn = !scq.error; studioCta = scq.data ? { label: scq.data.label, url: scq.data.url, applied: scq.data.applied || null } : null;
  auditOn = !baq.error; audit = baq.data ? auditOf(baq.data) : null;
  brand = bq.data ? { panel: bq.data.panel, ink: bq.data.ink, accent: bq.data.accent, onAccent: bq.data.on_accent, shape: bq.data.shape, fonts: bfq.data?.fonts || {}, icon: biq.data?.icon || null, applied: bq.data.applied || null } : null;
  fontsOn = !bfq.error; iconOn = !biq.error;
  embedOn = !beq.error; embedDef = beq.data ? { kind: beq.data.kind, color: beq.data.color, corners: beq.data.corners } : null;
  drafts = new Map((td.data || []).map((d) => [d.copy_id, { state: d.state, error: d.error, at: d.requested_at }]));
  prices = pl.error ? null : pl.data;
  // An unaccepted Preserve leaves the Dashboard for good (schema-payments.sql); its files are kept, unseen.
  const next = (cs || []).filter((r) => !r.unaccepted_at).map(shape);
  // How many Preserves are ahead in line (schema-queue.sql), for the time estimate on pending cards. Until that function
  // is in the database the estimate leaves the line out.
  queue = null;
  for (const c of next.filter((x) => x.status === 'processing' && x.job?.state === 'queued')) {
    const { data, error } = await sb.rpc('copy_queue', { cid: c.id });
    if (error) break;
    if (data) c.queue = { ahead: data.ahead ?? 0, working: data.working ?? 0, slots: data.slots ?? 2 };
  }
  if (run !== latest) return;
  copies = next;
  ready = true;
  emit();
  clearTimeout(timer);
  // Keep looking while a Preserve is being made or an uploaded font is being checked.
  if (copies.some((c) => c.status === 'processing' || c.pages?.some((g) => g.waiting) || ['queued', 'working'].includes(c.tourDraft?.state)) || studioFonts.some((f) => f.state === 'checking') || adobeConn?.state === 'checking') timer = setTimeout(refresh, 5000);
}

function shape(r) {
  const names = (r.copy_name || []).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const versions = (r.copy_version || []).sort((a, b) => a.version - b.version);
  // Pages added during review are made by jobs of their own (attempt 0, schema-add-pages.sql): not a round, and not the
  // job the dashboard follows.
  const jobs = (r.copy_job || []).filter((j) => j.attempt > 0).sort((a, b) => a.attempt - b.attempt);
  const job = jobs.at(-1);
  const pageJobs = (r.copy_job || []).filter((j) => j.attempt === 0).sort((a, b) => (a.queued_at || '').localeCompare(b.queued_at || ''));
  const last = versions.at(-1);
  const shown = r.status === 'review' ? last : versions.find((v) => v.version === r.live_version) || last;
  const inShown = (pid) => !shown?.pages?.length || shown.pages.some((p) => p.page_id === pid);
  const host = new URL(r.source_url).hostname.replace(/^www\./, '');
  return {
    id: r.id, url: r.source_url, title: r.title || host, status: r.status, created: r.created_at, live: r.live_version,
    tourStart: r.tour_start || {},
    tourDraft: drafts.get(r.id) || null,
    name: names.find((n) => n.is_current)?.name || r.id, oldNames: names.filter((n) => !n.is_current).map((n) => n.name),
    versions: versions.map((v) => ({ v: v.version, at: v.created_at })),
    findings: r.status === 'review' ? (last?.findings || []).map((f) => (typeof f === 'string' ? { text: f } : f)) : [],
    notes: (last?.notes || []).map((f) => f.text || f),
    // The pages captured (schema-pages-captures.sql): the home page first, then the chosen inner pages in their order.
    // A page left out in review (schema-inner-pages.sql) stays listed, marked, until Accept. Only pages in the version
    // on show are listed: one the capture couldn't copy, or one left out before a refinement, isn't in it.
    // Pages added during review and still being made come last, marked waiting, until a version has them.
    pages: (r.copy_page || []).filter((p) => (inShown(p.page_id) || (p.waiting && r.status === 'review')) && !(r.status !== 'review' && p.left_out_at)).sort((a, b) => !!a.path - !!b.path || !!a.waiting - !!b.waiting || a.sort - b.sort || a.created_at.localeCompare(b.created_at))
      .map((p) => ({ id: p.page_id, path: p.path, title: p.title || '', url: p.source_url, leftOut: !!p.left_out_at, ...(p.waiting && !inShown(p.page_id) ? { waiting: true } : {}) })),
    // The latest job making added pages: when it started, and the pages it couldn't make (left out, with why).
    pagesJob: pageJobs.length ? (({ state, queued_at, started_at, finished_at, pages_left_out }) => ({ state, queuedAt: queued_at, startedAt: started_at, finishedAt: finished_at, dropped: pages_left_out || [] }))(pageJobs.at(-1)) : null,
    pins: (r.copy_pin || []).filter((p) => !p.resolved_at && (p.kind !== 'finding' || r.status === 'review')).sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at)).map((p) => ({ id: p.id, kind: p.kind, body: p.body, blockId: p.block_id, x: p.x, y: p.y, layout: p.layout, label: p.meta?.label, meta: p.meta || {}, at: p.created_at, pageId: p.page_id, sort: p.sort })),
    // Last round's suspected issues, closed when the refinement finished. Review after a refinement (app.js refinedOf)
    // lists the ones marked "Fix issue" that the check no longer finds, under Appear fixed.
    pastFindings: r.status === 'review' ? (r.copy_pin || []).filter((p) => p.resolved_at && p.kind === 'finding').map((p) => ({ id: p.id, kind: p.kind, body: p.body, blockId: p.block_id, x: p.x, y: p.y, layout: p.layout, meta: p.meta || {}, at: p.created_at, version: p.version, pageId: p.page_id })) : [],
    // The job being made now (or the last one), for the progress bar and time estimate on the dashboard (app.js eta).
    job: job ? { state: job.state, step: job.step, attempt: job.attempt, tries: 0, queuedAt: job.queued_at, startedAt: job.started_at } : null,
    rounds: Math.max(0, jobs.length - 1), // When the last round that went through started. A failed or cancelled job doesn't count, so pins sent with it are
    // still waiting and the Refine button stays (Xanadu, 2026-11-24).
    lastRoundAt: jobs.filter((j) => j.state !== 'failed').map((j) => j.queued_at).sort().at(-1) || null,
    message: r.status === 'failed' ? (job?.error || null) : null,
    // Why it failed: a site we don't cover yet, an address the person can change, or something on our side.
    failKind: r.status === 'failed' ? (UNSUPPORTED_CODES.includes(job?.code) || /^(This page isn’t on|We can’t preserve this site yet)/.test(job?.error || '') ? 'unsupported' : ADDRESS_CODES.includes(job?.code) || /^(We couldn’t open this page|This page is password)/.test(job?.error || '') ? 'address' : 'ours') : null,
    // The latest refinement didn't finish: the earlier version is still the one in review.
    // Request Manual Review (schema-refined-review.sql): our team has it; Accept and Refine wait.
    manualReviewAt: r.status === 'review' ? r.manual_review_at || null : null,
    // How it was paid for (schema-payments.sql): card or balance can be unaccepted for a day after Accept.
    paidWith: r.paid_with || null, acceptedAt: r.accepted_at || null, acceptBy: r.accept_by || null, pagesLateAt: r.pages_late_at || null,
    refineFailed: r.status === 'review' && job?.state === 'failed' && job.attempt > 1,
    fonts: r.status === 'review' || last?.fonts?.length ? fontsOf(r, last) : null,
    // The Terms of Use agreed to when it started (schema-terms.sql): its fonts are covered by them, not asked one by one.
    terms: r.terms_version || null,
  };
}

// The review's Fonts rows (schema-fonts.sql) in the shape the screens use (store-local.js SEED_FONTS): the version's
// fonts, the person's choice for each, and their studio's uploads. A font with no choice yet is covered by an upload
// of the same font that passed its check.
function fontsOf(r, last) {
  const rows = last?.fonts || [];
  if (!rows.length) return null;
  return rows.map((f) => {
    const ch = (r.copy_font || []).find((x) => x.font_id === f.id);
    const up = ch?.decision === 'upload' ? studioFonts.find((x) => x.id === ch.studio_font_id) : null;
    const cover = !ch ? studioFonts.find((x) => x.font_key === f.id && x.state === 'ok') : null;
    return {
      ...f, sample: f.sample ? `${VIEW}/c/${r.id}/${f.sample}` : null, fox: f.fox ? { ...f.fox, file: `${VIEW}/c/${r.id}/${f.fox.file}` } : null,
      decision: up && up.state === 'rejected' ? null : ch?.decision || null,
      file: up?.file_name, uploadedAt: up?.created_at, checking: up?.state === 'checking', problem: up?.state === 'rejected' ? up.problem : null,
      covered: cover?.id || null, studioFont: (up && up.state !== 'rejected' ? up : cover) || null,
    };
  });
}

// A refusal because the Preserve moved on (refined or accepted in another tab or window) also brings the page up to
// date, so it shows where the Preserve stands instead of the old buttons (product QA, 2026-12-09).
const quiet = async (fn, args) => { const { error } = await sb.rpc(fn, args); if (error) throw error; };
const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) { if (/not-ready|not-in-review/.test(error.message || '')) await refresh(); throw error; } await refresh(); return data; };
const act = (fn, args) => rpc(fn, args).catch((e) => alert(say(e)));

// Coming back to the app's tab makes the sign-in library say SIGNED_IN again for the same person. That used to reload
// everything and redraw the screen, wiping whatever was typed and not yet saved: the Tour's button text and link were
// lost when a designer went to another tab to copy their contact page's address (Kerstin's user test, 2026-12-14).
// Only a change of who is signed in reloads now.
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'TOKEN_REFRESHED') return;
  if (ev === 'SIGNED_IN' && ready && me && session?.user?.id && session.user.id === signedInAs) return;
  refresh();
});

export const store = {
  real: true,
  view: VIEW,
  ready: () => ready,
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  reset() { refresh(); },
  me: () => me,
  // Sign-in: email link or Google. Both send the person back here; the first sign-in creates their studio.
  async signIn(email) { const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + '/' } }); return error ? say(error) : null; },
  async signInGoogle() { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } }); return error ? say(error) : null; },
  async signOut() { await sb.auth.signOut(); },
  studio: () => studio,
  plan: planOf,
  // Paying for Preserves (schema-payments.sql, platform/host/src/payments.js). on: Accept asks for payment.
  pay() {
    const on = !!prices?.pay && studio?.plan !== 'unlimited';
    return { on, home: prices?.home_cents ?? 0, page: prices?.page_cents ?? 0, firstFree: !!prices?.first_pages_free, packs: prices?.packs || [],
      hours: prices?.unaccept_hours ?? 24, left: studio?.preserves_left ?? 0, gifts: studio?.gift_preserves_left ?? 0 };
  },
  // What Accept costs for this Preserve, in cents: the same sum as accept_quote in the database.
  acceptPrice(c) {
    const p = this.pay(), pages = (c.pages || []).filter((g) => g.path && !g.leftOut).length;
    const paidBefore = copies.some((x) => x.paidWith === 'card' || x.paidWith === 'balance');
    if (p.gifts > 0) return { pages, free: pages, home: 0, pagesCents: 0, total: 0, fromBalance: false, fromGift: true };
    const free = p.firstFree && !paidBefore ? pages : 0, fromBalance = p.left > 0;
    return { pages, free, home: fromBalance ? 0 : p.home, pagesCents: (pages - free) * p.page, total: (fromBalance ? 0 : p.home) + (pages - free) * p.page, fromBalance };
  },
  // Opens Stripe's checkout page for accepting this Preserve (or, with no id, for buying a pack). Answers an error in
  // words, or goes to Stripe.
  async checkout(id, pack = 0) {
    const { data: { session } } = await sb.auth.getSession();
    const c = id ? copies.find((x) => x.id === id) : null;
    try {
      const r = await fetch(`${HOST}/checkout`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ copy: id || null, version: c?.versions.at(-1)?.v ?? null, pack }), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (j.url) { location.href = j.url; return null; }
      if (j.error === 'not-ready') await refresh();
      return PAY_ERRORS[j.error] || 'We couldn’t open the payment page. Try again in a minute.';
    } catch { return 'We couldn’t open the payment page. Check your connection and try again.'; }
  },
  async unaccept(id) {
    const { data: { session } } = await sb.auth.getSession();
    try {
      const r = await fetch(`${HOST}/unaccept`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ copy: id }), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      await refresh();
      return j.error ? { error: PAY_ERRORS[j.error] || 'That didn’t work. Try again in a minute.' } : { refund: j.refund_cents || 0, back: j.back || 0 };
    } catch { return { error: 'That didn’t work. Check your connection and try again.' }; }
  },
  // Waits for Stripe's notice after coming back from its page: true once this Preserve is accepted.
  async waitPaid(id, ms = 30000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { await refresh(); const c = copies.find((x) => x.id === id); if (c && c.status !== 'review') return true; await new Promise((r) => setTimeout(r, 2000)); }
    return false;
  },
  setPlan() { alert('Plan changes go through Stripe checkout, which isn’t connected yet.'); },
  copies: () => copies,
  copy: (id) => copies.find((c) => c.id === id),
  liveCount: () => copies.filter((c) => ['ready', 'paused'].includes(c.status)).length,
  link: (c) => `${VIEW}/${studio.slug}/${c.name}/`,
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
  rename(id, name) { return rpc('rename_copy', { cid: id, new_name: name }).then(() => null, say); },
  // AI-written Tour (schema-tour-draft.sql): once per Preserve. The box holds a case-study link or notes, or nothing.
  draftsOn: () => draftsOn,
  // extra: { useVoice, brief (text), briefPdf (base64), briefName }. Without extra, the older two-value ask.
  requestTourDraft: (id, source, extra) => rpc('request_tour_draft', { cid: id, src: source || '', ...(extra ? { use_voice: extra.useVoice !== false, brief: extra.brief || '', brief_name: extra.briefName || '', brief_pdf: extra.briefPdf || '' } : {}) }).then(() => null, say),
  voice: () => voice,
  // The studio's brand: its saved picks (autosaved as the owner picks) and, under applied, what visitors see (null =
  // the standard look; schema-brand-apply.sql). brandReady() is false until schema-brand.sql is applied.
  brandReady: () => brandOn,
  // The studio's Tour CTA: studioCta() is what Tours show (null when none is applied); studioCtaDraft() the saved text
  // and link. studioCtaReady() is false until schema-tour-button.sql is applied.
  studioCtaReady: () => studioCtaOn,
  studioCta: () => studioCta?.applied || null,
  studioCtaDraft: () => (studioCta ? { label: studioCta.label, url: studioCta.url } : null),
  // Saving as the owner types: no reload, so the form isn't redrawn under them.
  setStudioCta: (label, url) => quiet('set_studio_cta', { label_t: label || '', url_t: url || '' }).then(() => { studioCta = { applied: null, ...(studioCta || {}), label: (label || '').trim().slice(0, 24), url: (url || '').trim() }; return null; }, say),
  applyStudioCta: () => rpc('apply_studio_cta', {}).then(() => null, say),
  clearStudioCta: () => rpc('clear_studio_cta', {}).then(() => null, say),
  brand: () => brand,
  // The brand reader (schema-brand-audit.sql): ask for an address, then check on the answer every few seconds.
  brandAuditReady: () => auditOn,
  brandAudit: () => audit,
  // The page shows "Studying…" at once: until now it kept the old state for the first 2-second check, so the press
  // looked like it did nothing and the field went back to its old address (Jeremy, 2026-12-23).
  requestBrandAudit: (url) => rpc('request_brand_audit', { site: url || '' }).then(() => { audit = { ...(audit || {}), url: (url || '').trim(), state: 'queued', result: null, error: null, done: null }; return null; }, say),
  async checkBrandAudit() { const { data } = await sb.from('brand_audit').select(AUDIT_COLS).maybeSingle(); audit = data ? auditOf(data) : null; return audit; },
  brandFontsReady: () => fontsOn,
  brandIconReady: () => iconOn,
  // The studio's default embed frame: { kind, color ('brand' or a color), corners }, or null for ours.
  embedDefaultReady: () => embedOn,
  embedDefault: () => embedDef,
  setEmbedDefault: (f) => quiet('set_studio_embed', { kind_t: f.kind, color_t: f.color, corners_t: f.corners }).then(() => { embedDef = { kind: f.kind, color: f.color, corners: f.corners }; return null; }, say),
  setBrandIcon: (url) => quiet('set_studio_brand_icon', { url_t: url || '' }).then(() => { brand = { ...(brand || {}), icon: url || null }; return null; }, say),
  setBrandFonts: (f) => quiet('set_studio_brand_fonts', { heading: f.heading || null, body: f.body || null }).then(() => { brand = { applied: null, ...(brand || {}), fonts: Object.fromEntries(Object.entries({ heading: f.heading, body: f.body }).filter(([, v]) => v)) }; return null; }, say),
  setBrand: (b) => quiet('set_studio_brand', { turn_on: false, panel_c: b.panel, ink_c: b.ink, accent_c: b.accent, on_accent_c: b.onAccent, shape_c: b.shape }).then(() => { brand = { applied: null, fonts: {}, ...(brand || {}), panel: b.panel.toLowerCase(), ink: b.ink.toLowerCase(), accent: b.accent.toLowerCase(), onAccent: b.onAccent.toLowerCase(), shape: b.shape }; return null; }, say),
  // true: visitors see the saved picks; false: the standard look (the picks stay saved).
  applyBrand: (on) => rpc('apply_studio_brand', { use_brand: !!on }).then(() => null, say),
  setVoice: (name, text) => rpc('set_studio_voice', { fname: name, txt: text }).then(() => null, say),
  // Keeping a suggestion makes it a Tour stop (or the intro card); its words can be changed on the way.
  async keepPin(id, pid, f) {
    const { error } = await sb.from('copy_pin').update({ kind: 'tour', ...(f ? { body: f.body, meta: f.meta } : {}) }).eq('id', pid).eq('kind', 'tour-draft');
    if (error) alert(say(error)); await refresh(); return !error;
  },
  // stopsOnly: the Tour already has an intro card, so a suggested intro stays a suggestion (one intro per Tour).
  async keepAllPins(id, { stopsOnly } = {}) {
    let q = sb.from('copy_pin').update({ kind: 'tour' }).eq('copy_id', id).eq('kind', 'tour-draft');
    if (stopsOnly) q = q.not('block_id', 'is', null);
    const { error } = await q;
    if (error) alert(say(error)); await refresh(); return !error;
  },
  setPageLeftOut: (id, pid, out) => rpc('set_page_left_out', { cid: id, pid, left_out: !!out }).then(() => null, say),
  // Pages added during review (schema-add-pages.sql): answers an error in words, or null once they're on their way.
  addPages: (id, urls) => rpc('add_copy_pages', { cid: id, pages: urls }).then(() => null, say),
  setTourStart: (id, start) => rpc('set_tour_start', { cid: id, start }).then(() => null, say),
  setStatus: (id, status) => rpc('set_copy_status', { cid: id, new_status: status }).then(() => null, say),
  remove: (id) => act('delete_copy', { cid: id }),
  // Signed review link for the preview frame (schema-review-links.sql); null until private review links are switched on.
  // Opening a Preserve in review: a step in the funnel (schema-tracking.sql), counted once per Preserve.
  trackReview: (id) => track('track_step', { step: 'review', cid: id }),
  reviewToken: async (id) => { const { data } = await sb.rpc('review_link', { cid: id }); return data || null; },
  notifications: () => notes,
  adobe: () => adobeConn,
  connectAdobe: (key) => rpc('connect_adobe', { api_key: key }).then(() => null, say),
  disconnectAdobe: () => act('disconnect_adobe', {}),
  setAdobeAcceptedToo: (yes) => act('set_adobe_accepted_too', { yes }),
  // Right after "Create Preserve": does the page load Adobe fonts? true, false, or null when we can't tell in time.
  adobeCheck: (id) => fetch(`${HOST}/adobe-check?copy=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((j) => j.adobe ?? null, () => null),
  async markRead() { await sb.from('notification').update({ read_at: new Date().toISOString() }).is('read_at', null); refresh(); },
  async addPin(id, p) {
    const c = copies.find((x) => x.id === id);
    const { data, error } = await sb.from('copy_pin').insert({ copy_id: id, page_id: p.kind === 'credit' ? null : p.pageId ?? null, ...(Number.isInteger(p.sort) ? { sort: p.sort } : {}), kind: p.kind, body: p.body, block_id: p.blockId ?? null, x: p.x ?? null, y: p.y ?? null, layout: p.kind === 'issue' ? p.layout : null, version: c?.versions.at(-1)?.v, meta: { ...(p.meta || {}), label: p.label }, created_by: (await sb.auth.getUser()).data.user?.id }).select('id').maybeSingle();
    if (error) alert(say(error)); await refresh();
    return error ? null : (data?.id ?? null);
  },
  // f.blockId/x/y move a pin (a tour stop moved to a new spot).
  async updatePin(id, pid, f) {
    const row = { body: f.body, meta: f.meta, ...(f.blockId ? { block_id: f.blockId, x: f.x, y: f.y } : {}) };
    // An entry removed in another tab or window matches no row: say so, instead of a "Saved" for nothing (product QA,
    // 2026-12-09: a Talent role edited in a second tab showed Saved after the first tab had removed it).
    const { data, error } = await sb.from('copy_pin').update(row).eq('id', pid).select('id');
    const gone = !error && !data?.length;
    if (error) alert(say(error)); else if (gone) alert('This was removed in another tab or window. Reload the page to see the latest.');
    await refresh();
    return !error && !gone;
  },
  // A Tour across pages in a new order: each stop's place in the list (pids, first to last).
  async setPinOrder(id, pids) {
    const res = await Promise.all(pids.map((pid, i) => sb.from('copy_pin').update({ sort: i }).eq('id', pid).eq('copy_id', id)));
    const error = res.find((r) => r.error)?.error; if (error) alert(say(error)); await refresh(); return !error;
  },
  async removePin(id, pid) { await sb.from('copy_pin').delete().eq('id', pid); await refresh(); },
  // Fonts during review: each choice is recorded with who and when, and the viewer swaps the font in (no refinement).
  studioFonts: () => studioFonts.filter((f) => f.state === 'ok').map((f) => ({ id: f.id, name: f.name, file: f.file_name, at: f.created_at })),
  setFont: (id, fid, decision) => act('set_font_choice', { cid: id, fid, choice: decision }),
  // The rights line beside an upload, recorded with who and when (copy_font_log, schema-fonts.sql certify_fonts).
  certifyFont: (id, cert) => rpc('certify_fonts', { cid: id, cert }).catch(() => {}),
  async uploadFont(id, fid, file) {
    if (!/\.(woff2|woff|otf|ttf)$/i.test(file.name)) return 'That isn’t a font file. Upload a .woff2, .woff, .otf or .ttf file.';
    if (file.size > 5 * 1024 * 1024) return 'That file is too big for a web font. Upload one under 5 MB.';
    const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
    try { await rpc('upload_font', { cid: id, fid, fname: file.name, b64: url.split(',')[1] }); } catch (e) { return say(e); }
    justUploaded[fid] = url;
    return null;
  },
  // The font swaps for the review frame, the same as the viewer's (runner.mjs fontSwaps), so a choice shows at once.
  fontCss(c) {
    const face = (f, src) => `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-style:${f.style};font-display:swap;src:url(${src})}`;
    return (c.fonts || []).flatMap((f) => {
      const sf = f.studioFont;
      if (sf && (sf.state === 'ok' || justUploaded[f.id])) return (f.faces || []).map((x) => face(x, justUploaded[f.id] && sf.state !== 'ok' ? justUploaded[f.id] : `a/${sf.asset}`));
      if (f.decision === 'lookalike' && f.holder === 'user') return (f.faces || []).filter((x) => x.alt).map((x) => face(x, `a/${x.alt}`));
      return [];
    }).join('');
  },
  async approve(id, fontCert) {
    if (fontCert) { try { await rpc('certify_fonts', { cid: id, cert: fontCert }); } catch (e) { alert(say(e)); return; } }
    return act('approve_copy', { cid: id, ver: copies.find((c) => c.id === id).versions.at(-1).v });
  },
  // The quick address check before a Preserve is made (platform/host/src/page-check.js): is the page there, public, and
  // on Squarespace? Returns the problem in words, or null when it's fine or the check couldn't tell in time (the copy
  // itself checks again).
  async checkPage(url) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return 'That doesn’t look like a web address.'; }
    track('track_visit', { step: 'enter_url', src: source() || {}, page: 'app' });
    const { data: { session } } = await sb.auth.getSession();
    try {
      const r = await fetch(`${HOST}/page-check?url=${encodeURIComponent(u.href)}`, { headers: session ? { authorization: `Bearer ${session.access_token}` } : {}, signal: AbortSignal.timeout(12000) });
      if (!r.ok) return null;
      // The check answers a code and its sentence (platform/host/src/page-check.js); people see the sentence. The code
      // alone used to show ("page-unreachable") on New Preserve (product QA, 2026-12-09).
      const j = await r.json();
      return j.problem ? j.message || 'We couldn’t open this page. Check the address and that the site is public.' : null;
    } catch { return null; }
  },
  // How many more pages of the site a new Preserve may take (studio.page_limit, schema-inner-pages.sql): 0 until a plan
  // turns the page picker on.
  pageLimit: () => (me ? studio?.page_limit || 0 : 5),   // a guest gets the usual allowance (schema-inner-pages.sql)
  // The site's other pages, from its sitemap, menu pages first (platform/host/src/site-pages.js); [] when unknown.
  async sitePages(url) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return []; }
    const { data: { session } } = await sb.auth.getSession();
    try {
      const r = await fetch(`${HOST}/site-pages?url=${encodeURIComponent(u.href)}`, { headers: session ? { authorization: `Bearer ${session.access_token}` } : {}, signal: AbortSignal.timeout(15000) });
      return r.ok ? (await r.json()).pages || [] : [];
    } catch { return []; }
  },
  async create(url, pages = []) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return { error: 'That doesn’t look like a web address.' }; }
    try { return { id: await (pages.length ? rpc('request_copy_pages', { page_url: u.href, pages }) : rpc('request_copy', { page_url: u.href })) }; } catch (e) { return { error: say(e) }; }
  },
  refine: (id) => act('refine_copy', { cid: id }),
  // Starting with just an email (platform/host/src/email-start.js, schema-email-start.sql). Off until the bot check
  // has its key (config.js), so until then people sign in first as before.
  guestStart: !!TURNSTILE_SITEKEY,
  turnstileKey: TURNSTILE_SITEKEY,
  // The Terms of Use version the start screens ask people to agree to (config.js), or null while that is off.
  terms: () => TERMS_VERSION || null,
  async startByEmail(email, url, pages, turnstile) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { return { error: 'That doesn’t look like a web address.' }; }
    try {
      const r = await fetch(`${HOST}/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, url: u.href, pages, turnstile }), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (j.token) { const src = source(); if (src) track('record_source_for_start', { tok: j.token, src }); }
      return j.token ? { token: j.token } : { error: START_ERRORS[j.error] || say(j.error || 'failed') };
    } catch (e) { return { error: say(e) }; }
  },
  async startStatus(token) { const { data, error } = await sb.rpc('start_status', { tok: token }); return error ? { error: error.message } : data; },
  // The Adobe step on the waiting page (schema-email-start-adobe.sql): does the page use Adobe fonts, and save the key.
  startAdobe: (token) => fetch(`${HOST}/adobe-check?start=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((j) => j.adobe ?? null, () => null),
  async connectAdobeForStart(token, key) {
    const { error } = await sb.rpc('connect_adobe_for_start', { tok: token, api_key: key });
    if (!error) return null;
    if (error.message === 'not-an-adobe-key') return 'That doesn’t look like an Adobe Fonts API key. Copy the whole key and paste it again.';
    if (error.message === 'sign-in-first') return 'This email address already has an account. Connect Adobe Creative Cloud when you review your Preserve.';
    return ERRORS[error.message] || say(error);
  },
  async changeStartEmail(token, email) { const { error } = await sb.rpc('change_start_email', { tok: token, em: email }); return error ? (START_ERRORS[error.message] || say(error)) : null; },
  // The ready email's link: a fresh sign-in made at the moment it's opened. { copy } once signed in, or { expired, email }.
  async readyLink(token) {
    try {
      const r = await fetch(`${HOST}/ready-link`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (j.expired) return { expired: true, email: j.email };
      if (!j.token_hash) return { error: true };
      const { error } = await sb.auth.verifyOtp({ token_hash: j.token_hash, type: 'magiclink' });
      return error ? { error: true } : { copy: j.copy };
    } catch { return { error: true }; }
  },
  requestManualReview: (id) => act('request_manual_review', { cid: id }),
  MAX_ROUNDS: 20,
};
refresh();
