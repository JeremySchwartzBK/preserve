// Keeps website form submissions (audit requests, contact messages) in the Cloudflare KV namespace bound as FORMS,
// one record per submission, until the audit and the mail service are wired up. Records hold what the person typed,
// when, the country Cloudflare saw, and for audits the consent wording shown next to the form.
const CONSENT = 'By giving us your email address, you consent to receiving marketing messages.';
const email = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) && s.length < 254;
export async function save(context, kind, pick) {
  const { request, env } = context;
  let body;
  try { body = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
  if (body.company) return Response.json({ ok: true });   // filled only by bots: the field is hidden from people
  if (!email(body.email)) return new Response('Email needed', { status: 400 });
  const fields = pick(body);
  if (!fields) return new Response('Missing fields', { status: 400 });
  const at = new Date().toISOString();
  const record = { kind, at, email: body.email.trim().toLowerCase(), ...fields, country: request.cf?.country || null, ...(fields.audit_status && !fields.consent ? { consent: CONSENT } : {}) };
  await env.FORMS.put(`${kind}:${at}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify(record));
  return Response.json({ ok: true });
}
export const clip = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
