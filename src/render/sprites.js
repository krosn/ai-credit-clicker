// Procedural 8-bit sprites. Everything is drawn with rectangles onto small
// offscreen canvases once, then scaled up with smoothing off.

export const TILE = 32; // cubicle sprite size, in art pixels

const C = {
  carpet: '#3a4466',
  carpetDot: '#323a5a',
  wall: '#8b9bb4',
  wallLight: '#c0cbdc',
  wallDark: '#5a6988',
  desk: '#b86f50',
  deskTop: '#e4a672',
  deskDark: '#733e39',
  bezel: '#262b44',
  screen: '#124e89',
  screenText: '#2ce8f5',
  keyboard: '#c0cbdc',
  keyboardDark: '#8b9bb4',
  chair: '#181425',
  chairLight: '#3e2731',
  mug: '#ffffff',
  fire1: '#feae34',
  fire2: '#f77622',
  fire3: '#fee761',
};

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
export function cubicleSprite(variant, pose, burning, replaced = false) {
  const key = `${variant.shirt}|${variant.hair}|${variant.skin}|${pose}|${burning}|${replaced}`;
  let c = cache.get(key);
  if (c) return c;
  c = canvas(TILE, TILE);
  const g = c.getContext('2d');

  // Carpet
  rect(g, C.carpet, 0, 0, TILE, TILE);
  for (let y = 1; y < TILE; y += 4) for (let x = (y % 8 === 1 ? 1 : 3); x < TILE; x += 4) rect(g, C.carpetDot, x, y, 1, 1);

  // Partition walls: back and both sides
  rect(g, C.wall, 0, 0, TILE, 4);
  rect(g, C.wallLight, 0, 0, TILE, 1);
  rect(g, C.wallDark, 0, 4, TILE, 1);
  rect(g, C.wall, 0, 0, 2, 26);
  rect(g, C.wallLight, 0, 0, 1, 26);
  rect(g, C.wall, TILE - 2, 0, 2, 26);
  rect(g, C.wallDark, TILE - 1, 0, 1, 26);

  // Desk
  rect(g, C.deskTop, 3, 12, 26, 2);
  rect(g, C.desk, 3, 14, 26, 4);
  rect(g, C.deskDark, 3, 18, 26, 1);

  // Dim the lights over the room, but not the computer
  if (replaced) rect(g, 'rgba(24, 20, 37, 0.6)', 0, 0, TILE, TILE);

  // Monitor
  rect(g, C.bezel, 10, 3, 12, 9);
  rect(g, C.bezel, 15, 12, 2, 1);
  if (burning) {
    rect(g, C.fire2, 11, 4, 10, 7);
    rect(g, C.fire1, 12, 6, 8, 5);
    rect(g, C.fire3, 14, 8, 4, 3);
    rect(g, C.fire3, 13, 5, 1, 1);
    rect(g, C.fire1, 18, 4, 1, 2);
    // flames licking over the top of the monitor
    rect(g, C.fire2, 12, 1, 2, 2);
    rect(g, C.fire1, 16, 0, 2, 3);
    rect(g, C.fire2, 19, 2, 1, 1);
  } else {
    rect(g, C.screen, 11, 4, 10, 7);
    rect(g, C.screenText, 12, 5, 5, 1);
    rect(g, C.screenText, 13, 7, 6, 1);
    rect(g, C.screenText, 13, 9, 3, 1);
  }

  // Keyboard and mug
  rect(g, C.keyboardDark, 11, 13, 10, 2);
  rect(g, C.keyboard, 11, 13, 10, 1);
  rect(g, C.mug, 24, 10, 3, 3);
  rect(g, C.mug, 27, 11, 1, 1);

  // Chair back
  rect(g, C.chair, 10, 22, 12, 8);
  rect(g, C.chairLight, 11, 23, 10, 6);
  rect(g, C.chair, 15, 30, 2, 2);

  if (replaced) {
    rect(g, 'rgba(24, 20, 37, 0.6)', 9, 21, 14, 11); // dim the empty chair
    cache.set(key, c);
    return c;
  }

  // Worker, seen from behind
  const { shirt, hair, skin } = variant;
  rect(g, shirt, 9, 21, 14, 7); // shoulders and back
  rect(g, skin, 14, 20, 4, 1); // neck
  rect(g, hair, 12, 14, 8, 7); // head
  rect(g, hair, 13, 13, 6, 1);
  // arms reaching for the keyboard; a typing hand lifts by 2px
  const leftLift = pose === 1 ? 2 : 0;
  const rightLift = pose === 2 ? 2 : 0;
  rect(g, shirt, 9, 17 - leftLift, 2, 5 + leftLift);
  rect(g, skin, 10, 15 - leftLift, 2, 2);
  rect(g, shirt, 21, 17 - rightLift, 2, 5 + rightLift);
  rect(g, skin, 20, 15 - rightLift, 2, 2);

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
