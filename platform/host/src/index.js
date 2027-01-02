// Starts and stops the copy runner container. v1 sleeps when idle to keep costs down (Jeremy, 2026-10-18):
//   - POST /wake (from the database when a copy job is queued or something visitors see changes) starts it at once;
//   - a once-a-minute check starts it if queued jobs or serving changes are waiting (in case a wake was missed);
//   - when more jobs are waiting than one runner takes at a time, the minute check starts more runners (scale.js), up to
//     RUNNERS_MAX; each goes back to sleep by itself when the queue is empty;
//   - GET /adobe-check?copy=<id> (from the app right after "Create Preserve") says whether the page loads Adobe fonts,
//     so the app can offer the Adobe Fonts connection at once (adobe-sniff.js);
//   - GET /site-pages?url=<address> (from the app's page picker, signed in) lists the site's other pages from its
//     sitemap, menu pages first (site-pages.js);
//   - GET /page-check?url=<address> (from the app on "Create Preserve", signed in) says at once whether the address
//     will work: the page is there, public and on Squarespace (page-check.js);
//   - POST /start and POST /ready-link: starting a Preserve with just an email, and the ready email's sign-in
//     (email-start.js); the minute check also sends the ready emails;
//   - POST /resend-webhook and /unsubscribe: email numbers and unsubscribes (email-track.js);
//   - POST /checkout, POST /stripe and POST /unaccept: paying for Preserves through Stripe (payments.js); the minute
//     check settles payments past their Unaccept window;
//   - when it has been quiet for sleepAfter, the container is asked whether it's still busy (its /health page) and is
//     stopped only if it isn't. On stop (SIGTERM) the runner hands any running job back to the queue.
import { Container } from '@cloudflare/containers';
import postgres from 'postgres';
import { WINDOW_MIN, readState, alertFor, alertsOn, sendAlert } from './alerts.js';
import { runnersMax, runnersNeeded } from './scale.js';
import { adobeCheck } from './adobe-sniff.js';
import { pageCheck, supabaseSignedIn } from './page-check.js';
import { sitePages } from './site-pages.js';
import { startByEmail, readyLink, readyOn, sendReadyEmails, sendRefineEmails, sendPagesEmails, sendHandbackEmails } from './email-start.js';
import { requestAudit, sendAuditEmails, sendAuditReviews, auditReview } from './portfolio-audit.js';
import { resendWebhook, unsubscribe } from './email-track.js';
import { payOn, checkout, stripeNotice, unaccept, sweepPayments } from './payments.js';

// The address check and page picker also serve people starting with just an email, who aren't signed in yet
// (email-start.js): a guest is let through at a set pace per network address (the ANON_CHECKS rate limit).
const signedInOrGuest = (env, req) => async (token) => {
  if (token) return supabaseSignedIn(env)(token);
  if (!env.ANON_CHECKS) return null;
  const { success } = await env.ANON_CHECKS.limit({ key: req.headers.get('cf-connecting-ip') || 'none' });
  return success ? { id: null, guest: true } : null;
};
const withDb = async (env, fn) => { const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false }); try { return await fn(sql); } finally { await sql.end(); } };

export class Runner extends Container {
  defaultPort = 8080;
  sleepAfter = '3m';
  enableInternet = true;  // it copies live websites and talks to the database and storage

  constructor(ctx, env) {
    super(ctx, env);
    this.envVars = { DATABASE_URL: env.DATABASE_URL, CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN };
    // AI for refinements (harness/ai-pins.mjs): off until both are set; PRESERVE_AI=on is the switch.
    if (env.ANTHROPIC_API_KEY && env.PRESERVE_AI) Object.assign(this.envVars, { ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY, PRESERVE_AI: env.PRESERVE_AI, PRESERVE_FIX: env.PRESERVE_FIX || 'off', PRESERVE_AUTOFIX: env.PRESERVE_AUTOFIX || 'off' });
    // Refinement writes its own fix for each pin (harness/fix-pins.mjs): PRESERVE_FIX=on is its own switch, off by default.
    // The first copy fixes findings the check is almost always right about before the person's review (harness/autofix.mjs):
    // PRESERVE_AUTOFIX=on, off by default, and only with PRESERVE_FIX=on as well.
    // Switches for the copy job, set as secrets when needed (harness/rules.mjs): PRESERVE_OFF names rules to leave out
    // while one is under suspicion; PRESERVE_CHECK_CAP_MIN changes the quality check's time cap.
    // PRESERVE_CAPBUILD_CAP_MIN does the same for one page's capture and build.
    // PRESERVE_BACKUP_BUCKET names the bucket for the second copy of accepted Preserves (platform/backup.mjs); off without it.
    for (const k of ['PRESERVE_OFF', 'PRESERVE_CHECK_CAP_MIN', 'PRESERVE_CAPBUILD_CAP_MIN', 'PRESERVE_BACKUP_BUCKET']) if (env[k]) this.envVars[k] = env[k];
    // Private review links (platform/README.md): with REVIEW_SECRET set, the runner signs its own looks at a Preserve in
    // review (ai-pins.mjs, tour-draft.mjs, its serving check); without it here, those looks would be turned away once the
    // viewer requires signed links.
    if (env.REVIEW_SECRET) this.envVars.REVIEW_SECRET = env.REVIEW_SECRET;
  }

  async onActivityExpired() {
    let h = null;
    try { h = await (await this.containerFetch('http://runner/health')).json(); } catch {}
    if (h && (h.jobs > 0 || h.idleSeconds < 120)) { await this.renewActivityTimeout(); return; }
    await this.stop('SIGTERM');
  }
}

// Runner 1 is the first to start and the one that also keeps what visitors see in step (the runner's upkeep); the
// others are told to make Preserves only (lead=0), so that work is never done twice.
const runner = (env, n) => env.RUNNER.getByName(`runner-${n}`);
const wakeOne = async (env, n) => (await runner(env, n).fetch(new Request(`http://runner/health?lead=${n === 1 ? 1 : 0}`))).json();
// Starts runners 1..count. The first one's answer (or error) is what callers report; the others are best effort.
async function wake(env, count = 1) {
  const all = await Promise.allSettled(Array.from({ length: count }, (_, i) => wakeOne(env, i + 1)));
  all.slice(1).forEach((r, i) => { if (r.status === 'rejected') console.error(`runner-${i + 2} did not start:`, r.reason?.message || r.reason); });
  if (all[0].status === 'rejected') throw all[0].reason;
  return all[0].value;
}

async function workWaiting(env) {
  const db = postgres(env.DATABASE_URL, { max: 1, prepare: false });
  try {
    // jobs: waiting to be made (queued, or dropped by a runner that stopped). busy: being made right now.
    const [r] = await db`select (select count(*)::int from copy_job where state = 'queued' or (state = 'working' and lease_until < now())) as jobs,
      (select count(*)::int from copy_job where state = 'working' and lease_until >= now()) as busy,
      exists (select 1 from serving_outbox) or exists (select 1 from copy_tombstone where cleared_at is null) as serving`;
    return { ...r, count: runnersNeeded(r, runnersMax(env)) };
  } finally { await db.end(); }
}

async function checkAndAlert(env, waiting, dbError, count = 1) {
  if (dbError) return sendAlert(env, { subject: 'Preserve alert: database not reachable', text: `The runner host could not read the queue: ${String(dbError).slice(0, 300)}\n` });
  let wakeError = null;
  if (waiting) { try { await wake(env, count); } catch (e) { wakeError = e.message || String(e); } }
  const db = postgres(env.DATABASE_URL, { max: 1, prepare: false });
  let state;
  try { state = await readState(db); } finally { await db.end(); }
  const alert = alertFor(state, wakeError);
  if (alert) { console.log('alert:', alert.subject); await sendAlert(env, alert); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/wake' && req.method === 'POST') {
      if (!env.WAKE_SECRET || req.headers.get('authorization') !== `Bearer ${env.WAKE_SECRET}`) return new Response(null, { status: 401 });
      return Response.json(await wake(env));
    }
    // Stops runner 1 so the next wake starts a fresh one on the deployed image (a stuck runner that keeps being woken
    // never goes idle, so it would otherwise never be replaced). Running jobs go back to the queue (SIGTERM).
    if (url.pathname === '/restart' && req.method === 'POST') {
      if (!env.WAKE_SECRET || req.headers.get('authorization') !== `Bearer ${env.WAKE_SECRET}`) return new Response(null, { status: 401 });
      await runner(env, 1).stop('SIGTERM');
      return Response.json({ stopped: 'runner-1' });
    }
    if (url.pathname === '/adobe-check' && (req.method === 'GET' || req.method === 'OPTIONS')) {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
      return adobeCheck(req, { lookup: async (id, start) => {
        const db = postgres(env.DATABASE_URL, { max: 1, prepare: false });
        try {
          const [r] = start
            ? await db`select c.source_url from email_start e join copy c on c.id = e.copy_id where e.token = ${start}`
            : await db`select source_url from copy where id = ${id} and created_at > now() - interval '15 minutes'`;
          return r?.source_url || null;
        }
        finally { await db.end(); }
      } });
    }
    if (url.pathname === '/start' && (req.method === 'POST' || req.method === 'OPTIONS')) return withDb(env, (sql) => startByEmail(req, env, { sql }));
    // The free Portfolio Audit's form on preserve.studio (portfolio-audit.js).
    if (url.pathname === '/audit' && (req.method === 'POST' || req.method === 'OPTIONS')) return withDb(env, (sql) => requestAudit(req, env, { sql }));
    if (url.pathname.startsWith('/audit-review/') && (req.method === 'GET' || req.method === 'POST')) return withDb(env, (sql) => auditReview(req, env, { sql }));
    // Email numbers (email-track.js): Resend's delivery reports, and the unsubscribe page and one-click header.
    if (url.pathname === '/resend-webhook') return withDb(env, (sql) => resendWebhook(req, env, { sql }));
    if (url.pathname === '/unsubscribe' && (req.method === 'GET' || req.method === 'POST')) return withDb(env, (sql) => unsubscribe(req, env, { sql }));
    if (url.pathname === '/ready-link' && (req.method === 'POST' || req.method === 'OPTIONS')) return withDb(env, (sql) => readyLink(req, env, { sql }));
    if (url.pathname === '/checkout' && (req.method === 'POST' || req.method === 'OPTIONS')) return withDb(env, (sql) => checkout(req, env, { sql, signedIn: supabaseSignedIn(env) }));
    if (url.pathname === '/stripe' && req.method === 'POST') return withDb(env, (sql) => stripeNotice(req, env, { sql }));
    if (url.pathname === '/unaccept' && (req.method === 'POST' || req.method === 'OPTIONS')) return withDb(env, (sql) => unaccept(req, env, { sql, signedIn: supabaseSignedIn(env), alert: (a) => (alertsOn(env) ? sendAlert(env, a) : Promise.resolve()) }));
    // The site's other pages for the picker on "Create Preserve" (site-pages.js), signed in or a guest.
    if (url.pathname === '/site-pages' && (req.method === 'GET' || req.method === 'OPTIONS')) return sitePages(req, { signedIn: signedInOrGuest(env, req) });
    if (url.pathname === '/page-check' && (req.method === 'GET' || req.method === 'OPTIONS')) {
      // A site we don't cover yet goes on the list (schema-unsupported.sql), once per person and site.
      const record = async (personId, page, seen) => {
        if (!personId) return;   // a guest: not kept
        const db = postgres(env.DATABASE_URL, { max: 1, prepare: false });
        try {
          await db`insert into unsupported_site (person_id, studio_id, url, host, seen, source)
            values (${personId}, (select studio_id from studio_member where person_id = ${personId} limit 1), ${page}, ${new URL(page).hostname.replace(/^www\./, '')}, ${seen}, 'start')
            on conflict (person_id, host) do nothing`;
        } finally { await db.end(); }
      };
      return pageCheck(req, { signedIn: signedInOrGuest(env, req), record });
    }
    return new Response(null, { status: 404 });
  },
  async scheduled(event, env, ctx) {
    // The "Preserve is ready" emails (email-start.js), every minute once its secrets are set.
    if (readyOn(env)) ctx.waitUntil(withDb(env, (sql) => sendReadyEmails(env, sql)).catch((e) => console.error('ready emails failed:', e.message)));
    // And one each time a refinement finishes (schema-refine-email.sql: off until refine_emails_from is set).
    if (readyOn(env)) ctx.waitUntil(withDb(env, (sql) => sendRefineEmails(env, sql)).catch((e) => console.error('refine emails failed:', e.message)));
    // And one each time pages finish being made for a Preserve in review (schema-pages-later.sql: off until pages_emails_from is set).
    if (readyOn(env)) ctx.waitUntil(withDb(env, (sql) => sendPagesEmails(env, sql)).catch((e) => console.error('pages emails failed:', e.message)));
    if (readyOn(env)) ctx.waitUntil(withDb(env, (sql) => sendHandbackEmails(env, sql)).catch((e) => console.error('handback emails failed:', e.message)));
    if (readyOn(env)) ctx.waitUntil(withDb(env, (sql) => sendAuditEmails(env, sql)).catch((e) => console.error('audit emails failed:', e.message)));
    if (readyOn(env)) ctx.waitUntil(withDb(env, (sql) => sendAuditReviews(env, sql)).catch((e) => console.error('audit review emails failed:', e.message)));
    // Payments past their Unaccept window are settled, and a studio's first makes it Acquired (payments.js).
    if (payOn(env)) ctx.waitUntil(withDb(env, (sql) => sweepPayments(sql)).catch((e) => console.error('payments sweep failed:', e.message)));
    // If the database can't be reached, the alert check below says so (when alerts are on).
    let waiting = false, dbError = null, count = 1;
    try { const w = await workWaiting(env); waiting = w.jobs > 0 || w.serving; count = w.count; if (count > 1) console.log(`runners wanted: ${count} (waiting ${w.jobs}, being made ${w.busy})`); } catch (e) { dbError = e.message || String(e); console.error('queue check failed:', dbError); }
    // Every 15 minutes: tell the team about failed jobs, a backed-up queue or a runner that won't start (alerts.js).
    if (alertsOn(env) && new Date(event.scheduledTime).getUTCMinutes() % WINDOW_MIN === 0) {
      ctx.waitUntil(checkAndAlert(env, waiting, dbError, count).catch((e) => console.error('alert check failed:', e.message)));
    } else if (waiting) ctx.waitUntil(wake(env, count).catch((e) => console.error('wake failed:', e.message)));
  },
};
