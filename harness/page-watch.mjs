// A page that has stopped answering for good. Sharge's page went silent in the middle of a capture (its main thread
// blocked, no processor time used): a change of the window's width was never confirmed, nothing after it ran, and the
// job sat there for its whole 45 minutes and ended without a copy (Shopify working set, 2026-12-29). No second request
// gets through to such a page, so the capture is given up and begun once more (make-copy.mjs).
// The page is asked for nothing but a number, every "everyMs"; one question left without an answer for "limitMs" is the
// sign. A page that is merely busy answers late, and a page that is changing address or closed answers with an error:
// neither counts. -> a function that ends the watch.
export const STUCK_EXIT = 75;
export function watchPage(page, onStuck, { everyMs = 20000, limitMs = 240000 } = {}) {
  let asked = 0, over = false;
  const t = setInterval(() => {
    if (over) return;
    if (asked) { if (Date.now() - asked >= limitMs) { over = true; clearInterval(t); onStuck(Date.now() - asked); } return; }
    asked = Date.now();
    Promise.resolve().then(() => page.evaluate(() => 1)).catch(() => 0).then(() => { asked = 0; });
  }, everyMs);
  if (t.unref) t.unref();
  return () => { over = true; clearInterval(t); };
}
// Run a capture, and once more where the first ended because its page had stopped answering.
export async function onceMoreIfStuck(run, note = () => {}) {
  try { return await run(); } catch (e) { if (!new RegExp(`exited ${STUCK_EXIT}\\b`).test(e.message)) throw e; note(e); return run(); }
}
