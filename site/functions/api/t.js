// Landings and typed addresses from the website (site/src/lib/track.js), passed to the database's track_visit
// (platform/schema-tracking.sql) with the public key. Answers { store }: whether the browser may keep the pv_src cookie.
// Not where consent is needed first (EU, EEA, UK, Switzerland; lawyer to confirm), until a consent banner exists.
// TRACK_COOKIE=off turns the cookie off everywhere. The step is still counted either way, with no cookie kept.
const CONSENT = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];
export const mayStore = (env, country) => env.TRACK_COOKIE !== 'off' && !!country && !(env.TRACK_CONSENT_COUNTRIES ? env.TRACK_CONSENT_COUNTRIES.split(',') : CONSENT).includes(country);

export async function onRequestPost({ request, env, waitUntil }) {
  let b;
  try { b = JSON.parse(await request.text()); } catch { return new Response('Bad request', { status: 400 }); }
  const step = b?.step === 'enter_url' ? 'enter_url' : 'landing';
  const src = b?.src && typeof b.src === 'object' ? b.src : {};
  const page = typeof b?.page === 'string' ? b.page.slice(0, 200) : null;
  if (env.SUPABASE_URL && env.SUPABASE_KEY) {
    waitUntil(fetch(`${env.SUPABASE_URL}/rest/v1/rpc/track_visit`, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ step, src, page }),
    }).catch(() => {}));
  }
  return Response.json({ store: mayStore(env, request.cf?.country) }, { headers: { 'cache-control': 'no-store' } });
}
