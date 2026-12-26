// Keeps a browser on the public internet. The portfolio audit opens addresses strangers type into a public form, and
// every page those addresses link to, from inside the machine that holds our keys. platform/address-guard.mjs checks
// the first address only; this checks every request the browser makes as it is made: the page itself, each redirect
// (a redirect is a new request), every picture, script and frame it loads. A request is refused when its address is
// not http(s), carries a sign-in, uses an unusual port, or names (or resolves to) a private, internal or cloud
// metadata address. WebSockets and service workers are refused outright: a page needs neither to be looked at.
//
// A name is resolved here and again by the browser, so a name that answers differently the second time could slip
// past; guardedGoto() closes that by checking the address the browser actually reached (response.serverAddr()).
import dns from 'node:dns/promises';
import net from 'node:net';
import { isPublicIp } from '../platform/address-guard.mjs';

export const PASS = new Set(['data:', 'blob:', 'about:']);

// null when the address may be opened, else why not. `lookup` is injectable for tests.
export async function refuseRequest(url, lookup = dns.lookup, cache = new Map()) {
  let u;
  try { u = new URL(url); } catch { return 'not a web address'; }
  if (PASS.has(u.protocol)) return null;
  if (!/^https?:$/.test(u.protocol)) return `scheme ${u.protocol}`;
  if (u.username || u.password) return 'address carries a sign-in';
  if (u.port && !['80', '443'].includes(u.port)) return `port ${u.port}`;
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || /(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(host) || !host.includes('.') && !net.isIP(host)) return `local name ${host}`;
  if (net.isIP(host)) return isPublicIp(host) ? null : `private address ${host}`;
  if (!cache.has(host)) {
    cache.set(host, (async () => {
      let found;
      // A name that doesn't resolve can't be reached either; the browser reports it as a failed load.
      try { found = await lookup(host, { all: true }); } catch { return null; }
      const bad = found.find((x) => !isPublicIp(x.address));
      return bad ? `${host} points at private address ${bad.address}` : null;
    })());
  }
  return cache.get(host);
}

// Guard every request of a browser context. Returns a record of what was refused (for the log, never for the person).
export async function guardContext(context, { lookup = dns.lookup } = {}) {
  const cache = new Map();
  const refused = [];
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    const why = await refuseRequest(url, lookup, cache);
    if (why) { if (refused.length < 50) refused.push({ url: url.slice(0, 200), why }); return route.abort('blockedbyclient'); }
    return route.fallback();
  });
  if (typeof context.routeWebSocket === 'function') await context.routeWebSocket(/.*/, (ws) => ws.close().catch(() => {}));
  return { refused };
}

// Open a page and make sure the browser really reached a public address. Throws Error('refused: ...') when not.
export async function guardedGoto(page, url, opts = {}) {
  const why = await refuseRequest(url);
  if (why) throw new Error(`refused: ${why}`);
  const resp = await page.goto(url, opts);
  const addr = resp ? await resp.serverAddr().catch(() => null) : null;
  // Behind a test machine's proxy the browser reaches the proxy, not the site; that address is the proxy's own.
  if (addr?.ipAddress && !process.env.HTTPS_PROXY && !isPublicIp(addr.ipAddress)) {
    await page.goto('about:blank').catch(() => {});
    throw new Error(`refused: reached private address ${addr.ipAddress}`);
  }
  return resp;
}

// Context options for looking at strangers' pages: no service workers, no downloads, no permissions.
export const SAFE_CONTEXT = { serviceWorkers: 'block', acceptDownloads: false, permissions: [], javaScriptEnabled: true };
