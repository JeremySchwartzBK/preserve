// The studio's brand colors and button shape as CSS for the Tour, for the live preview in the review frame's Brand step.
// It matches the colors and shape part of brandCss in platform/worker/src/index.js (platform/test-brand-preview.mjs
// keeps the two the same). Fonts and the icon aren't previewed in the frame: the page may load files only from its own
// address, and those files exist once a brand is applied.
const HEX = /^#[0-9a-f]{6}$/i;
const RADIUS = { square: ['0', '0'], rounded: ['8px', '12px'], pill: ['999px', '12px'] };
export function brandColorCss(b) {
  if (!b || ![b.panel, b.ink, b.accent, b.onAccent].every((c) => HEX.test(c || '')) || !RADIUS[b.shape]) return '';
  const { panel: P, ink: T, accent: A, onAccent: O } = b, [btn, box] = RADIUS[b.shape];
  const muted = `color-mix(in srgb,${T} 62%,${P})`, line = `color-mix(in srgb,${T} 14%,${P})`, hover = `color-mix(in srgb,${T} 7%,${P})`;
  return [
    `.pt-card,.pt-panel,.pt-panel.pt-sheet{background:${P};color:${T};border-radius:${box}}`,
    `.pt-stops button,.pt-credits a,.pt-group,.pt-tab[aria-selected=true]{color:${T}}`,
    `.pt-tab[aria-selected=true]{border-bottom-color:${T}}`,
    `.pt-step,.pt-page,.pt-tab,.pt-credits dt,.pt-x,.pt-lead{color:${muted}}`,
    `.pt-tabs,.pt-intro,.pt-credits div{border-color:${line}}`,
    `.pt-stops button:hover,.pt-x:hover{background:${hover};color:${T}}`,
    `.pt-btn{background:${P};color:${T};border-color:${line};border-radius:${btn}}`,
    `.pt-btn.pt-primary,.pt-cta{background:${A};border-color:${A};color:${O};border-radius:${btn}}`,
    `.pt-pill{background:${A};color:${O};border-radius:${btn}}`,
    `.pt-pill i{background:${O};box-shadow:0 0 0 3px color-mix(in srgb,${O} 30%,transparent)}`,
    `.pt-num,.pt-dot,.pt-dot.pt-light.pt-on{background:${A};color:${O}}`,
    `.pt-dot::after{border-color:${A}}`,
    `.pt-dot.pt-on,.pt-dot.pt-light{background:${O};color:${A};border-color:${A}}`,
    `.preserve-note{background:${A}!important;color:${O}!important;border-radius:${btn === '999px' ? '14px' : btn}!important}`,
  ].join('');
}
