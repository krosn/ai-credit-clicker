// Draws the office grid on a canvas, with a camera you can zoom and pan.

import { TILE, cubicleSprite, variantFor } from './sprites.js';
import { drawScenery, outsideColor, clampTier } from './tiers.js';
import { drawRack, RACK_HEIGHT_PX, RACK_WIDTH_PX } from './rack.js';
import { seatFor, isReplaced } from '../game/state.js';

const GAP = 4; // aisle between cubicles, in art pixels
const PITCH = TILE + GAP;
const MAX_ZOOM = 12;
const WALL = 44; // art pixels of back wall above the grid
const DRAG_THRESHOLD = 5; // screen px before a press counts as a drag

export class OfficeView {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.g = canvasEl.getContext('2d');
    this.cam = { x: TILE / 2, y: TILE / 2, zoom: 4 };
    this.target = null; // camera animation target
    this.gridSize = 1;
    this.tier = 0; // funding stage look: 0 pre-funding .. 3 Series C
    this.userMoved = false;
    this.pops = [];
    this.rackOnline = null; // null = locked (hidden), else whether the MCP server is up
    this.rackHeat = 0; // 0..1, bumped by each MCP burn
    this.onRackClick = null; // called when the player clicks the rack
    this.dpr = 1;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    this.fit(true);
  }

  get w() { return this.canvas.width / this.dpr; }
  get h() { return this.canvas.height / this.dpr; }

  worldSize() { return this.gridSize * PITCH - GAP; }

  fitZoom() {
    const margin = 1.15;
    const z = Math.min(this.w / this.worldSize(), this.h / (this.worldSize() + WALL)) / margin;
    return Math.min(MAX_ZOOM, z);
  }

  /** Frame the whole office. Animated unless `instant`. */
  fit(instant = false) {
    const half = this.worldSize() / 2;
    const t = { x: half, y: half - WALL / 2, zoom: this.fitZoom() };
    if (instant) { this.cam = t; this.target = null; } else this.target = t;
  }

  setGridSize(size, instant = false) {
    if (size === this.gridSize) return;
    this.gridSize = size;
    // Auto zoom out when the office grows, even if the player moved the camera.
    this.userMoved = false;
    this.fit(instant);
  }

  toWorld(sx, sy) {
    return { x: (sx - this.w / 2) / this.cam.zoom + this.cam.x, y: (sy - this.h / 2) / this.cam.zoom + this.cam.y };
  }

  toScreen(wx, wy) {
    return { x: (wx - this.cam.x) * this.cam.zoom + this.w / 2, y: (wy - this.cam.y) * this.cam.zoom + this.h / 2 };
  }

  /** Whether a point (canvas pixels) is on the MCP rack. */
  overRack(x, y) {
    if (this.rackOnline === null) return false;
    return x >= this.w - 12 - RACK_WIDTH_PX && x <= this.w - 12 && y >= 12 && y <= 12 + RACK_HEIGHT_PX;
  }

  bindInput() {
    const c = this.canvas;
    let press = null;
    c.addEventListener('pointerdown', (e) => {
      press = { x: e.offsetX, y: e.offsetY, camX: this.cam.x, camY: this.cam.y, dragging: false };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!press) { c.style.cursor = this.overRack(e.offsetX, e.offsetY) ? 'pointer' : ''; return; }
      const dx = e.offsetX - press.x;
      const dy = e.offsetY - press.y;
      if (!press.dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD) press.dragging = true;
      if (press.dragging) {
        this.target = null;
        this.userMoved = true;
        this.cam.x = press.camX - dx / this.cam.zoom;
        this.cam.y = press.camY - dy / this.cam.zoom;
        c.style.cursor = 'grabbing';
      }
    });
    const end = (e) => {
      if (!press) return;
      const clicked = !press.dragging && e.type === 'pointerup' && this.overRack(e.offsetX, e.offsetY);
      press = null;
      if (clicked) this.onRackClick?.();
      c.style.cursor = '';
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.target = null;
      this.userMoved = true;
      const before = this.toWorld(e.offsetX, e.offsetY);
      const minZoom = this.fitZoom() * 0.5;
      const factor = Math.exp(-e.deltaY * 0.0015);
      this.cam.zoom = Math.max(minZoom, Math.min(MAX_ZOOM * 2, this.cam.zoom * factor));
      // keep the point under the cursor still
      const after = this.toWorld(e.offsetX, e.offsetY);
      this.cam.x += before.x - after.x;
      this.cam.y += before.y - after.y;
    }, { passive: false });
  }

  /** A burn that came in over MCP: a pop above the first desk. */
  mcpBurned(amount, now) {
    this.rackHeat = 1;
    this.addPop(TILE / 2, -2, `-${amount}`, '#73eff7', 1.8, now);
  }

  addPop(x, y, text, color, size, now) {
    if (this.pops.length > 120) this.pops.shift();
    this.pops.push({ x, y, text, color, size, born: now, drift: (Math.random() - 0.5) * 6 });
  }

  /** Spawn per-worker "-1" pops as each worker's burn tick comes around. */
  workerPops(workers, now, prevNow, label) {
    if (this.cam.zoom < 2.5 || workers > 80) return;
    for (let i = 0; i < workers; i++) {
      const off = phaseOffset(i);
      if (Math.floor(now + off) !== Math.floor(prevNow + off)) {
        const { row, col } = seatFor(i);
        this.addPop(col * PITCH + TILE / 2, row * PITCH + 3, `-${label}`, '#f77622', 1, now);
      }
    }
  }

  draw(workers, now, dt, replacedShare = 0) {
    // camera easing toward its target
    if (this.target) {
      const k = 1 - Math.exp(-dt * 6);
      this.cam.x += (this.target.x - this.cam.x) * k;
      this.cam.y += (this.target.y - this.cam.y) * k;
      this.cam.zoom += (this.target.zoom - this.cam.zoom) * k;
      if (Math.abs(this.target.zoom - this.cam.zoom) < 0.001) this.target = null;
    }

    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    const tier = clampTier(this.tier);
    g.fillStyle = outsideColor(tier);
    g.fillRect(0, 0, this.w, this.h);

    g.save();
    g.translate(this.w / 2, this.h / 2);
    g.scale(this.cam.zoom, this.cam.zoom);
    g.translate(-this.cam.x, -this.cam.y);

    // office floor under the whole grid
    const size = this.worldSize();
    g.fillStyle = '#181425';
    g.fillRect(-GAP, -GAP, size + 2 * GAP, size + 2 * GAP);
    drawScenery(g, tier, -GAP, size + GAP, -GAP, size + GAP);

    for (let i = 0; i < workers; i++) {
      const { row, col } = seatFor(i);
      const x = col * PITCH;
      const y = row * PITCH;
      let pose = 0;
      let burning = false;
      const t = (now + phaseOffset(i)) % 1; // time since this worker's last burn tick
      if (t < 0.3) pose = t < 0.15 ? 1 : 2;
      burning = t < 0.2;
      g.drawImage(cubicleSprite(variantFor(i), pose, burning, isReplaced(i, replacedShare), tier, i), x, y);
    }

    // empty seats in the current grid
    g.fillStyle = '#3a4466';
    for (let i = workers; i < this.gridSize * this.gridSize; i++) {
      const { row, col } = seatFor(i);
      g.globalAlpha = 0.35;
      g.fillRect(col * PITCH, row * PITCH, TILE, TILE);
      g.globalAlpha = 1;
    }
    g.restore();

    // floating credit pops, in screen space so text stays crisp
    g.textAlign = 'center';
    this.pops = this.pops.filter((p) => now - p.born < 1);
    for (const p of this.pops) {
      const age = now - p.born;
      const s = this.toScreen(p.x + p.drift * age, p.y - age * 10);
      const px = Math.round(Math.max(8, Math.min(16, this.cam.zoom * 2.5)) * p.size);
      g.font = `${px}px "Press Start 2P", monospace`;
      g.globalAlpha = 1 - age;
      g.fillStyle = '#181425';
      g.fillText(p.text, s.x + 2, s.y + 2);
      g.fillStyle = p.color;
      g.fillText(p.text, s.x, s.y);
    }
    g.globalAlpha = 1;

    // MCP server rack, floating in the upper right corner of the view
    if (this.rackOnline !== null) {
      this.rackHeat = Math.max(0, this.rackHeat - dt * 0.3);
      drawRack(g, this.w - 12, 12, now, this.rackHeat, this.rackOnline);
    }
  }
}

/** Each worker burns on its own beat, spread across the second. */
function phaseOffset(i) {
  return ((i * 0.618034) % 1);
}
