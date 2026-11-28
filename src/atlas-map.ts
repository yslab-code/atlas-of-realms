// Canvas map projection, label placement, hit testing, and touch navigation.
import type { Game } from './rules.js';
import type { World, Region } from './world.js';
const paints = [
  '#b9bb8a',
  '#ceaa81',
  '#9eb4a0',
  '#c99e8a',
  '#afb4c3',
  '#c9bc89',
  '#a1bdb4',
  '#cfb696',
  '#adac8e',
  '#bea3ad',
  '#a8bad0',
  '#c1c4a1',
  '#b6ac8e',
  '#bca88c',
  '#96b9ac',
  '#bfa2a0',
  '#c1afcc',
  '#95afb9',
  '#c4bf94',
  '#b8b99d',
  '#cda994',
  '#a7b399',
  '#b6a7a2',
  '#a6bac1',
  '#c5b0a6',
  '#9ba996',
  '#b0a9ba',
  '#bcb79c',
  '#a4b7b3',
  '#c7bab1',
  '#b4ba92',
  '#b1adc2',
];
export const paint = (id: number) =>
  paints[((id % paints.length) + paints.length) % paints.length];
export class AtlasMap {
  private ctx: CanvasRenderingContext2D;
  private w: World | null = null;
  private paths: Path2D[] = [];
  private pointers = new Map<number, { x: number; y: number }>();
  private drag = false;
  private begin = [0, 0];
  private scale = 1;
  private cx = 0.5;
  private cy = 0.5;
  private width = 1;
  private height = 1;
  private anim = 0;
  private selected = -1;
  private territory = false;
  private inset = 0;
  private live: Game | null = null;
  private outline = new Path2D();
  private owners = '';
  private edges: {
    p: [number, number];
    q: [number, number];
    a: number;
    b: number;
  }[] = [];
  constructor(
    private el: HTMLCanvasElement,
    private select: (id: number) => void,
  ) {
    this.ctx = el.getContext('2d')!;
    new ResizeObserver(() => this.invalidate()).observe(el);
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.drag = false;
        this.begin = [e.clientX, e.clientY];
      } else this.drag = true;
    });
    el.addEventListener('pointermove', (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      const other = [...this.pointers.entries()].find(
        (p) => p[0] !== e.pointerId,
      )?.[1];
      const x = e.clientX,
        y = e.clientY;
      if (other) {
        const d = Math.hypot(old.x - other.x, old.y - other.y);
        if (d > 2) {
          this.pan((x - old.x) / 2, (y - old.y) / 2);
          this.zoom(
            Math.hypot(x - other.x, y - other.y) / d,
            (x + other.x) / 2,
            (y + other.y) / 2,
          );
        }
      } else if (
        this.drag ||
        Math.hypot(x - this.begin[0], y - this.begin[1]) > 4
      ) {
        this.drag = true;
        this.pan(x - old.x, y - old.y);
      }
      this.pointers.set(e.pointerId, { x, y });
    });
    el.addEventListener('pointerup', (e) => {
      if (this.pointers.size === 1 && !this.drag)
        this.tap(e.clientX, e.clientY);
      this.pointers.delete(e.pointerId);
    });
    el.addEventListener('pointercancel', (e) =>
      this.pointers.delete(e.pointerId),
    );
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY);
      },
      { passive: false },
    );
  }
  setWorld(w: World, inset = 0) {
    this.w = w;
    this.live = null;
    this.owners = '';
    this.inset = inset;
    this.scale = 1;
    this.cx = this.cy = 0.5;
    this.selected = -1;
    this.paths = w.regions.map((r) => {
      const p = new Path2D();
      for (const ring of [r.polygon, ...(r.holes ?? [])]) {
        for (const [i, point] of ring.entries()) {
          if (!i) p.moveTo(...point);
          else p.lineTo(...point);
        }
        p.closePath();
      }
      return p;
    });
    const edges = new Map<
      string,
      { p: [number, number]; q: [number, number]; a: number; b: number }
    >();
    for (const r of w.regions)
      for (const ring of [r.polygon, ...(r.holes ?? [])]) {
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i],
            q = ring[(i + 1) % ring.length];
          const a = p.join(','),
            b = q.join(','),
            key = a < b ? a + '|' + b : b + '|' + a;
          const edge = edges.get(key);
          if (edge) edge.b = r.id;
          else edges.set(key, { p, q, a: r.id, b: -1 });
        }
      }
    this.edges = [...edges.values()];
    this.updateBorders();
    this.invalidate();
  }
  private updateBorders() {
    if (!this.w) return;
    const key = this.w.regions.map((r) => r.owner).join(',');
    if (key === this.owners) return;
    this.owners = key;
    const outline = new Path2D();
    for (const e of this.edges)
      if (e.b < 0 || this.w.regions[e.a].owner !== this.w.regions[e.b].owner) {
        outline.moveTo(...e.p);
        outline.lineTo(...e.q);
      }
    this.outline = outline;
  }
  setGame(g: Game) {
    this.live = g;
    this.updateBorders();
    this.invalidate();
  }
  territoryView(terrain: boolean) {
    this.territory = terrain;
    this.invalidate();
  }
  highlight(id: number) {
    this.selected = id;
    this.invalidate();
  }
  setInset(inset: number) {
    this.inset = inset;
    this.invalidate();
  }
  focus(id: number) {
    const r = this.w?.regions[id];
    if (!r) return;
    this.cx = r.x;
    this.cy = r.y;
    this.scale = Math.max(2, this.scale);
    this.highlight(id);
  }
  reset() {
    this.cx = this.cy = 0.5;
    this.scale = 1;
    this.invalidate();
  }
  private dimensions() {
    const w = this.el.clientWidth,
      h = this.el.clientHeight;
    const space = this.inset * w;
    const base = Math.min((w - space) * 0.97, h * 1.67 * 0.91);
    this.width = base * this.scale;
    this.height = this.width / 1.67;
    return {
      w,
      h,
      ox: space + (w - space) / 2 - this.cx * this.width,
      oy: h / 2 - this.cy * this.height + 5,
    };
  }
  private pan(dx: number, dy: number) {
    this.cx = Math.max(-0.12, Math.min(1.12, this.cx - dx / this.width));
    this.cy = Math.max(-0.12, Math.min(1.12, this.cy - dy / this.height));
    this.invalidate();
  }
  zoom(
    factor: number,
    x = (this.el.clientWidth * (1 + this.inset)) / 2,
    y = this.el.clientHeight / 2,
  ) {
    const a = this.dimensions();
    const px = (x - a.ox) / this.width,
      py = (y - a.oy) / this.height;
    this.scale = Math.max(0.65, Math.min(12, this.scale * factor));
    const b = this.dimensions();
    this.pan(x - (b.ox + px * this.width), y - (b.oy + py * this.height));
    this.invalidate();
  }
  private tap(x: number, y: number) {
    if (!this.w) return;
    const { ox, oy } = this.dimensions();
    const nx = (x - ox) / this.width,
      ny = (y - oy) / this.height;
    const c = this.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const i = this.paths.findIndex((p) => c.isPointInPath(p, nx, ny));
    c.restore();
    if (i >= 0) this.select(i);
  }
  invalidate() {
    if (!this.anim)
      this.anim = requestAnimationFrame(() => {
        this.anim = 0;
        this.draw();
      });
  }
  private draw() {
    const world = this.w;
    if (!world) return;
    const c = this.ctx,
      { w, h, ox, oy } = this.dimensions(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr);
    if (this.el.width !== pw || this.el.height !== ph) {
      this.el.width = pw;
      this.el.height = ph;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#b6cbc0';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#526f612b';
    c.lineWidth = 0.7;
    c.beginPath();
    const pitch = Math.max(27, this.width / 12);
    for (let x = ox % pitch; x < w; x += pitch) {
      c.moveTo(x, 0);
      c.lineTo(x, h);
    }
    for (let y = oy % pitch; y < h; y += pitch) {
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.stroke();
    c.save();
    c.translate(ox, oy);
    c.scale(this.width, this.height);
    for (const [i, r] of world.regions.entries()) {
      c.fillStyle = this.territory
        ? /山|mountain/i.test(r.terrain)
          ? '#b6aa8e'
          : /林|forest/i.test(r.terrain)
            ? '#a6b391'
            : /沙|desert/i.test(r.terrain)
              ? '#d1bd93'
              : '#c4c497'
        : paint(r.owner);
      c.fill(this.paths[i]);
      c.strokeStyle = '#615f4c';
      c.lineWidth = (this.scale > 2 ? 0.88 : 0.58) / this.width;
      c.stroke(this.paths[i]);
    }
    c.beginPath();
    c.strokeStyle = '#6a8586';
    c.lineWidth = 1.1 / this.width;
    c.setLineDash([3 / this.width, 4 / this.width]);
    for (const [a, b] of world.seaLanes) {
      const u = world.regions[a],
        v = world.regions[b];
      c.moveTo(u.x, u.y);
      c.lineTo(v.x, v.y);
    }
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = '#5e6554';
    c.lineWidth = 1.35 / this.width;
    c.stroke(this.outline);
    for (const river of world.rivers ?? []) {
      if (river.length < 2) continue;
      c.beginPath();
      c.moveTo(...river[0]);
      for (let i = 1; i < river.length; i++) c.lineTo(...river[i]);
      c.strokeStyle = '#5e9098';
      c.lineWidth = 1.1 / this.width;
      c.stroke();
    }
    const g = this.live;
    if (g) {
      for (const t of g.trades) {
        if (t.buyer !== g.player && t.seller !== g.player) continue;
        c.beginPath();
        t.route.forEach((id, i) => {
          const r = world.regions[id];
          if (!i) c.moveTo(r.x, r.y);
          else c.lineTo(r.x, r.y);
        });
        c.strokeStyle = t.blocked === null ? '#447157' : '#9e5944';
        c.lineWidth = 1.9 / this.width;
        c.setLineDash([5 / this.width, 3 / this.width]);
        c.stroke();
        c.setLineDash([]);
      }
    }
    if (this.selected >= 0 && this.paths[this.selected]) {
      c.strokeStyle = '#fff8d3';
      c.lineWidth = 4 / this.width;
      c.stroke(this.paths[this.selected]);
      c.strokeStyle = '#623b22';
      c.lineWidth = 1.4 / this.width;
      c.stroke(this.paths[this.selected]);
    }
    c.restore();
    const x = (r: Region) => ox + r.x * this.width,
      y = (r: Region) => oy + r.y * this.height;
    const labels: { x: number; y: number; w: number }[] = [];
    const label = (
      s: string,
      xx: number,
      yy: number,
      size: number,
      force = false,
    ) => {
      if (xx < 0 || xx > w || yy < 12 || yy > h) return;
      c.font = '600 ' + size + 'px SimSun, "Noto Serif CJK SC", serif';
      const tw = c.measureText(s).width;
      if (
        !force &&
        labels.some(
          (l) =>
            Math.abs(l.x - xx) < (l.w + tw) / 2 + 4 &&
            Math.abs(l.y - yy) < size + 1,
        )
      )
        return;
      labels.push({ x: xx, y: yy, w: tw });
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 2.8;
      c.strokeStyle = '#ebe5ce';
      c.strokeText(s, xx, yy);
      c.fillStyle = '#2c3f33';
      c.fillText(s, xx, yy);
    };
    for (const r of world.regions) {
      const xx = x(r),
        yy = y(r);
      if (xx < 0 || xx > w || yy < 0 || yy > h) continue;
      if (r.terrain === '山地' && (this.scale > 1.4 || r.id % 3 === 0)) {
        c.strokeStyle = '#726955af';
        c.lineWidth = 0.85;
        c.beginPath();
        c.moveTo(xx - 5, yy + 1);
        c.lineTo(xx - 1.5, yy - 3);
        c.lineTo(xx + 1, yy);
        c.lineTo(xx + 2.5, yy - 2);
        c.lineTo(xx + 6, yy + 1);
        c.stroke();
      }
    }
    if (g) {
      for (const r of world.regions) {
        const p = g.provinces[r.id];
        if (!p.disaster) continue;
        const xx = x(r),
          yy = y(r);
        c.fillStyle = '#963e31';
        c.beginPath();
        c.moveTo(xx, yy - 5);
        c.lineTo(xx + 4.5, yy + 3.5);
        c.lineTo(xx - 4.5, yy + 3.5);
        c.closePath();
        c.fill();
        if (this.scale >= 2.3) label(p.disaster.kind, xx, yy - 7, 11);
      }
      for (const t of g.trades)
        if (
          (t.buyer === g.player || t.seller === g.player) &&
          t.blocked !== null &&
          world.regions[t.blocked]
        ) {
          const r = world.regions[t.blocked];
          label('× 断路', x(r), y(r) + 9, 12, true);
        }
    }
    for (const country of world.countries) {
      const r = world.regions[country.capital];
      if (!r) continue;
      const xx = x(r),
        yy = y(r);
      c.fillStyle = '#833d31';
      c.beginPath();
      c.moveTo(xx, yy - 3);
      c.lineTo(xx + 3, yy);
      c.lineTo(xx, yy + 3);
      c.lineTo(xx - 3, yy);
      c.closePath();
      c.fill();
      label(country.name, xx, yy - 6, this.scale > 1.8 ? 16 : 13);
    }
    if (this.scale >= 2.1)
      for (const r of world.regions) {
        const xx = x(r),
          yy = y(r);
        if (xx < 0 || xx > w || yy < 0 || yy > h) continue;
        if (r.port) {
          c.beginPath();
          c.strokeStyle = '#456e74';
          c.arc(xx, yy, 2.8, 0, Math.PI * 2);
          c.stroke();
        }
        if (r.river && !world.rivers?.length) {
          c.beginPath();
          c.moveTo(xx - 5, yy + 3);
          c.quadraticCurveTo(xx - 2, yy, xx, yy + 2);
          c.quadraticCurveTo(xx + 2, yy + 4, xx + 5, yy);
          c.strokeStyle = '#588a90';
          c.stroke();
        }
        if (this.scale >= 2.7 || r.id === this.selected)
          label(r.name, xx, yy + 12, 11);
      }
    const px = w - 39,
      py = Math.max(86, h * 0.21);
    c.fillStyle = '#3d564d';
    c.textAlign = 'center';
    c.font = '12px serif';
    c.fillText('北', px, py - 19);
    c.beginPath();
    c.moveTo(px, py - 15);
    c.lineTo(px - 5, py + 9);
    c.lineTo(px, py + 4);
    c.closePath();
    c.fill();
    c.strokeStyle = '#3d564d';
    c.beginPath();
    c.moveTo(px, py - 15);
    c.lineTo(px + 5, py + 9);
    c.lineTo(px, py + 4);
    c.stroke();
  }
}
