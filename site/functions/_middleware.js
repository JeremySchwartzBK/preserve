// Optional password for the whole marketing site (Jeremy, 2026-12-29).
// On only when the Pages project has the secret SITE_PASSWORD set (Cloudflare dashboard: Workers & Pages >
// preserve-site > Settings > Variables and secrets). Delete that secret, then redeploy, to turn it off.
// The password itself never goes in this repository.
// Left open on purpose: what the app, emails and forms reach without a person typing a password.
const OPEN = [
  /^\/api\//,          // sign-up, contact and tracking endpoints
  /^\/report\//,       // portfolio audit reports linked from emails
  /^\/help\//,         // help articles the app links to
  /^\/(privacy|terms)(\/|$)/,
  /^\/(robots\.txt|favicon\.[a-z]+|site\.css|lightbox\.js)$/,
  /\.(css|js|mjs|png|jpe?g|webp|avif|svg|ico|woff2?|ttf|txt|xml)$/,
];

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function onRequest({ request, env, next }) {
  const want = env.SITE_PASSWORD;
  if (!want) return next();
  const path = new URL(request.url).pathname;
  if (OPEN.some((r) => r.test(path))) return next();
  const h = request.headers.get('Authorization') || '';
  if (h.startsWith('Basic ')) {
    let pass = '';
    try { pass = atob(h.slice(6)).split(':').slice(1).join(':'); } catch {}
    if (same(pass, want)) return next();
  }
  return new Response('This site is private for now.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Preserve", charset="UTF-8"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}
