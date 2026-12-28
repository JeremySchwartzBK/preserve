// A carousel that plays by itself opens on its first slide in the copy, so the saved page is put in that state before
// its styles are measured: the slide mark and the lit dot move to the first slide (Capstones and Eddie Rocket's: the
// dots came out reversed, gap row 168). A carousel that does not play by itself stays where it was saved, and dots of
// a carousel nested in a slide are not touched by the outer one. Usage: node test-swiper-open-first.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { openOnFirst, markSavedPlace } from './build.mjs';

const car = (id, cfg, on, inner = '') => `<div id="${id}" class="swiper" data-pv-swiper='${JSON.stringify(cfg)}'><div class="swiper-wrapper">
<div class="swiper-slide swiper-slide-duplicate" data-swiper-slide-index="2">c</div>
${[0, 1, 2].map((i) => `<div class="swiper-slide${i === on ? ' swiper-slide-active' : ''}" data-swiper-slide-index="${i}">s${i}${i === 1 ? inner : ''}</div>`).join('')}
</div><div class="swiper-pagination">${[0, 1, 2].map((i) => `<span class="swiper-pagination-bullet${i === on ? ' swiper-pagination-bullet-active' : ''}"${i === on ? ' aria-current="true"' : ''}></span>`).join('')}</div></div>`;
const $ = cheerio.load(`<body>${car('auto', { autoplay: 3000, loop: true }, 2, car('inner', { autoplay: 0 }, 1))}${car('still', { autoplay: 0 }, 2)}</body>`);
openOnFirst($);
const st = (id) => ({ slide: $(`#${id} > .swiper-wrapper > .swiper-slide`).toArray().findIndex((e) => $(e).hasClass('swiper-slide-active')), dot: $(`#${id} > .swiper-pagination > .swiper-pagination-bullet`).toArray().findIndex((e) => $(e).hasClass('swiper-pagination-bullet-active')), cur: $(`#${id} > .swiper-pagination > [aria-current]`).length });
assert.deepEqual(st('auto'), { slide: 1, dot: 0, cur: 1 }, 'self-playing: first real slide (after the loop copy) and first dot: ' + JSON.stringify(st('auto')));
assert.deepEqual(st('still'), { slide: 3, dot: 2, cur: 1 }, 'not self-playing: left as saved');
assert.deepEqual(st('inner'), { slide: 2, dot: 1, cur: 1 }, 'a carousel inside a slide keeps its own state');
// An upright one: opened on its first slide when our player plays it ("vert"), left alone when it does not.
{
  const up = (id, cfg) => car(id, cfg, 2).replace('class="swiper"', 'class="swiper swiper-vertical"');
  const $ = cheerio.load(`<body>${up('ours', { autoplay: 6000, loop: true, vert: 1 })}${up('theirs', { autoplay: 6000, loop: true })}</body>`);
  openOnFirst($);
  const dot = (id) => $(`#${id} > .swiper-pagination > .swiper-pagination-bullet`).toArray().findIndex((e) => $(e).hasClass('swiper-pagination-bullet-active'));
  assert.equal(dot('ours'), 0, 'an upright slideshow our player plays opens on its first slide');
  assert.equal(dot('theirs'), 2, 'one our player does not play stays as saved');
}
// A still row saved at the start of its track opens on its first slide, whichever slide carries the mark; one saved
// further along, one that loops and one that stands centred keep theirs (Murs du Temps' category row, Shopify).
{
  const row = (id, cfg, x) => `<div id="${id}" class="swiper" data-pv-swiper='${JSON.stringify(cfg)}'><ul class="swiper-wrapper" style="transform: translate3d(${x}px, 0px, 0px);">${[0, 1, 2, 3].map((i) => `<li class="swiper-slide${['', ' swiper-slide-prev', ' swiper-slide-active', ' swiper-slide-next'][i]}">${i}</li>`).join('')}</ul></div>`;
  const $ = cheerio.load(`<body>${row('start', { autoplay: 0, loop: false }, 0)}${row('along', { autoplay: 0, loop: false }, -290)}${row('loop', { autoplay: 0, loop: true }, 0)}${row('mid', { autoplay: 0, cen: 1 }, 0)}</body>`);
  assert.equal(markSavedPlace($), 1);
  const on = (id, c) => $(`#${id} li`).toArray().findIndex((e) => $(e).hasClass(c));
  assert.deepEqual([on('start', 'swiper-slide-active'), on('start', 'swiper-slide-next'), on('start', 'swiper-slide-prev')], [0, 1, -1]);
  assert.deepEqual(['along', 'loop', 'mid'].map((id) => on(id, 'swiper-slide-active')), [2, 2, 2]);
}
console.log('swiper-open-first: ok');
