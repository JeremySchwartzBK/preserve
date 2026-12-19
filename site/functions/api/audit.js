import { save, clip } from '../_save.js';
export const onRequestPost = (context) => save(context, 'audit', (b) => {
  const portfolio = clip(b.portfolio, 500);
  try { if (!/^https?:$/.test(new URL(portfolio).protocol)) return null; } catch { return null; }
  return { portfolio, from: clip(b.from, 300) };
});
