// How the office looks at each funding stage (0 = pre-funding, 1 = Series A, 2 = Series B, 3 = Series C).
// Pre-funding is plain grey; later stages follow the "Startup to Skyscraper" idea: carpet and plants,
// then wood floors and dual screens, then marble, holo screens and a night skyline.

const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

export const TIER_COUNT = 4;
export const clampTier = (n) => Math.max(0, Math.min(TIER_COUNT - 1, n | 0));

const P = {
  floor: [['#4a4d55', '#43464d'], ['#3a4466', '#323a5a'], ['#9a6b45', '#8a5d3b'], ['#e8e4dc', '#cfcabf']],
  wall: [['#6b6e78', '#9a9ea8', '#3c3e46'], ['#8b9bb4', '#c0cbdc', '#5a6988'], ['#d9d4c7', '#f2eee3', '#a39d8d'], ['#2b2f45', '#6a7090', '#14172a']],
  desk: [['#6b6e78', '#8f939d', '#3c3e46'], ['#b86f50', '#e4a672', '#733e39'], ['#6b4a35', '#c28a5d', '#3a281c'], ['#f5f5f7', '#ffffff', '#b8bcc8']],
  outside: ['#2a2a30', '#262b44', '#2b2230', '#0e0f1f'],
};

const SHIRTS = ['#e43b44', '#0099db', '#63c74d', '#feae34', '#b55088', '#f6757a', '#2ce8f5', '#ead4aa'];

/** Floor colour of the whole office at this stage (used under the grid and between cubicles). */
export const outsideColor = (tier) => P.outside[clampTier(tier)];

/**
 * One cubicle with its worker, 32x32 art pixels.
 * pose: 0 idle, 1 left hand typing, 2 right hand typing. burning: fire on the screen.
 * replaced: AI took the job (empty chair, dimmed room). `index` picks the shirt.
 */
export function drawCubicle(g, tier, variant, index, pose, burning, replaced) {
  const T = clampTier(tier);
  const fl = P.floor[T], w = P.wall[T], d = P.desk[T];
  R(g, fl[0], 0, 0, 32, 32);
  for (let y = 1; y < 32; y += 4) for (let x = (y % 8 === 1 ? 1 : 3); x < 32; x += 4) R(g, fl[1], x, y, 1, 1);
  if (T >= 2) for (let y = 0; y < 32; y += 8) R(g, fl[1], 0, y, 32, 1);
  if (T >= 3) { R(g, '#cfcabf', 0, 16, 32, 1); R(g, '#cfcabf', 16, 0, 1, 32); }
  // partitions
  R(g, w[0], 0, 0, 32, 4); R(g, w[1], 0, 0, 32, 1); R(g, w[2], 0, 4, 32, 1);
  R(g, w[0], 0, 0, 2, 26); R(g, w[1], 0, 0, 1, 26); R(g, w[0], 30, 0, 2, 26); R(g, w[2], 31, 0, 1, 26);
  // posters
  if (T >= 1) { R(g, '#181425', 3, 5, 5, 6); R(g, ['#feae34', '#e43b44', '#63c74d'][T - 1], 4, 6, 3, 4); }
  if (T >= 2) { R(g, '#181425', 24, 5, 5, 5); R(g, '#0099db', 25, 6, 3, 3); }
  // desk
  R(g, d[1], 3, 12, 26, 2); R(g, d[0], 3, 14, 26, 4); R(g, d[2], 3, 18, 26, 1);
  const mon = (mx, my, mw, mh, hot) => {
    R(g, '#262b44', mx, my, mw, mh);
    if (hot) {
      R(g, '#f77622', mx + 1, my + 1, mw - 2, mh - 2); R(g, '#feae34', mx + 2, my + 3, mw - 4, mh - 4);
      R(g, '#fee761', mx + mw / 2 - 1, my + mh - 4, 3, 2); R(g, '#f77622', mx + 2, my - 2, 2, 2); R(g, '#feae34', mx + mw - 5, my - 3, 2, 3);
    } else {
      R(g, T === 0 ? '#1a6a45' : '#124e89', mx + 1, my + 1, mw - 2, mh - 2);
      for (let r = 0; r < (mh - 3) / 2; r++) R(g, T === 0 ? '#7dff9c' : '#2ce8f5', mx + 2, my + 2 + r * 2, Math.max(2, mw - 5 - (r * 3) % 5), 1);
    }
  };
  if (T === 0) { mon(9, 3, 14, 10, burning); R(g, '#c9c2b0', 11, 13, 10, 1); }
  else if (T === 1) mon(10, 3, 12, 9, burning);
  else if (T === 2) { mon(5, 4, 10, 8, burning); mon(17, 4, 10, 8, !burning && index % 3 === 0); }
  else {
    mon(5, 4, 10, 8, burning); mon(17, 4, 10, 8, false);
    g.globalAlpha = 0.55; R(g, '#2ce8f5', 12, 1, 8, 6); g.globalAlpha = 1; R(g, '#fff', 13, 2, 6, 1); // holo
  }
  R(g, '#8b9bb4', 11, 13, 10, 2); R(g, '#c0cbdc', 11, 13, 10, 1);
  R(g, '#fff', 24, 10, 3, 3); R(g, '#fff', 27, 11, 1, 1); // mug
  if (T >= 1) { R(g, '#265c42', 4, 9, 3, 3); R(g, '#63c74d', 3, 7, 2, 3); R(g, '#63c74d', 6, 6, 2, 4); R(g, '#733e39', 4, 12, 3, 1); } // desk plant
  // chair
  const chA = T >= 2 ? '#0099db' : '#181425', chB = T >= 2 ? '#006a9a' : '#3e2731';
  R(g, chA, 10, 22, 12, 8); R(g, chB, 11, 23, 10, 6); R(g, chA, 15, 30, 2, 2);
  if (replaced) { R(g, 'rgba(24, 20, 37, 0.6)', 0, 0, 32, 32); mon(5 + (T >= 2 ? 0 : 5), 3, 10, 9, burning); return; }
  // worker from behind
  const shirt = SHIRTS[index % SHIRTS.length];
  R(g, shirt, 9, 21, 14, 7); R(g, variant.skin, 14, 20, 4, 1); R(g, variant.hair, 12, 14, 8, 7); R(g, variant.hair, 13, 13, 6, 1);
  const l = pose === 1 ? 2 : 0, r = pose === 2 ? 2 : 0;
  R(g, shirt, 9, 17 - l, 2, 5 + l); R(g, variant.skin, 10, 15 - l, 2, 2);
  R(g, shirt, 21, 17 - r, 2, 5 + r); R(g, variant.skin, 20, 15 - r, 2, 2);
  if (T >= 3) R(g, '#2ce8f5', 12, 12, 8, 1); // headset glow
}

const WALL_H = 34; // art pixels of back wall drawn above the grid

function windowScene(g, T, x, y, w, h) {
  const sky = ['#9aa0a8', '#6fb3e8', '#f6a35a', '#1a1f48'][T];
  R(g, sky, x, y, w, h);
  if (T === 2) { R(g, '#fbd36a', x, y + h - 9, w, 4); R(g, '#fee761', x + w - 14, y + 3, 7, 7); }
  if (T === 3) { for (let i = 0; i < 14; i++) R(g, '#fff', x + (i * 37) % w, y + (i * 11) % Math.max(1, h - 8), 1, 1); R(g, '#e8e4dc', x + w - 12, y + 4, 5, 5); }
  if (T >= 1) {
    const hs = [7, 12, 9, 15, 8, 13, 10, 17, 9, 12];
    let bx = x;
    for (let i = 0; bx < x + w; i++) {
      const bw = 5 + (i * 3) % 5;
      const bh = Math.round(T === 1 ? hs[i % 10] * 0.6 : hs[i % 10] + (T === 3 ? 6 : 0));
      R(g, T === 3 ? '#0e1030' : T === 2 ? '#5a3a5c' : '#4a6a8c', bx, y + h - bh, bw, bh);
      if (T >= 2) for (let wy = y + h - bh + 2; wy < y + h - 1; wy += 3) for (let wx = bx + 1; wx < bx + bw - 1; wx += 2) if ((wx + wy) % 3) R(g, T === 3 ? '#fee761' : '#fbd36a', wx, wy, 1, 1);
      bx += bw + 1;
    }
  }
}

/** Back wall with windows along the top of the grid, and plants in the bottom corners. x0..x1 is the grid's width, y0 its top. */
export function drawScenery(g, tier, x0, x1, y0, y1) {
  const T = clampTier(tier);
  const w = x1 - x0;
  const wallTop = y0 - WALL_H - 6;
  R(g, P.wall[T][0], x0, wallTop, w, WALL_H);
  R(g, P.wall[T][1], x0, y0 - 9, w, 1);
  R(g, P.wall[T][2], x0, y0 - 8, w, 2);
  const win = T === 0 ? 1 : Math.max(2, Math.round(w / 64));
  const gap = w / win;
  for (let i = 0; i < win; i++) {
    const ww = Math.floor(T === 0 ? 18 : gap * 0.78), wx = Math.floor(x0 + i * gap + (gap - ww) / 2);
    const wh = T === 0 ? 14 : WALL_H - 12, wy = wallTop + 5;
    R(g, P.wall[T][2], wx - 1, wy - 1, ww + 2, wh + 2);
    windowScene(g, T, wx, wy, ww, wh);
    R(g, P.wall[T][1], wx + Math.floor(ww / 2), wy, 1, wh);
  }
  if (T >= 1) {
    const plant = (x, y) => { R(g, '#733e39', x, y + 10, 6, 5); R(g, '#2e9a47', x - 1, y + 2, 8, 9); R(g, '#63c74d', x + 1, y, 4, 6); };
    plant(x0 - 12, y1 - 16); // beside the grid, not on a cubicle
    plant(x1 + 6, y1 - 16);
  }
  if (T >= 3) { R(g, '#ffd84a', x0 + w / 2 - 12, y0 - 14, 24, 4); R(g, '#7a5a1a', x0 + w / 2 - 10, y0 - 13, 20, 2); } // gold plaque
}
