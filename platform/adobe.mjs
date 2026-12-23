// Adobe Fonts (Typekit) API for the Adobe Fonts connection (schema-adobe.sql). Docs: https://fonts.adobe.com/docs/api
// The designer's own API key (made at https://typekit.com/account/tokens) is sent as X-Typekit-Token. There is no
// account-status call: a refused key, or a kit whose fonts don't load, is how a lapse shows (checkConnection below).
//
// We keep one web project ("kit") named "Preserve" per studio. Web projects need no domain list (Adobe help), so the
// kit works on view.preserve.studio and in embeds. Publishing reaches Adobe's servers in up to a minute for a new kit
// and up to five minutes for a change.

const API = 'https://typekit.com/api/v1/json';
export const KIT_NAME = 'Preserve';
export const KIT_DOMAINS = 'view.preserve.studio,preserve-view.pages.dev';
export const kitCss = (kit) => `https://use.typekit.net/${kit}.css`;

export class AdobeError extends Error {
  constructor(status, message) { super(message); this.status = status; }
  // 401/403: the key is wrong, revoked, or the account no longer has Adobe Fonts.
  get refused() { return this.status === 401 || this.status === 403; }
}

export function adobe(token, { fetch: f = fetch } = {}) {
  async function call(method, path, form) {
    const r = await f(`${API}/${path}`, {
      method,
      redirect: 'manual',
      headers: { 'X-Typekit-Token': token, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    // families/<slug> answers 302 with the family's id in the Location and the body.
    if (r.status === 302) return { redirect: r.headers.get('location') || '', ...(await r.json().catch(() => ({}))) };
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new AdobeError(r.status, (body.errors || [`Adobe answered ${r.status}`]).join('; '));
    return body;
  }
  return {
    kits: async () => (await call('GET', 'kits')).kits || [],
    kit: async (id) => (await call('GET', `kits/${encodeURIComponent(id)}`)).kit,
    // Adobe's API still requires a domain list when making a web project (2026-11-23, real account). Preserves are
    // always served from our viewer, embeds included (an embed is a frame of the viewer).
    createKit: async () => (await call('POST', 'kits', { name: KIT_NAME, domains: KIT_DOMAINS })).kit,
    // Adobe's family id for a css name (proxima-nova), or null when Adobe has no such family.
    async familyId(cssName) {
      try {
        const r = await call('GET', `families/${encodeURIComponent(cssName)}`);
        const fromLocation = /\/families\/([a-z0-9]+)/i.exec(r.redirect || '')?.[1];
        return fromLocation || r.family?.id || null;
      } catch (e) { if (e.status === 404) return null; throw e; }
    },
    // Sent with no settings, Adobe adds every weight and style with its default subset (real account, 2026-11-23;
    // variations=all is read as a family name and refused).
    addFamily: (kit, familyId) => call('POST', `kits/${encodeURIComponent(kit)}/families/${encodeURIComponent(familyId)}`, {}),
    publish: (kit) => call('POST', `kits/${encodeURIComponent(kit)}/publish`),
  };
}

// Find the studio's "Preserve" kit (made by us earlier, possibly before a disconnect), or make one.
export async function ensureKit(api, known) {
  if (known) { try { await api.kit(known); return known; } catch (e) { if (e.refused) throw e; } }
  // The list holds only ids (real account, 2026-11-23), so each kit is read for its name.
  for (const k of await api.kits()) { if (k.name ? k.name === KIT_NAME : (await api.kit(k.id))?.name === KIT_NAME) return k.id; }
  return (await api.createKit()).id;
}

// Add the families the studio's Preserves use that the kit doesn't have yet, then publish. Returns the updated
// page font name -> { id: Adobe family id, css: its name in our kit's stylesheet } map (null where Adobe has no
// such family; plan: false and no css where the person's plan doesn't include it, tried again at each daily check)
// and how many were added.
export async function syncFamilies(api, kit, wanted, known = {}) {
  const map = { ...known };
  const have = new Set(((await api.kit(kit))?.families || []).map((f) => f.id));
  let added = 0; const notAllowed = [];
  for (const name of wanted) {
    if (!(name in map)) map[name] = await api.familyId(name);
    const id = typeof map[name] === 'string' ? map[name] : map[name]?.id;
    if (id && !have.has(id)) {
      // Adobe answers 400 "not allowed by your account" for a family the person's plan doesn't include: that one stays
      // a lookalike and the Fonts step says why; the rest still go in.
      try { await api.addFamily(kit, id); have.add(id); added++; }
      catch (e) { if (e.status === 400 && /not allowed/i.test(e.message)) notAllowed.push(name); else throw e; }
    }
  }
  if (added) await api.publish(kit);
  // Adobe names each family in our kit's stylesheet differently from the page (acumin-pro-1, not acumin-pro; real
  // account, 2026-11-23), so record the kit's name for each: the viewer points the page's own font rules at it.
  const css = new Map(((await api.kit(kit))?.families || []).map((f) => [f.id, f.css_names?.[0] || f.slug]));
  for (const [name, v] of Object.entries(map)) {
    const id = typeof v === 'string' ? v : v?.id;
    map[name] = id ? { id, css: css.get(id) || null, ...(notAllowed.includes(name) ? { plan: false } : {}) } : null;
  }
  return { families: map, added, notAllowed };
}

// The daily check: the key still works (Adobe answers for the kit) and the kit's fonts actually load. A refused key
// is 'key-refused'; a kit that answers but serves no fonts (Adobe stops a lapsed account's web fonts) is
// 'not-loading'. Network trouble on our side throws, so the caller keeps the last state instead of switching
// every Preserve to lookalikes over a blip.
export async function checkConnection(api, kit, { fetch: f = fetch } = {}) {
  let k; try { k = await api.kit(kit); } catch (e) { if (e.refused) return { state: 'key-refused', problem: e.message }; throw e; }
  // A kit with no fonts in it yet has no stylesheet at all (Adobe answers 404): nothing to load, nothing wrong.
  if (!k?.families?.length) return { state: 'ok', problem: null };
  const css = await f(kitCss(kit));
  if (!css.ok) return { state: 'not-loading', problem: `kit stylesheet answered ${css.status}` };
  const text = await css.text();
  // One file per family: a plan that shrinks (paid to free) may stop some families and keep others.
  const first = new Map();
  for (const m of text.matchAll(/@font-face\s*\{[^}]*?font-family:\s*"?([\w-]+)"?[^}]*?url\("?(https:\/\/use\.typekit\.net\/af\/[^")]+)"?\)/g)) if (!first.has(m[1])) first.set(m[1], m[2]);
  if (!first.size) return { state: text.includes('@font-face') ? 'not-loading' : 'ok', problem: text.includes('@font-face') ? 'kit stylesheet names no font files' : null };
  for (const [family, font] of first) {
    const r = await f(font, { headers: { origin: 'https://view.preserve.studio' } });
    if (!r.ok) return { state: 'not-loading', problem: `${family}: font file answered ${r.status}` };
  }
  return { state: 'ok', problem: null };
}

// Adobe serves a web project's fonts only some time after it is published: up to a minute for a new one, up to five
// for a change (Adobe help). Until then its stylesheet or a new family's files answer 404, which is not a lapse. Dave's
// and Pia's first connections (2026-12-10, 2026-12-21) were checked 30 seconds after their new kit was published, were
// marked not-loading, and the Fonts step asked them for a new key. So for SETTLE_MIN after a publish a not-loading
// answer changes nothing: the connection keeps its state ('checking' stays 'checking') and is checked again next pass.
// Returns the check to record and whether it counts as the day's check.
export const SETTLE_MIN = 10;
export function settle(check, { prev, settling }) {
  if (check.state !== 'not-loading' || !settling) return { ...check, judged: true };
  return { state: prev || 'checking', problem: null, judged: false };
}

// Before the person connects Adobe (Jeremy, 2026-12-01): while a Preserve is in review, it shows its Adobe fonts as the
// live site does, loaded from Adobe the way the live site loads them (google-fonts.py live_src), so the designer
// reviews the real look. Only in review (the viewer adds them only to the review frame, worker adobeLiveTags); never to
// visitors, so an accepted Preserve without a connection shows the substitutes. Not once the studio's own Adobe
// connection is working (its kit takes over), and not once the person says they have no Adobe account for this
// Preserve (an Adobe font's choice set to the substitute). Returns [{ family, weight, style, src }] or null.
export const LIVE_SRC = /^https:\/\/use\.typekit\.net\/af\/[\w/]+\/[lda]\?[\w=&.%-]*$/;
export function adobeLive(status, connection, fonts, choices) {
  if (status !== 'review' || connection?.state === 'ok') return null;
  const rows = (fonts || []).filter((f) => f.holder === 'platform');
  if (rows.some((f) => (choices || []).some((x) => x.font_id === f.id && x.decision === 'lookalike'))) return null;
  const live = rows.flatMap((f) => (f.faces || []).filter((x) => LIVE_SRC.test(x.live || '')).map((x) => ({ family: x.family, weight: x.weight, style: x.style, src: x.live })));
  return live.length ? live : null;
}
