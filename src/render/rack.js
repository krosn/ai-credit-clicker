// The MCP server rack: floats in the corner of the office view and catches
// fire whenever Claude burns credits through the MCP server.

const W = 20; // art pixels
const H = 28;
const PX = 4; // screen pixels per art pixel
const C = {
  edge: '#124e89', body: '#3a4466', slot: '#262b44', dark: '#181425',
  ledOff: '#5a6988', ledOn: '#63c74d', ledBusy: '#73eff7',
  fire1: '#feae34', fire2: '#f77622', fire3: '#fee761',
};

/** Draw the rack with its top-right corner at (right, top) in screen pixels. */
export function drawRack(g, right, top, now, heat, online) {
  const x0 = right - W * PX;
  const r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x0 + x * PX, top + y * PX, w * PX, h * PX); };

  const FIRE_ROOM = 8; // headroom above the rack for flames
  const y = FIRE_ROOM;
  const R = (c, x, yy, w, h) => r(c, x, y + yy, w, h);

  R(C.dark, 0, 0, W, H);
  R(C.edge, 0, 0, W, 1); R(C.edge, 0, H - 1, W, 1); R(C.edge, 0, 0, 1, H); R(C.edge, W - 1, 0, 1, H);
  for (let i = 0; i < 4; i++) {
    const sy = 2 + i * 6;
    R(C.body, 2, sy, W - 4, 5);
    R(C.slot, 3, sy + 1, 9, 1); R(C.slot, 3, sy + 3, 9, 1); // vents
    const busy = heat > 0.05 && Math.floor(now * 12 + i * 3) % 2 === 0;
    R(online || heat > 0.05 ? (busy ? C.ledBusy : C.ledOn) : C.ledOff, W - 6, sy + 2, 2, 2);
  }

  if (heat > 0.05) {
    // flames lick up from the top, taller while the heat is high
    const cols = [3, 6, 9, 12, 15];
    cols.forEach((cx, i) => {
      const wobble = Math.sin(now * 14 + i * 2.1) * 0.5 + 0.5;
      const h = Math.max(1, Math.round((3 + wobble * 5) * Math.min(1, heat * 1.5)));
      R(C.fire2, cx, -h + 1, 3, h);
      R(C.fire1, cx + 1, -h + 2, 1, Math.max(1, h - 1));
      if (heat > 0.5 && wobble > 0.6) R(C.fire3, cx + 1, -h, 1, 1);
    });
    R(C.fire2, 2, 0, W - 4, 1);
  }

  g.font = '8px "Press Start 2P", monospace';
  g.textAlign = 'center';
  g.fillStyle = '#8b9bb4';
  g.fillText('MCP', x0 + (W * PX) / 2, top + (FIRE_ROOM + H) * PX + 12);
}

export const RACK_HEIGHT_PX = (8 + 28) * PX + 16;
export const RACK_WIDTH_PX = 20 * PX;
