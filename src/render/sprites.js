// Procedural 8-bit sprites. Everything is drawn with rectangles onto small
// offscreen canvases once, then scaled up with smoothing off.

import { drawCubicle } from './tiers.js';

export const TILE = 32; // cubicle sprite size, in art pixels

const SHIRTS = ['#e43b44', '#0099db', '#63c74d', '#feae34', '#b55088', '#f6757a', '#2ce8f5', '#ead4aa'];
const HAIR = ['#3e2731', '#733e39', '#181425', '#e4a672', '#c0cbdc', '#b86f50'];
const SKIN = ['#e8b796', '#c28569', '#ead4aa', '#a0573a'];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rect(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

/** Look for worker `i`, stable across sessions. */
export function variantFor(i) {
  const h = (i * 2654435761) >>> 0;
  return {
    shirt: SHIRTS[h % SHIRTS.length],
    hair: HAIR[(h >>> 8) % HAIR.length],
    skin: SKIN[(h >>> 16) % SKIN.length],
  };
}

const cache = new Map();

/**
 * A cubicle with its worker.
 * pose: 0 idle, 1 left hand typing, 2 right hand typing.
 * burning: screen shows fire instead of code.
 * replaced: no human (an AI does the job): empty chair, dimmed light, computer still burns.
 */
export function cubicleSprite(variant, pose, burning, replaced = false, tier = 0, index = 0) {
  const key = `${variant.shirt}|${variant.hair}|${variant.skin}|${pose}|${burning}|${replaced}|t${tier}|${index % 8}`;
  let c = cache.get(key);
  if (c) return c;
  c = canvas(TILE, TILE);
  const g = c.getContext('2d');
  drawCubicle(g, tier, variant, index, pose, burning, replaced);
  cache.set(key, c);
  return c;

}

/**
 * Front-facing portrait for a shock milestone. who: manager | ceo | investors | founder.
 */
export function portraitSprite(who) {
  const key = `portrait|${who}`;
  let c = cache.get(key);
  if (c) return c;
  c = canvas(32, 32);
  const g = c.getContext('2d');
  rect(g, who === 'founder' ? '#3a4466' : '#5a6988', 0, 0, 32, 32);

  const face = (x, skin, hair, opts = {}) => {
    rect(g, skin, x, 8, 12, 12); // head
    rect(g, hair, x, 6, 12, 3);
    if (!opts.bald) rect(g, hair, x - 1, 7, 2, 6), rect(g, hair, x + 11, 7, 2, 6);
    // wide shocked eyes
    rect(g, '#ffffff', x + 2, 11, 3, 3);
    rect(g, '#ffffff', x + 7, 11, 3, 3);
    rect(g, '#181425', x + 3, 12, 1, 1);
    rect(g, '#181425', x + 8, 12, 1, 1);
    if (opts.glasses) {
      rect(g, '#181425', x + 1, 10, 5, 1);
      rect(g, '#181425', x + 6, 10, 5, 1);
    }
    if (opts.smile) {
      rect(g, '#181425', x + 3, 16, 6, 1);
      rect(g, '#181425', x + 2, 15, 1, 1);
      rect(g, '#181425', x + 9, 15, 1, 1);
    } else {
      // open "O" mouth
      rect(g, '#181425', x + 4, 15, 4, 4);
      rect(g, '#9e2835', x + 5, 16, 2, 2);
    }
  };

  if (who === 'manager') {
    face(10, '#e8b796', '#733e39', { glasses: true });
    rect(g, '#ffffff', 6, 20, 20, 12);
    rect(g, '#e43b44', 15, 20, 2, 10); // tie
    rect(g, '#9e2835', 15, 20, 2, 1);
  } else if (who === 'ceo') {
    face(10, '#ead4aa', '#c0cbdc', { bald: true });
    rect(g, '#262b44', 5, 20, 22, 12); // suit
    rect(g, '#ffffff', 13, 20, 6, 6);
    rect(g, '#0099db', 15, 20, 2, 6);
    rect(g, '#feae34', 22, 24, 2, 2); // pocket square
  } else if (who === 'investors') {
    face(2, '#c28569', '#181425');
    rect(g, '#181425', 0, 20, 16, 12);
    rect(g, '#ffffff', 6, 20, 4, 4);
    face(18, '#e8b796', '#feae34');
    rect(g, '#3e2731', 16, 20, 16, 12);
    rect(g, '#ffffff', 22, 20, 4, 4);
    // money bag
    rect(g, '#63c74d', 13, 24, 6, 6);
    rect(g, '#265c42', 15, 26, 2, 2);
  } else {
    face(10, '#e8b796', '#262b44', { smile: true });
    rect(g, '#0099db', 4, 20, 24, 12); // hoodie
    rect(g, '#2ce8f5', 4, 20, 24, 1);
    rect(g, '#181425', 14, 22, 1, 4); // hoodie strings
    rect(g, '#181425', 17, 22, 1, 4);
    // sparkles
    rect(g, '#fee761', 3, 3, 2, 2);
    rect(g, '#fee761', 27, 5, 2, 2);
    rect(g, '#fee761', 25, 15, 1, 1);
  }
  cache.set(key, c);
  return c;
}
