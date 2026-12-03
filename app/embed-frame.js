// The frame around an embed (Jeremy, 2026-12-03): none, a thin line in a preset color, a laptop or phone screen, or a
// browser window. The frame is part of the pasted code, so later changes to it never reach embeds already pasted.
// shell() gives the opening and closing markup around the iframe and its script. With no frame it is exactly the box
// the embed always had. With a frame, the outer box keeps the sizing classes the Squarespace styles look for, and the
// picture sits in an inner "screen" box, which is what the embed code scales the page to fit.
export const FRAMES = [['none', 'No frame'], ['line', 'Thin line'], ['device', 'Laptop or phone screen'], ['browser', 'Browser window']];
export const CORNERS = [['subtle', 'Subtle'], ['square', 'Square']];
export const LINE_COLORS = [['Ink', '#1d1a24'], ['Stone', '#8b8794'], ['Plum', '#6b4e7d'], ['Sage', '#6f8f7a'], ['Clay', '#b9774f']];
const BOX = 'position:relative;width:100%;height:600px;max-height:90vh;overflow:hidden';
const SCREEN = 'position:absolute;overflow:hidden;';
const dots = '<span style="width:10px;height:10px;border-radius:50%;background:#ff5f57"></span><span style="width:10px;height:10px;border-radius:50%;background:#febc2e"></span><span style="width:10px;height:10px;border-radius:50%;background:#28c840"></span>';
export function shell(frame, layout) {
  const kind = frame?.kind || 'none';
  const color = LINE_COLORS.some((c) => c[1] === frame?.color) ? frame.color : LINE_COLORS[0][1];
  const outer = (css, inner, screen) => ({
    open: `<div class="preserve-embed" style="${BOX};${css}">\n${inner}<div style="${SCREEN}${screen}">`,
    close: '</div>\n</div>',
  });
  // Corners (Jeremy, 2026-12-03): a subtle fixed round, or square. The laptop and phone screens keep their own shape.
  const r = frame?.corners === 'square' ? 0 : 10;
  if (kind === 'line') return outer(`background:${color};border-radius:${r}px`, '', `inset:2px;border-radius:${Math.max(0, r - 2)}px`);
  if (kind === 'device' && layout === 'phone') return outer('background:#1d1a24;border-radius:34px', '<span style="position:absolute;top:4px;left:50%;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:#3a3745"></span>', 'inset:12px;border-radius:24px');
  if (kind === 'device') return outer('background:#1d1a24;border-radius:14px 14px 4px 4px', '<span style="position:absolute;left:0;right:0;bottom:0;height:14px;background:#3a3745;border-radius:0 0 14px 14px"></span>', 'inset:12px 12px 26px;border-radius:4px');
  if (kind === 'browser') return outer('background:#f1eff5;border:1px solid #cfcbd8;box-sizing:border-box;border-radius:${r ? 12 : 0}px', `<div style="position:absolute;top:0;left:0;right:0;height:34px;background:#f1eff5;border-bottom:1px solid #e1dee8;display:flex;align-items:center;gap:6px;padding:0 12px;box-sizing:border-box">${dots}<span style="margin-left:10px;flex:1;height:18px;border-radius:9px;background:#fff"></span></div>`, 'inset:34px 0 0');
  return { open: `<div class="preserve-embed" style="${BOX};border-radius:${r}px">`, close: '</div>' };
}
