// A formula in our form that the browser refuses goes back to the site's own; one it takes stays ("Infinitypx" left
// round corners square, 2026-12-26). Usage: node test-own-css-refused.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { keepAccepted } from './own-css.mjs';
const b = await launch();
try {
  const page = await b.newPage();
  const P = [['border-radius', 'Infinitypx', 'calc(infinity * 1px)'], ['width', '10px', 'calc(5px * 2)'], ['height', 'nonsense', 'also-nonsense']];
  const pairs = new Map(P.map((x) => [`${x[0]}:${x[1]}`, x]));
  const css = '.a{border-radius:Infinitypx;width:10px}.b{width:10px;border-radius:Infinitypx!important}.c{height:nonsense;border-radius:Infinitypx}', report = {};
  assert.equal(await keepAccepted(page, css, pairs, report), '.a{border-radius:calc(infinity * 1px);width:10px}.b{width:10px;border-radius:calc(infinity * 1px)!important}.c{height:nonsense;border-radius:calc(infinity * 1px)}');
  assert.equal(report.refused.length, 1);
  process.env.PRESERVE_OFF = 'ownCssRefused';
  assert.equal(await keepAccepted(page, css, pairs), css, 'the rule off: as written');
  console.log('own css refused: ok');
} finally { await b.close(); }
