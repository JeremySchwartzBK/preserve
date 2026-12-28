// A mark a hover menu sets when it opens, absent before, is taken off as the page is saved; anything a press sets, a
// rest value that is not "absent", classes and styles are left alone (interact.mjs hoverRestMarks). No browser.
import assert from 'node:assert/strict';
import { hoverRestMarks } from './interact.mjs';
const h = (ch) => ({ k: 'h', t: ['0'], ch }), c = (ch) => ({ k: 'c', t: ['9'], ch });
assert.deepEqual(hoverRestMarks([h({ 0: { a: { 'aria-expanded': ['false', 'true'] } }, 1: { a: { 'data-active': [null, ''] } } })]), [['1', 'data-active', ['']]], 'only the mark that was absent');
assert.deepEqual(hoverRestMarks([h({ 1: { a: { 'data-on': [null, '1'] } } }), h({ 1: { a: { 'data-on': [null, '2'] } } })]), [['1', 'data-on', ['1', '2']]], 'two hover states of one part');
assert.deepEqual(hoverRestMarks([h({ 1: { a: { 'data-on': [null, ''] } } }), h({ 1: { a: { 'data-on': ['', null] } } })]), [], 'a part another state finds open at rest');
assert.deepEqual(hoverRestMarks([h({ 1: { a: { 'data-on': [null, ''] } } }), c({ 1: { a: { 'data-on': [null, ''] } } })]), [], 'a part a press opens too');
assert.deepEqual(hoverRestMarks([h({ 1: { a: { class: [null, 'x'], style: [null, 'top:0'] } } })]), [], 'classes and styles');
assert.deepEqual(hoverRestMarks(null), []);
console.log('ok');
