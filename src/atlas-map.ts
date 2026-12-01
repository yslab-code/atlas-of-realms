// Canvas map projection, six map layers, label collision avoidance, draft overlays, and touch navigation.
import {
  atWar,
  budgetCost,
  hasPact,
  march,
  provinceFood,
  seat,
  supplyRoute,
  type Game,
  type LegionKind,
} from './rules.js';
import { activeStoryLandmarks } from './stories.js';
import { atlas } from './geography.js';
import type { World, Region, Point } from './world.js';
import { AtlasPrint, terrainWash } from './cartography.js';
import { analyzeThreatLinks, findReliefSource, type ThreatLink } from './supply-view.js';
import { getMotionMode } from './prefs.js';

export type MapLayer =
  | 'political'
  | 'terrain'
  | 'diplomacy'
  | 'supply'
  | 'economy'
  | 'stability';

export interface DraftOverlay {
  source: number;
  target?: number;
  friendlyReach?: number[];
  hostileReach?: number[];
  passageReach?: number[];
  previewRoute?: number[];
}

export interface MapCue {
  kind: 'battle' | 'capture' | 'disaster' | 'upgrade' | 'diplomacy' | 'march' | 'siege' | 'tech' | 'ambition' | 'trade';
  region: number;
  from?: number;
  route?: number[];
  actorColor?: string;
  major?: boolean;
  isPlayerInvolved?: boolean;
  playerWon?: boolean;
  label: string;
}

const cueDurationMs: Record<MapCue['kind'], number> = {
  march: 600, trade: 700, battle: 780, capture: 600, siege: 720,
  disaster: 1100, upgrade: 1000, diplomacy: 850, tech: 1150, ambition: 1800,
};

function cuePriority(cue: MapCue): number {
  const battleResult = cue.kind === 'capture' ? 2 : cue.kind === 'battle' ? 1 : 0;
  return (cue.major ? 8 : 0) + (cue.isPlayerInvolved ? 4 : 0) + battleResult;
}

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

type Edge = { p: Point; q: Point; a: number; b: number };
function addEdge(path: Path2D, e: Edge) {
  path.moveTo(...e.p);
  path.lineTo(...e.q);
}

function surveyEdges(regions: Region[]): Edge[] {
  const spans: { p: Point; q: Point; owner: number; line: string; axis: 0 | 1 }[] = [];
  const stops = new Map<string, Set<number>>();
  const edges = new Map<string, Edge>();
  const register = (p: Point, q: Point, owner: number) => {
    const a = p.join(','),
      b = q.join(','),
      key = a < b ? a + '|' + b : b + '|' + a,
      prev = edges.get(key);
    if (prev) prev.b = owner;
    else edges.set(key, { p, q, a: owner, b: -1 });
  };
  for (const r of regions)
    for (const ring of [r.polygon, ...(r.holes ?? [])]) {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i],
          q = ring[(i + 1) % ring.length];
        if (p[0] !== q[0] && p[1] !== q[1]) {
          register(p, q, r.id);
          continue;
        }
        const axis: 0 | 1 = p[0] === q[0] ? 1 : 0,
          line = axis + ',' + p[1 - axis];
        const positions = stops.get(line) ?? new Set<number>();
        positions.add(p[axis]);
        positions.add(q[axis]);
        stops.set(line, positions);
        spans.push({ p, q, owner: r.id, line, axis });
      }
    }
  const sorted = new Map([...stops].map(([line, set]) => [line, [...set].sort((a, b) => a - b)]));
  for (const { p, q, owner, line, axis } of spans) {
    let last: Point = p[axis] < q[axis] ? p : q;
    const end = Math.max(p[axis], q[axis]);
    for (const pos of sorted.get(line)!) {
      if (pos <= last[axis]) continue;
      if (pos > end) break;
      const next: Point = axis === 0 ? [pos, p[1]] : [p[0], pos];
      register(last, next, owner);
      last = next;
    }
  }
  return [...edges.values()];
}

function terrainAnchor(r: Region) {
  let area = 0,
    sx = 0,
    sy = 0;
  const rings = [r.polygon, ...(r.holes ?? [])];
  for (const ring of rings)
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length],
        cross = p[0] * q[1] - q[0] * p[1];
      area += cross;
      sx += (p[0] + q[0]) * cross;
      sy += (p[1] + q[1]) * cross;
    }
  const seatPt: Point = [r.x, r.y],
    mid: Point = area ? [sx / (3 * area), sy / (3 * area)] : seatPt;
  let best = { x: r.x, y: r.y, radius: 0 };
  for (const [x, y] of [seatPt, mid, [(seatPt[0] + mid[0]) * 0.5, (seatPt[1] + mid[1]) * 0.5]]) {
    let d2 = Infinity,
      inside = false;
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length];
        if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
        const dx = b[0] - a[0],
          dy = (b[1] - a[1]) / 1.67,
          px = x - a[0],
          py = (y - a[1]) / 1.67;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
        d2 = Math.min(d2, (px - dx * t) ** 2 + (py - dy * t) ** 2);
      }
    if (inside && d2 > best.radius ** 2) best = { x, y, radius: Math.sqrt(d2) };
  }
  return best;
}

export class AtlasMap {
  private ctx: CanvasRenderingContext2D;
  private print: AtlasPrint;
  private w: World | null = null;
  private paths: Path2D[] = [];
  private pointers = new Map<number, { x: number; y: number }>();
  private drag = false;
  private multiTouch = false;
  private begin = [0, 0];
  private scale = 1;
  private cx = 0.5;
  private cy = 0.5;
  private width = 1;
  private height = 1;
  private anim = 0;
  private selected = -1;
  private layer: MapLayer = 'political';
  private inset = 0;
  private live: Game | null = null;
  private draftOverlay: DraftOverlay | null = null;
  private outline = new Path2D();
  private coast = new Path2D();
  private borders = new Path2D();
  private rivers = new Path2D();
  private roads = new Path2D();
  private terrainAreas = new Map<string, Path2D>();
  private ownerAreas = new Map<number, Path2D>();
  private relief: ReturnType<typeof terrainAnchor>[] = [];
  private foreignLand = new Path2D();
  private domain = new Path2D();
  private sheet = document.createElement('canvas');
  private sheetWindow: {
    x: number;
    y: number;
    width: number;
    height: number;
    dpr: number;
    scale: number;
    key: string;
  } | null = null;
  private zoomRedrawTimer = 0;
  private forces: {
    region: number;
    owner: number;
    troops: number;
    dispatchable: number;
    pending: number;
    kind?: LegionKind;
    lowMorale?: boolean;
    activeOp?: 'siege' | 'harass';
  }[] = [];
  private marches: { ids: number[]; own: boolean; pending: boolean }[] = [];
  private hungry: number[] = [];
  private owners = '';
  private edges: Edge[] = [];
  private cues: (MapCue & { started: number; duration: number })[] = [];
  private pulseTimer = 0;
  private ambientTimer = 0;
  private ambientUntil = 0;
  private plateStateSig = '';
  private cachedThreats: ThreatLink[] = [];
  private cachedThreatenedTrades = new Set<number>();
  private cachedDisconnected = new Set<number>();
  private cachedRelief: { open: boolean; route: number[]; blocks: number[] } | null = null;
  private tween: {
    startCx: number;
    startCy: number;
    startScale: number;
    targetCx: number;
    targetCy: number;
    targetScale: number;
    started: number;
    duration: number;
  } | null = null;

  triggerCues(list: MapCue[]) {
    const mode = getMotionMode();
    if (document.hidden || mode === 'off') {
      this.skipCues();
      return;
    }
    let visible = mode === 'major' ? list.filter(c => c.major) : list;
    if (visible.length > 14) {
      // Reserve the limited labels for important results, retaining settlement order on screen.
      const chosen = new Set([...visible].sort((a, b) => cuePriority(b) - cuePriority(a)).slice(0, 14));
      visible = visible.filter(c => chosen.has(c)).slice(0, 14);
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const stagger = mode === 'fast' ? 18 : 36;
    this.cues = visible.map((c, i) => ({
      ...c,
      started: now + i * stagger,
      duration: mode === 'fast' ? Math.round(cueDurationMs[c.kind] * 0.55) : cueDurationMs[c.kind],
    }));
    this.invalidate();
  }

  skipCues() {
    if (!this.cues.length) return;
    this.cues = [];
    this.invalidate();
  }

  hasActiveCues() {
    return this.cues.length > 0;
  }

  constructor(
    private el: HTMLCanvasElement,
    private select: (id: number, clientX?: number, clientY?: number) => void,
  ) {
    this.ctx = el.getContext('2d')!;
    this.print = new AtlasPrint(this.ctx);
    new ResizeObserver(() => this.invalidate()).observe(el);
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.drag = false;
        this.begin = [e.clientX, e.clientY];
      } else {
        this.drag = true;
        this.multiTouch = true;
      }
    });
    el.addEventListener('pointermove', (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      const other = [...this.pointers.entries()].find((p) => p[0] !== e.pointerId)?.[1];
      const x = e.clientX,
        y = e.clientY;
      if (other) {
        this.tween = null;
        this.multiTouch = true;
        this.drag = true;
        const d = Math.hypot(old.x - other.x, old.y - other.y);
        if (d > 2) {
          this.pan((x - old.x) / 2, (y - old.y) / 2);
          this.zoom(
            Math.hypot(x - other.x, y - other.y) / d,
            (x + other.x) / 2,
            (y + other.y) / 2,
          );
        }
      } else if (this.drag || Math.hypot(x - this.begin[0], y - this.begin[1]) > 6) {
        this.tween = null;
        this.drag = true;
        this.pan(x - old.x, y - old.y);
      }
      this.pointers.set(e.pointerId, { x, y });
    });
    const finishPointer = (e: PointerEvent, allowTap: boolean) => {
      if (allowTap && this.pointers.size === 1 && !this.drag && !this.multiTouch) {
        this.tap(e.clientX, e.clientY);
      }
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.multiTouch = false;
        this.drag = false;
      }
    };
    el.addEventListener('pointerup', (e) => finishPointer(e, true));
    el.addEventListener('pointercancel', (e) => finishPointer(e, false));
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.tween = null;
        this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY);
      },
      { passive: false },
    );
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.anim) cancelAnimationFrame(this.anim);
          this.anim = 0;
          clearTimeout(this.pulseTimer);
          this.pulseTimer = 0;
          this.cues = [];
        }
        this.syncAmbientTimer();
        this.invalidate();
      });
      document.addEventListener('atlas-motion-change', () => {
        const mode = getMotionMode();
        if (mode === 'off') {
          this.cues = [];
          clearTimeout(this.pulseTimer);
          this.pulseTimer = 0;
          if (this.tween) {
            this.cx = this.tween.targetCx;
            this.cy = this.tween.targetCy;
            this.scale = this.tween.targetScale;
            this.tween = null;
          }
        } else if (mode === 'major') {
          this.cues = this.cues.filter(cue => cue.major);
        }
        this.syncAmbientTimer();
        this.invalidate();
      });
    }
  }

  private syncAmbientTimer() {
    // Show a short burst after a decision or camera change, then leave the atlas still.
    this.ambientUntil = Date.now() + 3200;
    const visible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const want = Boolean(this.live && this.w && getMotionMode() === 'full' && this.scale >= 1.15 && visible);
    if (!want) {
      if (this.ambientTimer) {
        clearInterval(this.ambientTimer);
        this.ambientTimer = 0;
      }
      return;
    }
    if (!this.ambientTimer && typeof window !== 'undefined') {
      this.ambientTimer = window.setInterval(() => {
        if (!this.live || !this.w || getMotionMode() !== 'full' || this.scale < 1.15 || document.visibilityState === 'hidden') {
          this.syncAmbientTimer();
          return;
        }
        if (Date.now() >= this.ambientUntil) {
          clearInterval(this.ambientTimer);
          this.ambientTimer = 0;
          return;
        }
        this.invalidate();
      }, 140);
    }
  }

  setWorld(w: World, inset = 0) {
    this.tween = null;
    this.cues = [];
    if (this.pulseTimer) {
      clearTimeout(this.pulseTimer);
      this.pulseTimer = 0;
    }
    if (this.ambientTimer) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = 0;
    }
    this.w = w;
    this.live = null;
    this.draftOverlay = null;
    this.forces = [];
    this.marches = [];
    this.hungry = [];
    this.owners = '';
    this.sheetWindow = null;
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
    this.edges = surveyEdges(w.regions);
    this.roads = new Path2D();
    const crossings = new Map<number, { length: number; x: number; y: number; a: number; b: number }>();
    for (const e of this.edges) {
      if (e.b < 0 || !w.regions[e.a].neighbors.includes(e.b)) continue;
      const key = Math.min(e.a, e.b) * w.regions.length + Math.max(e.a, e.b);
      const length = Math.hypot(e.q[0] - e.p[0], (e.q[1] - e.p[1]) / 1.67);
      if (length > (crossings.get(key)?.length ?? 0)) {
        crossings.set(key, {
          length,
          x: (e.p[0] + e.q[0]) / 2,
          y: (e.p[1] + e.q[1]) / 2,
          a: e.a,
          b: e.b,
        });
      }
    }
    for (const crossing of crossings.values()) {
      const a = w.regions[crossing.a],
        b = w.regions[crossing.b];
      this.roads.moveTo(a.x, a.y);
      this.roads.lineTo(crossing.x, crossing.y);
      this.roads.lineTo(b.x, b.y);
    }
    this.coast = new Path2D();
    this.borders = new Path2D();
    this.rivers = new Path2D();
    this.domain = new Path2D();
    this.foreignLand = new Path2D();
    const land = atlas[w.options.scenario ?? '']?.land;
    for (const e of this.edges) {
      if (e.b >= 0) addEdge(this.borders, e);
      else if (![0, 1].some((v) => (e.p[0] === v && e.q[0] === v) || (e.p[1] === v && e.q[1] === v)))
        addEdge(land ? this.domain : this.coast, e);
    }
    if (land) {
      const cols = 176,
        rows = land.length,
        mask = new Uint8Array(cols * rows);
      land.forEach((runs, y) => {
        for (let i = 0; i < runs.length; i += 2) {
          if (!runs[i + 1]) continue;
          const left = runs[i],
            right = runs[i + 2] ?? cols;
          this.foreignLand.rect(left / cols, y / rows, (right - left) / cols, 1 / rows);
          mask.fill(1, y * cols + left, y * cols + right);
        }
      });
      const shore = (x: number, y: number, dx: number, dy: number) => {
        this.coast.moveTo(x / cols, y / rows);
        this.coast.lineTo((x + dx) / cols, (y + dy) / rows);
      };
      for (let i = 0; i < mask.length; i++)
        if (mask[i]) {
          const x = i % cols,
            y = Math.floor(i / cols);
          if (x > 0 && !mask[i - 1]) shore(x, y, 0, 1);
          if (x + 1 < cols && !mask[i + 1]) shore(x + 1, y, 0, 1);
          if (y > 0 && !mask[i - cols]) shore(x, y, 1, 0);
          if (y + 1 < rows && !mask[i + cols]) shore(x, y + 1, 1, 0);
        }
    }
    for (const course of w.rivers ?? []) {
      if (course.length < 2) continue;
      this.rivers.moveTo(...course[0]);
      for (let i = 1; i < course.length; i++) this.rivers.lineTo(...course[i]);
    }
    this.terrainAreas.clear();
    this.relief = w.regions.map(terrainAnchor);
    for (const r of w.regions) {
      const area = this.terrainAreas.get(r.terrain) ?? new Path2D();
      area.addPath(this.paths[r.id]);
      this.terrainAreas.set(r.terrain, area);
    }
    this.updateBorders();
    this.invalidate();
  }

  private updateBorders() {
    if (!this.w) return;
    const key = this.w.regions.map((r) => r.owner).join(',');
    if (key === this.owners) return;
    this.owners = key;
    this.sheetWindow = null;
    const outline = new Path2D();
    for (const e of this.edges)
      if (e.b >= 0 && this.w.regions[e.a].owner !== this.w.regions[e.b].owner) addEdge(outline, e);
    this.outline = outline;
    this.ownerAreas.clear();
    for (const r of this.w.regions) {
      const area = this.ownerAreas.get(r.owner) ?? new Path2D();
      area.addPath(this.paths[r.id]);
      this.ownerAreas.set(r.owner, area);
    }
  }

  private computePlateSig(g: Game | null): string {
    if (!g) return 'none';
    const owners = g.world.regions.map((r) => r.owner).join(',');
    const dip =
      this.layer === 'diplomacy'
        ? g.treaties.map((t) => `${t.a}-${t.b}-${t.kind}`).join(';') +
          '|' +
          (g.wars ?? []).map((w) => `${w.a}-${w.b}`).join(';')
        : '';
    const econ =
      this.layer === 'economy' || this.layer === 'stability' || this.layer === 'supply'
        ? g.provinces
            .map((p) => `${p.disaster?.kind ?? ''}:${p.morale}:${p.buildings.warehouse}:${p.buildings.market}:${p.buildings.farm}`)
            .join(',')
        : '';
    return `${g.turn}|${this.layer}|${owners}|${dip}|${econ}`;
  }

  private refreshReliefCache() {
    const g = this.live;
    if (g && this.selected >= 0 && this.w?.regions[this.selected]?.owner === g.player) {
      const selP = g.provinces[this.selected];
      if (selP && (selP.food < 12 || provinceFood(g, this.selected).balance < 0 || selP.disaster)) {
        this.cachedRelief = findReliefSource(g, this.selected, g.player);
        return;
      }
    }
    this.cachedRelief = null;
  }

  setGame(g: Game) {
    this.live = g;
    this.forces = [];
    this.marches = [];
    g.nations.forEach((n, owner) => {
      const provincial = new Map<
        number,
        {
          troops: number;
          dispatchable: number;
          pending: number;
          leadTroops: number;
          kind?: LegionKind;
          lowMorale: boolean;
          activeOp?: 'siege' | 'harass';
        }
      >();
      for (const a of n.armies) {
        if (a.troops <= 0) continue;
        const cur = provincial.get(a.region) ?? {
          troops: 0,
          dispatchable: 0,
          pending: 0,
          leadTroops: -1,
          lowMorale: false,
        };
        cur.troops += a.troops;
        if (a.target === null) cur.dispatchable += a.troops;
        else if (!(a.movedSteps && a.movedSteps > 0)) cur.pending += a.troops;
        if (a.troops > cur.leadTroops) {
          cur.leadTroops = a.troops;
          cur.kind = a.kind ?? 'infantry';
        }
        if ((a.morale ?? 80) < 50) cur.lowMorale = true;
        if (a.sieging !== undefined) cur.activeOp = 'siege';
        else if (a.harassing !== undefined && !cur.activeOp) cur.activeOp = 'harass';
        provincial.set(a.region, cur);

        if (a.target !== null && (owner === g.player || (a.movedSteps ?? 0) > 0)) {
          const ids = march(g, owner, a, a.target);
          if (ids.length > 1) {
            this.marches.push({
              ids,
              own: owner === g.player,
              pending: !(a.movedSteps && a.movedSteps > 0),
            });
          }
        }
      }
      for (const [region, info] of provincial) {
        this.forces.push({
          region,
          owner,
          troops: info.troops,
          dispatchable: info.dispatchable,
          pending: info.pending,
          kind: info.kind,
          lowMorale: info.lowMorale,
          activeOp: info.activeOp,
        });
      }
    });
    const areas = g.nations.map(() => 0);
    for (const r of g.world.regions) areas[r.owner]++;
    const funded = g.nations.map((n, id) => n.gold >= budgetCost(g, id, n.budgets, areas[id]));
    this.hungry = g.world.regions
      .filter((r) => provinceFood(g, r.id, funded[r.owner]).balance < 0)
      .map((r) => r.id);
    this.cachedThreats = analyzeThreatLinks(g, g.player);
    this.cachedThreatenedTrades = new Set<number>();
    for (const tl of this.cachedThreats) {
      for (const idx of tl.atRiskTradeIndices) this.cachedThreatenedTrades.add(idx);
    }
    this.cachedDisconnected = new Set<number>();
    const cap = seat(g, g.player);
    for (const r of g.world.regions) {
      if (r.owner !== g.player) continue;
      if (cap < 0 || supplyRoute(g, g.player, cap, r.id).length === 0) {
        this.cachedDisconnected.add(r.id);
      }
    }
    this.refreshReliefCache();
    this.updateBorders();
    const nextSig = this.computePlateSig(g);
    if (nextSig !== this.plateStateSig) {
      this.plateStateSig = nextSig;
      this.sheetWindow = null;
    }
    this.syncAmbientTimer();
    this.invalidate();
  }

  territoryView(terrain: boolean) {
    this.setLayer(terrain ? 'terrain' : 'political');
  }

  setLayer(layer: MapLayer) {
    if (this.layer === layer) return;
    this.layer = layer;
    this.sheetWindow = null;
    this.invalidate();
  }

  getLayer(): MapLayer {
    return this.layer;
  }

  setDraftOverlay(overlay: DraftOverlay | null) {
    this.draftOverlay = overlay;
    this.invalidate();
  }

  highlight(id: number) {
    if (this.selected !== id) this.syncAmbientTimer();
    this.selected = id;
    this.refreshReliefCache();
    if (this.layer === 'diplomacy') this.sheetWindow = null;
    this.invalidate();
  }

  setInset(inset: number) {
    this.inset = inset;
    this.invalidate();
  }

  private startCameraTween(targetCx: number, targetCy: number, targetScale: number) {
    const mode = getMotionMode();
    if (mode === 'off') {
      this.tween = null;
      this.cx = targetCx;
      this.cy = targetCy;
      this.scale = targetScale;
      this.syncAmbientTimer();
      this.invalidate();
      return;
    }
    this.tween = {
      startCx: this.cx,
      startCy: this.cy,
      startScale: this.scale,
      targetCx,
      targetCy,
      targetScale,
      started: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      duration: mode === 'fast' ? 150 : 260,
    };
    this.invalidate();
  }

  focus(id: number) {
    const r = this.w?.regions[id];
    if (!r) return;
    this.highlight(id);
    this.startCameraTween(r.x, r.y, Math.max(2, this.scale));
  }

  reset() {
    this.startCameraTween(0.5, 0.5, 1);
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
    this.syncAmbientTimer();
    this.invalidate();
  }

  /** Find dense city candidates near a tap point when zoomed out so ambiguous taps can disambiguate cleanly. */
  findNearbyRegions(clientX: number, clientY: number, radiusPx = 15): number[] {
    if (!this.w) return [];
    const { ox, oy } = this.dimensions();
    const rect = this.el.getBoundingClientRect();
    const lx = clientX - rect.left,
      ly = clientY - rect.top;
    const nx = (lx - ox) / this.width,
      ny = (ly - oy) / this.height;
    const c = this.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const hit = this.paths.findIndex((p) => c.isPointInPath(p, nx, ny));
    c.restore();
    if (hit < 0) return [];
    if (this.scale >= 1.8) return [hit];
    const near: { id: number; d: number }[] = [];
    for (const r of this.w.regions) {
      const rx = ox + r.x * this.width,
        ry = oy + r.y * this.height;
      const d = Math.hypot(rx - lx, ry - ly);
      if (d <= radiusPx) near.push({ id: r.id, d });
    }
    near.sort((a, b) => a.d - b.d);
    const ids = near.map((v) => v.id);
    if (!ids.includes(hit)) ids.unshift(hit);
    return ids;
  }

  private tap(clientX: number, clientY: number) {
    if (!this.w) return;
    const rect = this.el.getBoundingClientRect();
    const x = clientX - rect.left,
      y = clientY - rect.top;
    const { ox, oy } = this.dimensions();
    const nx = (x - ox) / this.width,
      ny = (y - oy) / this.height;
    const c = this.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const i = this.paths.findIndex((p) => c.isPointInPath(p, nx, ny));
    c.restore();
    if (i >= 0) this.select(i, clientX, clientY);
  }

  invalidate() {
    if (document.hidden) return;
    if (!this.anim)
      this.anim = requestAnimationFrame(() => {
        this.anim = 0;
        this.draw();
      });
  }

  private plateKey(): string {
    if (this.layer === 'diplomacy') {
      const focusOwner =
        this.selected >= 0 && this.w?.regions[this.selected]
          ? this.w.regions[this.selected].owner
          : (this.live?.player ?? 0);
      return `${this.layer}:${focusOwner}:${this.live?.turn ?? 0}`;
    }
    return `${this.layer}:${this.live?.turn ?? 0}`;
  }

  private drawPlate(c: CanvasRenderingContext2D, w: number, h: number, ox: number, oy: number, dpr: number) {
    const left = -ox,
      top = -oy,
      margin = 96;
    const key = this.plateKey();
    let v = this.sheetWindow;
    const needRebuild =
      !v ||
      v.key !== key ||
      v.dpr !== dpr ||
      left < v.x ||
      top < v.y ||
      left + w > v.x + v.width ||
      top + h > v.y + v.height;
    const scaleChanged = !!v && v.scale !== this.width;
    if (needRebuild) {
      clearTimeout(this.zoomRedrawTimer);
      v = {
        x: Math.floor(left) - margin,
        y: Math.floor(top) - margin,
        width: w + margin * 2 + 2,
        height: h + margin * 2 + 2,
        dpr,
        scale: this.width,
        key,
      };
      this.sheetWindow = v;
      this.sheet.width = Math.ceil(v.width * dpr);
      this.sheet.height = Math.ceil(v.height * dpr);
      const plate = this.sheet.getContext('2d')!;
      plate.setTransform(dpr, 0, 0, dpr, -v.x * dpr, -v.y * dpr);
      this.inkPlate(plate, v.x, v.y, v.width, v.height);
    } else if (scaleChanged && v) {
      const ratio = this.width / v.scale;
      c.drawImage(
        this.sheet,
        ox + v.x * ratio,
        oy + v.y * ratio,
        (this.sheet.width / dpr) * ratio,
        (this.sheet.height / dpr) * ratio,
      );
      clearTimeout(this.zoomRedrawTimer);
      this.zoomRedrawTimer = window.setTimeout(() => {
        this.sheetWindow = null;
        this.invalidate();
      }, 120);
      return;
    }
    const win = v!;
    c.drawImage(this.sheet, ox + win.x, oy + win.y, this.sheet.width / dpr, this.sheet.height / dpr);
  }

  private regionLayerColor(r: Region): string {
    const g = this.live;
    if (!g || this.layer === 'political') return paint(r.owner);
    if (this.layer === 'terrain') return terrainWash[r.terrain] ?? '#d6c6a5';
    if (this.layer === 'diplomacy') {
      const refOwner =
        this.selected >= 0 && this.w?.regions[this.selected]
          ? this.w.regions[this.selected].owner
          : g.player;
      if (r.owner === refOwner) return '#4d826c';
      if (hasPact(g, refOwner, r.owner, ['truce'])) return '#cca258';
      if (atWar(g, refOwner, r.owner)) return '#b55645';
      if (hasPact(g, refOwner, r.owner, ['alliance'])) return '#4b7b9e';
      if (hasPact(g, refOwner, r.owner, ['trade', 'passage'])) return '#79a68a';
      if (hasPact(g, refOwner, r.owner, ['peace'])) return '#c7ba8b';
      return '#cfc8b4';
    }
    if (this.layer === 'supply') {
      const p = g.provinces[r.id];
      if (p.disaster?.kind === '洪水' || p.disaster?.kind === '风暴') return '#944a3c';
      if (r.owner !== g.player) return '#cfc7b2';
      if (this.hungry.includes(r.id)) return '#cc7654';
      const cap = seat(g, g.player);
      const connected = cap >= 0 && supplyRoute(g, g.player, cap, r.id).length > 0;
      return connected ? '#7da685' : '#bf9a5c';
    }
    if (this.layer === 'economy') {
      if (r.owner !== g.player) return '#cfc7b2';
      const food = provinceFood(g, r.id);
      const bSum = Object.values(g.provinces[r.id].buildings).reduce((s, v) => s + (v ?? 0), 0);
      const score = food.harvest + bSum * 8;
      return score >= 52 ? '#5d8e66' : score >= 32 ? '#8ead84' : '#c7c19e';
    }
    // stability
    if (r.owner !== g.player) return '#cfc7b2';
    const p = g.provinces[r.id];
    if (p.disaster) return '#a85643';
    if (p.morale < 50) return '#c98a5f';
    if (p.morale < 70) return '#bdbe93';
    return '#6b9d75';
  }

  private inkPlate(c: CanvasRenderingContext2D, left: number, top: number, w: number, h: number) {
    const world = this.w!;
    c.save();
    c.scale(this.width, this.height);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const [width, color] of [
      [13, '#a2bdb6'],
      [11.2, '#c8d9cd'],
      [6.5, '#9eb8ae'],
      [5, '#d6e1cc'],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = width / this.width;
      c.stroke(this.coast);
    }
    c.fillStyle = '#dad5c3';
    c.fill(this.foreignLand);
    if (this.layer === 'terrain') {
      for (const [terrain, area] of this.terrainAreas) {
        c.fillStyle = terrainWash[terrain] ?? '#d6c6a5';
        c.fill(area);
      }
    } else if (this.layer === 'political' || !this.live) {
      for (const [owner, area] of this.ownerAreas) {
        c.fillStyle = paint(owner);
        c.fill(area);
      }
    } else {
      for (const r of world.regions) {
        c.fillStyle = this.regionLayerColor(r);
        c.fill(this.paths[r.id]);
      }
      if (this.live && this.layer === 'diplomacy') {
        const refOwner =
          this.selected >= 0 && world.regions[this.selected]
            ? world.regions[this.selected].owner
            : this.live.player;
        for (const r of world.regions) {
          if (r.owner === refOwner) continue;
          if (atWar(this.live, refOwner, r.owner)) {
            c.strokeStyle = 'rgba(155, 42, 30, 0.85)';
            c.lineWidth = 1.7 / this.width;
            c.setLineDash([4 / this.width, 3 / this.width]);
            c.stroke(this.paths[r.id]);
            c.setLineDash([]);
          } else if (hasPact(this.live, refOwner, r.owner, ['alliance'])) {
            c.strokeStyle = 'rgba(34, 82, 118, 0.85)';
            c.lineWidth = 1.9 / this.width;
            c.stroke(this.paths[r.id]);
          }
        }
      } else if (this.live && this.layer === 'supply') {
        const cap = seat(this.live, this.live.player);
        for (const r of world.regions) {
          const p = this.live.provinces[r.id];
          const isFlood = p.disaster?.kind === '洪水' || p.disaster?.kind === '风暴';
          const isDisconnected = r.owner === this.live.player && this.cachedDisconnected.has(r.id);
          if (!isFlood && !isDisconnected && !this.hungry.includes(r.id)) continue;
          c.strokeStyle = isFlood ? 'rgba(130, 36, 28, 0.8)' : 'rgba(132, 74, 30, 0.72)';
          c.lineWidth = 1.2 / this.width;
          c.setLineDash([2.5 / this.width, 2.5 / this.width]);
          c.stroke(this.paths[r.id]);
          c.setLineDash([]);
        }
      } else if (this.live && (this.layer === 'economy' || this.layer === 'stability')) {
        // Non-hue accessibility marks for colorblind players
        for (const r of world.regions) {
          if (r.owner !== this.live.player) continue;
          const p = this.live.provinces[r.id];
          const troubled =
            this.layer === 'stability'
              ? Boolean(p.disaster || p.morale < 50)
              : provinceFood(this.live, r.id).harvest + Object.values(p.buildings).reduce((s, v) => s + (v ?? 0), 0) * 8 >= 52;
          if (!troubled) continue;
          c.save();
          c.strokeStyle = this.layer === 'stability' ? 'rgba(116, 38, 28, 0.45)' : 'rgba(34, 78, 52, 0.38)';
          c.lineWidth = (this.layer === 'stability' ? 1.5 : 1.1) / this.width;
          c.setLineDash(this.layer === 'stability' ? [2 / this.width, 2 / this.width] : [1 / this.width, 2.2 / this.width]);
          c.stroke(this.paths[r.id]);
          c.setLineDash([]);
          c.restore();
        }
      }
    }
    c.lineCap = 'butt';
    c.strokeStyle = this.layer === 'terrain' ? 'rgba(95,88,65,.46)' : 'rgba(91,85,64,.58)';
    c.lineWidth = (this.scale > 2 ? 0.8 : 0.62) / this.width;
    c.stroke(this.borders);
    c.stroke(this.domain);
    c.strokeStyle = '#576e63';
    c.lineWidth = 1.25 / this.width;
    c.stroke(this.coast);
    c.beginPath();
    c.strokeStyle = '#527d80';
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
    c.strokeStyle = this.layer === 'terrain' ? 'rgba(112,81,55,.72)' : '#645f4f';
    c.lineWidth = 1.45 / this.width;
    c.stroke(this.outline);
    if (this.scale >= 2.7) {
      c.strokeStyle = 'rgba(103,79,48,.55)';
      c.lineWidth = 0.9 / this.width;
      c.setLineDash([2 / this.width, 2.2 / this.width]);
      c.stroke(this.roads);
      c.setLineDash([]);
    }
    c.strokeStyle = '#5e8e92';
    c.lineWidth = (this.scale > 2 ? 2.1 : 1.45) / this.width;
    c.stroke(this.rivers);
    if (this.scale > 2) {
      c.strokeStyle = '#bdd1bc';
      c.lineWidth = 0.62 / this.width;
      c.stroke(this.rivers);
    }
    c.restore();
    const showRelief = this.layer === 'terrain' ? 0.94 : 0.73;
    c.globalAlpha = showRelief;
    for (const r of world.regions) {
      if (
        this.layer !== 'terrain' &&
        this.scale < 1.65 &&
        (r.terrain === '平原' || r.terrain === '河谷' || (r.terrain === '丘陵' && r.id % 3 !== 0))
      )
        continue;
      const anchor = this.relief[r.id],
        xx = anchor.x * this.width,
        yy = anchor.y * this.height;
      const radius = anchor.radius * this.width;
      if (xx + radius < left || xx - radius > left + w || yy + radius < top || yy - radius > top + h) continue;
      const size = Math.min(
        radius * 2.08,
        (this.layer === 'terrain' ? 33 : 26) * Math.min(1.45, Math.sqrt(this.scale)),
      );
      if (size < 8.5) continue;
      this.print.stamp(c, r.terrain, xx, yy, size);
      if (radius > 47 && this.scale > 2.4) {
        const direction = r.id % 2 === 0 ? 1 : -1;
        this.print.stamp(c, r.terrain, xx + radius * 0.53, yy + radius * 0.21 * direction, size * 0.64);
        this.print.stamp(c, r.terrain, xx - radius * 0.52, yy - radius * 0.22 * direction, size * 0.72);
      }
    }
    c.globalAlpha = 1;
  }

  private drawArrow(
    c: CanvasRenderingContext2D,
    pts: Region[],
    color: string,
    dash: number[],
    widthPx: number,
  ) {
    if (pts.length < 2) return;
    c.strokeStyle = color;
    c.lineWidth = widthPx / this.width;
    c.setLineDash(dash.map((d) => d / this.width));
    c.beginPath();
    pts.forEach((r, i) => (i ? c.lineTo(r.x, r.y) : c.moveTo(r.x, r.y)));
    c.stroke();
    c.setLineDash([]);
    const end = pts[pts.length - 1],
      prev = pts[pts.length - 2];
    const angle = Math.atan2((end.y - prev.y) * this.height, (end.x - prev.x) * this.width);
    const tipX = end.x - (Math.cos(angle) * 6) / this.width,
      tipY = end.y - (Math.sin(angle) * 6) / this.height;
    c.beginPath();
    c.moveTo(tipX, tipY);
    for (const offset of [-0.54, 0.54]) {
      c.lineTo(
        tipX - (7 * Math.cos(angle + offset)) / this.width,
        tipY - (7 * Math.sin(angle + offset)) / this.height,
      );
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  private draw() {
    const world = this.w;
    if (!world) return;
    if (this.tween) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const t = Math.max(0, Math.min(1, (now - this.tween.started) / this.tween.duration));
      const ease = 1 - Math.pow(1 - t, 3);
      this.cx = this.tween.startCx + (this.tween.targetCx - this.tween.startCx) * ease;
      this.cy = this.tween.startCy + (this.tween.targetCy - this.tween.startCy) * ease;
      this.scale = this.tween.startScale + (this.tween.targetScale - this.tween.startScale) * ease;
      if (t >= 1) {
        this.tween = null;
        this.syncAmbientTimer();
      } else this.invalidate();
    }
    const c = this.ctx,
      { w, h, ox, oy } = this.dimensions(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    if (w <= 0 || h <= 0 || this.width <= 0) return;
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr);
    if (this.el.width !== pw || this.el.height !== ph) {
      this.el.width = pw;
      this.el.height = ph;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#b9cdca';
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(ox % 160, oy % 112);
    c.fillStyle = this.print.waves;
    c.fillRect(-160, -112, w + 320, h + 224);
    c.restore();
    c.strokeStyle = 'rgba(62,91,78,.14)';
    c.lineWidth = 0.65;
    c.beginPath();
    const pitch = this.width / (this.scale > 3 ? 24 : 12);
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
    this.drawPlate(c, w, h, ox, oy, dpr);
    c.translate(ox, oy);
    c.scale(this.width, this.height);
    const g = this.live;
    const threats = this.cachedThreats;
    const threatenedTrades = this.cachedThreatenedTrades;
    if (g) {
      g.trades.forEach((t, idx) => {
        if (t.buyer !== g.player && t.seller !== g.player) return;
        const atRisk = threatenedTrades.has(idx);
        c.beginPath();
        t.route.forEach((id, i) => {
          const r = world.regions[id];
          if (!i) c.moveTo(r.x, r.y);
          else c.lineTo(r.x, r.y);
        });
        c.strokeStyle = atRisk ? '#c9521e' : t.blocked === null ? '#447157' : '#9e5944';
        c.lineWidth = (atRisk ? 2.5 : 1.9) / this.width;
        c.setLineDash((atRisk ? [6, 2.5] : [5, 3]).map((v) => v / this.width));
        c.stroke();
        c.setLineDash([]);
      });
    }

    // Draw reachable target rings / lines when player selects an owned city with troops
    if (this.draftOverlay && world.regions[this.draftOverlay.source]) {
      const src = world.regions[this.draftOverlay.source];
      const drawReach = (ids: number[] | undefined, color: string, dash: number[]) => {
        if (!ids?.length) return;
        c.strokeStyle = color;
        c.lineWidth = 1.6 / this.width;
        c.setLineDash(dash.map((d) => d / this.width));
        for (const tid of ids) {
          const dst = world.regions[tid];
          if (!dst) continue;
          c.beginPath();
          c.moveTo(src.x, src.y);
          c.lineTo(dst.x, dst.y);
          c.stroke();
        }
        c.setLineDash([]);
      };
      drawReach(this.draftOverlay.friendlyReach, 'rgba(34, 108, 72, 0.72)', []);
      drawReach(this.draftOverlay.hostileReach, 'rgba(166, 62, 46, 0.75)', [4, 3]);
      drawReach(this.draftOverlay.passageReach, 'rgba(46, 98, 138, 0.75)', [2, 3]);
    }

    for (const route of this.marches) {
      const points = route.ids.map((id) => world.regions[id]);
      this.drawArrow(c, points, route.own ? '#244e61' : '#8e4b3d', route.pending ? [5, 2.5] : [4, 3], 1.7);
    }

    if (this.draftOverlay?.previewRoute && this.draftOverlay.previewRoute.length >= 2) {
      const pts = this.draftOverlay.previewRoute.map((id) => world.regions[id]);
      this.drawArrow(c, pts, '#1b4958', [], 2.9);
    }

    if (g && threats.length) {
      for (const tl of threats) {
        const fromReg = world.regions[tl.from];
        const gate = world.regions[tl.target];
        if (!gate) continue;
        if (fromReg && fromReg.id !== gate.id) {
          this.drawArrow(c, [fromReg, gate], '#b8291d', tl.kind === 'siege' ? [2.5, 2.5] : [6, 2.5], 2.4);
        }
        if (tl.atRiskSupply.length) {
          c.strokeStyle = 'rgba(196, 122, 32, 0.86)';
          c.lineWidth = 1.9 / this.width;
          c.setLineDash([3.5 / this.width, 2.8 / this.width]);
          for (const rid of tl.atRiskSupply) {
            const dst = world.regions[rid];
            if (!dst) continue;
            c.beginPath();
            c.moveTo(gate.x, gate.y);
            c.lineTo(dst.x, dst.y);
            c.stroke();
          }
          c.setLineDash([]);
        }
        if (this.paths[tl.target]) {
          c.strokeStyle = '#b03425';
          c.lineWidth = 2.6 / this.width;
          c.setLineDash([4 / this.width, 2.5 / this.width]);
          c.stroke(this.paths[tl.target]);
          c.setLineDash([]);
        }
      }
    }

    if (g && this.selected >= 0 && world.regions[this.selected]?.owner === g.player) {
      const relief = this.cachedRelief;
      if (relief) {
        if (relief.open && relief.route.length >= 2) {
          const pts = relief.route.map((id) => world.regions[id]).filter(Boolean);
          this.drawArrow(c, pts, '#276e49', [5, 3], 2.3);
        } else if (!relief.open && relief.blocks.length) {
          c.strokeStyle = '#a83324';
          c.lineWidth = 2.5 / this.width;
          c.setLineDash([3 / this.width, 2.5 / this.width]);
          for (const bid of relief.blocks) {
            if (this.paths[bid]) c.stroke(this.paths[bid]);
          }
          c.setLineDash([]);
        }
      }
    }

    if (g?.story?.id === 'tutorial' && !g.story.ended && g.story.landmarks.length >= 3) {
      const [city, gate, source] = g.story.landmarks;
      const routeBlocked = this.cachedDisconnected.has(source);
      const reduceMotion =
        getMotionMode() === 'off' ||
        (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      const pulse = !reduceMotion && Date.now() < this.ambientUntil;
      const phase = pulse ? (Date.now() % 1600) / 1600 : 0;
      if (routeBlocked) {
        const pts = [source, gate, city].map((id) => world.regions[id]).filter(Boolean);
        if (pts.length >= 2) {
          c.save();
          c.lineDashOffset = (-phase * 24) / this.width;
          this.drawArrow(c, pts, '#9f4a36', [5, 3], 2.2);
          c.restore();
        }
      }
      const focusId = this.selected < 0 ? city : routeBlocked ? gate : city;
      const focusReg = world.regions[focusId];
      if (focusReg) {
        const rPx = (11 + phase * 12) / this.width;
        c.save();
        c.strokeStyle = `rgba(179, 54, 34, ${1 - phase * 0.75})`;
        c.lineWidth = 2.2 / this.width;
        c.beginPath();
        c.ellipse(focusReg.x, focusReg.y, rPx, rPx * 1.67, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      if (pulse && !this.pulseTimer) {
        this.pulseTimer = window.setTimeout(() => {
          this.pulseTimer = 0;
          this.invalidate();
        }, 90);
      }
    } else if (this.pulseTimer) {
      clearTimeout(this.pulseTimer);
      this.pulseTimer = 0;
    }

    if (this.selected >= 0 && this.paths[this.selected]) {
      c.strokeStyle = '#fff8d3';
      c.lineWidth = 4 / this.width;
      c.stroke(this.paths[this.selected]);
      c.strokeStyle = '#623b22';
      c.lineWidth = 1.4 / this.width;
      c.stroke(this.paths[this.selected]);
    }
    if (this.draftOverlay?.target !== undefined && this.paths[this.draftOverlay.target]) {
      c.strokeStyle = '#d4a14a';
      c.lineWidth = 3 / this.width;
      c.stroke(this.paths[this.draftOverlay.target]);
    }
    c.restore();

    c.save();
    c.translate(ox % 160, oy % 112);
    c.fillStyle = this.print.paper;
    c.fillRect(-160, -112, w + 320, h + 224);
    c.restore();
    if (g) {
      const seasonTints = [
        'rgba(108, 166, 122, 0.05)',
        'rgba(214, 174, 88, 0.05)',
        'rgba(198, 132, 68, 0.06)',
        'rgba(116, 146, 174, 0.08)',
      ];
      c.fillStyle = seasonTints[(g.turn - 1) % 4];
      c.fillRect(0, 0, w, h);
    }

    const sx = (r: Region) => ox + r.x * this.width,
      sy = (r: Region) => oy + r.y * this.height;

    // Unified screen-space collision boxes for BOTH city labels AND force pills
    const boxes: { x: number; y: number; w: number; h: number }[] = [];
    const overlaps = (cx: number, cy: number, bw: number, bh: number) =>
      boxes.some((b) => Math.abs(b.x - cx) < (b.w + bw) * 0.5 + 3 && Math.abs(b.y - cy) < (b.h + bh) * 0.5 + 2);

    const drawTextLabel = (
      s: string,
      xx: number,
      yy: number,
      size: number,
      force = false,
      allowShift = false,
    ): boolean => {
      if (xx < 6 || xx > w - 6 || yy < 12 || yy > h - 6) return false;
      c.font = '600 ' + size + 'px SimSun, "Noto Serif CJK SC", serif';
      const tw = c.measureText(s).width;
      const candidates = allowShift
        ? [
            [xx, yy],
            [xx, yy - 25],
            [xx + 22, yy - 6],
            [xx - 22, yy - 6],
          ]
        : [[xx, yy]];
      let chosen: [number, number] | null = null;
      for (const [cx, cy] of candidates) {
        if (cx < 8 || cx > w - 8 || cy < 14 || cy > h - 6) continue;
        if (force || !overlaps(cx, cy - size * 0.3, tw, size + 2)) {
          chosen = [cx, cy];
          break;
        }
      }
      if (!chosen) return false;
      const [fx, fy] = chosen;
      boxes.push({ x: fx, y: fy - size * 0.3, w: tw, h: size + 2 });
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 2.8;
      c.strokeStyle = '#ebe5ce';
      c.strokeText(s, fx, fy);
      c.fillStyle = '#2c3f33';
      c.fillText(s, fx, fy);
      return true;
    };

    // Draw disasters & blocked trades
    if (g) {
      for (const r of world.regions) {
        const p = g.provinces[r.id];
        if (!p.disaster) continue;
        const xx = sx(r),
          yy = sy(r);
        c.fillStyle = '#963e31';
        c.beginPath();
        c.moveTo(xx, yy - 5);
        c.lineTo(xx + 4.5, yy + 3.5);
        c.lineTo(xx - 4.5, yy + 3.5);
        c.closePath();
        c.fill();
        if (this.scale >= 2.3) drawTextLabel(p.disaster.kind, xx, yy - 7, 11);
      }
      for (const t of g.trades)
        if ((t.buyer === g.player || t.seller === g.player) && t.blocked !== null && world.regions[t.blocked]) {
          const r = world.regions[t.blocked];
          drawTextLabel('× 断路', sx(r), sy(r) + 9, 12, true);
        }
      for (const tl of threats) {
        const r = world.regions[tl.target];
        if (!r) continue;
        const tx = sx(r) - 11,
          ty = sy(r) - 10;
        if (tx < -10 || tx > w + 10 || ty < 0 || ty > h) continue;
        if (overlaps(tx, ty, 12, 12)) continue;
        boxes.push({ x: tx, y: ty, w: 12, h: 12 });
        c.fillStyle = '#9e2b1f';
        c.strokeStyle = '#fff3d6';
        c.lineWidth = 1;
        c.fillRect(tx - 6, ty - 6, 12, 12);
        c.strokeRect(tx - 6, ty - 6, 12, 12);
        c.fillStyle = '#fff5dc';
        c.font = '700 8.5px "Noto Serif CJK SC", SimSun, serif';
        c.textAlign = 'center';
        c.fillText('危', tx, ty + 3);
      }
      if (g.story?.id === 'tutorial' && !g.story.ended && g.story.landmarks.length >= 3) {
        const tags: [number, string, string][] = [
          [g.story.landmarks[0], '缺粮', '#9e382b'],
          [g.story.landmarks[1], '关隘', '#7a541f'],
          [g.story.landmarks[2], '粮源', '#286446'],
        ];
        for (const [rid, lbl, bg] of tags) {
          const r = world.regions[rid];
          if (!r) continue;
          const bx = sx(r),
            by = sy(r) - 18;
          if (bx < 12 || bx > w - 12 || by < 12 || by > h - 6) continue;
          c.fillStyle = bg;
          c.fillRect(bx - 13, by - 7, 26, 13);
          c.strokeStyle = '#f6edd5';
          c.lineWidth = 0.8;
          c.strokeRect(bx - 13, by - 7, 26, 13);
          c.fillStyle = '#fff8e6';
          c.font = '700 8.5px "Noto Serif CJK SC", SimSun, serif';
          c.textAlign = 'center';
          c.fillText(lbl, bx, by + 2.8);
        }
      }
    }

    // Build region priority list for collision-free placement of capitals, landmarks, force pills, and city names
    const capitals = new Set(world.countries.map((co) => (g ? seat(g, co.id) : co.capital)));
    const landmarks = new Set(g?.story && !g.story.ended ? activeStoryLandmarks(g) : []);
    const forceMap = new Map<number, typeof this.forces>();
    for (const f of this.forces) {
      const list = forceMap.get(f.region) ?? [];
      list.push(f);
      forceMap.set(f.region, list);
    }

    const priorityOf = (r: Region): number => {
      if (r.id === this.selected || r.id === this.draftOverlay?.source || r.id === this.draftOverlay?.target) return 100;
      if (landmarks.has(r.id)) return 80;
      if (capitals.has(r.id)) return 70;
      if (r.hub) return 55;
      if (forceMap.has(r.id)) return 45;
      return 10;
    };
    const orderedRegions = world.regions.slice().sort((a, b) => priorityOf(b) - priorityOf(a) || a.id - b.id);

    // 1. Place capital stamps & high-priority country names + force pills first so they reserve their boxes cleanly
    for (const country of world.countries) {
      const rid = g ? seat(g, country.id) : country.capital;
      const r = world.regions[rid];
      if (!r) continue;
      const xx = sx(r),
        yy = sy(r);
      if (xx < 0 || xx > w || yy < 0 || yy > h) continue;
      if (this.scale >= 1.65 || world.countries.length < 9) {
        this.print.stamp(c, '都城', xx, yy, this.scale > 2 ? 33 : 25);
        drawTextLabel(country.name, xx, yy - 13, this.scale > 1.8 ? 15 : 13);
      } else {
        c.fillStyle = '#f4e3bb';
        c.strokeStyle = '#864c39';
        c.lineWidth = 1.3;
        c.beginPath();
        c.arc(xx, yy, 3.1, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#92563d';
        c.fillRect(xx - 1.1, yy - 1.1, 2.2, 2.2);
        drawTextLabel(country.name, xx, yy - 7, 13);
      }
    }

    // 2. Ports, landmarks, famine indicators
    if (this.scale >= 2.1) {
      for (const r of world.regions) {
        const xx = sx(r),
          yy = sy(r);
        if (xx < 0 || xx > w || yy < 0 || yy > h) continue;
        if (r.port) {
          const capital = capitals.has(r.id);
          this.print.stamp(c, '海港', xx + (capital ? 11 : 0), yy + (capital ? 5 : 0), this.scale > 3 ? 29 : 21);
        }
        if (r.river && !world.rivers?.length) {
          c.beginPath();
          c.moveTo(xx - 5, yy + 3);
          c.quadraticCurveTo(xx - 2, yy, xx, yy + 2);
          c.quadraticCurveTo(xx + 2, yy + 4, xx + 5, yy);
          c.strokeStyle = '#588a90';
          c.stroke();
        }
      }
    }

    if (g) {
      const visible = (xx: number, yy: number) => xx >= -12 && xx <= w + 12 && yy >= 0 && yy <= h;
      const sealGlyph: Record<string, string> = { granary: '粮', commerce: '商', bastion: '关', academy: '文' };
      for (const r of world.regions) {
        const p = g.provinces[r.id];
        const tier = p?.cityTier ?? 0;
        const xx = sx(r),
          yy = sy(r);
        if (!visible(xx, yy)) continue;
        if ((p?.siegeDamage ?? 0) > 0) {
          c.save();
          c.strokeStyle = '#9c3024';
          c.lineWidth = 1.6;
          c.setLineDash([3, 2]);
          c.beginPath();
          c.arc(xx, yy, 8.5 + (p.siegeDamage ?? 0) * 1.5, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        if (tier >= 3 && this.scale >= 1.75 && !capitals.has(r.id)) {
          const half = tier >= 5 ? 6.5 : 5;
          c.strokeStyle = tier >= 5 ? '#b37e24' : '#6c5a3e';
          c.lineWidth = tier >= 5 ? 1.4 : 1;
          c.strokeRect(xx - half, yy - half, half * 2, half * 2);
          if (tier >= 5) c.strokeRect(xx - half - 2, yy - half - 2, half * 2 + 4, half * 2 + 4);
        }
        if (tier < 4) continue;
        if (tier >= 6 && p.citySeal) {
          c.fillStyle = '#9b3328';
          c.fillRect(xx - 15, yy - 6, 11, 11);
          c.strokeStyle = '#f5e4b8';
          c.lineWidth = 0.8;
          c.strokeRect(xx - 15, yy - 6, 11, 11);
          c.fillStyle = '#fff5dc';
          c.font = '700 8px "Noto Serif CJK SC", SimSun, serif';
          c.textAlign = 'center';
          c.fillText(sealGlyph[p.citySeal] ?? '名', xx - 9.5, yy + 2.5);
        } else if (this.scale >= 1.9 && !capitals.has(r.id)) {
          c.fillStyle = tier >= 5 ? '#c89b3c' : '#7b6440';
          c.beginPath();
          c.arc(xx - 9, yy, tier >= 5 ? 3 : 2.3, 0, Math.PI * 2);
          c.fill();
        }
      }
      for (const id of landmarks) {
        const r = world.regions[id];
        if (!r) continue;
        const xx = sx(r) - 9,
          yy = sy(r) - 8;
        if (!visible(xx, yy)) continue;
        c.fillStyle = '#f4d995';
        c.strokeStyle = '#755a20';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(xx, yy - 5);
        c.lineTo(xx + 4, yy);
        c.lineTo(xx, yy + 5);
        c.lineTo(xx - 4, yy);
        c.closePath();
        c.fill();
        c.stroke();
      }
      for (const id of this.hungry) {
        const r = world.regions[id];
        if (this.scale < 1.6 && r.owner !== g.player) continue;
        const xx = sx(r) - 9,
          yy = sy(r) + 5;
        if (!visible(xx, yy) || overlaps(xx, yy, 8, 10)) continue;
        boxes.push({ x: xx, y: yy, w: 8, h: 10 });
        c.fillStyle = '#963e31';
        c.fillRect(xx - 3.5, yy - 4, 7, 9);
        c.fillStyle = '#fff2d4';
        c.fillRect(xx - 0.7, yy - 2.8, 1.4, 4.1);
        c.fillRect(xx - 0.7, yy + 2.3, 1.4, 1.4);
      }
      for (const m of g.mandates ?? []) {
        if (m.status !== 'active') continue;
        if ((m.nation ?? g.player) !== g.player) continue;
        const r = world.regions[m.regionId];
        if (!r || r.owner !== g.player) continue;
        const mx = sx(r) + 11,
          my = sy(r) + 8;
        if (!visible(mx, my) || overlaps(mx, my, 12, 12)) continue;
        boxes.push({ x: mx, y: my, w: 12, h: 12 });
        const glyph =
          m.kind === 'relief_commission'
            ? '赈'
            : m.kind === 'tax_remission'
              ? '免'
              : m.kind === 'frontier_retention'
                ? '留'
                : '诏';
        c.fillStyle = m.kind === 'relief_commission' ? '#286446' : m.kind === 'tax_remission' ? '#365f82' : '#94621f';
        c.fillRect(mx - 6, my - 6, 12, 12);
        c.strokeStyle = '#f5e4b8';
        c.lineWidth = 0.8;
        c.strokeRect(mx - 6, my - 6, 12, 12);
        c.fillStyle = '#fff7df';
        c.font = '700 8px "Noto Serif CJK SC", SimSun, serif';
        c.textAlign = 'center';
        c.fillText(glyph, mx, my + 2.8);
      }
      if (this.layer === 'diplomacy') {
        const refOwner =
          this.selected >= 0 && world.regions[this.selected]
            ? world.regions[this.selected].owner
            : g.player;
        for (const co of world.countries) {
          if (co.id === refOwner) continue;
          const cr = world.regions[seat(g, co.id)];
          if (!cr) continue;
          const badge = atWar(g, refOwner, co.id) ? { t: '战', bg: '#8f2d22' } : hasPact(g, refOwner, co.id, ['alliance']) ? { t: '盟', bg: '#28597a' } : null;
          if (!badge) continue;
          const bx = sx(cr) + 12, by = sy(cr) - 10;
          if (!visible(bx, by) || overlaps(bx, by, 12, 12)) continue;
          boxes.push({ x: bx, y: by, w: 12, h: 12 });
          c.fillStyle = badge.bg;
          c.fillRect(bx - 6, by - 6, 12, 12);
          c.strokeStyle = '#f6edd5';
          c.lineWidth = 0.8;
          c.strokeRect(bx - 6, by - 6, 12, 12);
          c.fillStyle = '#fff8e6';
          c.font = '700 8px "Noto Serif CJK SC", SimSun, serif';
          c.textAlign = 'center';
          c.fillText(badge.t, bx, by + 2.8);
        }
      } else if (this.layer === 'supply') {
        for (const r of world.regions) {
          if (r.owner !== g.player || !this.cachedDisconnected.has(r.id)) continue;
          const bx = sx(r) + 11, by = sy(r) - 10;
          if (!visible(bx, by) || overlaps(bx, by, 12, 12)) continue;
          boxes.push({ x: bx, y: by, w: 12, h: 12 });
          c.fillStyle = '#8f4a1d';
          c.fillRect(bx - 6, by - 6, 12, 12);
          c.strokeStyle = '#f6edd5';
          c.lineWidth = 0.8;
          c.strokeRect(bx - 6, by - 6, 12, 12);
          c.fillStyle = '#fff8e6';
          c.font = '700 8px "Noto Serif CJK SC", SimSun, serif';
          c.textAlign = 'center';
          c.fillText('断', bx, by + 2.8);
        }
      }
    }

    // 3. Draw Force Badges (top-right of city anchor) & City Names (below city anchor) in unified collision table
    for (const r of orderedRegions) {
      const xx = sx(r),
        yy = sy(r);
      if (xx < -20 || xx > w + 20 || yy < -12 || yy > h + 20) continue;
      const isFocus =
        r.id === this.selected || r.id === this.draftOverlay?.source || r.id === this.draftOverlay?.target;
      const isKey = isFocus || capitals.has(r.id) || r.hub || landmarks.has(r.id);

      // Force pills at (xx + 11, yy - 8)
      const regionForces = forceMap.get(r.id);
      if (g && regionForces?.length) {
        let offset = 0;
        for (const force of regionForces) {
          const own = force.owner === g.player;
          const fx = xx + 11 + offset * 28,
            fy = yy - 8;
          const showNumber = isFocus || this.scale >= 1.35 || world.regions.length <= 48;
          const kindChar: Record<LegionKind, string> = { infantry: '步', cavalry: '骑', archer: '弓', navy: '水' };
          const kPrefix = force.kind && (force.kind !== 'infantry' || this.scale >= 1.45) ? kindChar[force.kind] : '';
          const opSuffix = force.activeOp === 'siege' ? '围' : force.activeOp === 'harass' ? '截' : '';
          const baseTxt = own && force.pending > 0 ? `可派${force.dispatchable}` : String(force.troops);
          const labelTxt = `${kPrefix}${baseTxt}${opSuffix}`;
          c.font = '600 10px "Source Sans 3", sans-serif';
          const pillW = showNumber ? Math.max(24, c.measureText(labelTxt).width + 14) : 13;
          const pillH = 14;
          if (!isFocus && overlaps(fx + pillW * 0.4, fy, pillW, pillH)) {
            offset++;
            continue;
          }
          boxes.push({ x: fx + pillW * 0.4, y: fy, w: pillW, h: pillH });
          // Draw flag + compact pill
          c.strokeStyle = force.lowMorale ? '#d96b38' : '#514939';
          c.lineWidth = 1;
          c.fillStyle = own ? '#26534a' : paint(force.owner);
          if (showNumber) {
            c.beginPath();
            c.roundRect?.(fx - 2, fy - 7, pillW, pillH, 3);
            if (!c.roundRect) c.rect(fx - 2, fy - 7, pillW, pillH);
            c.fill();
            c.stroke();
            c.fillStyle = own ? '#f8f0d8' : '#242e27';
            c.textAlign = 'left';
            c.fillText(labelTxt, fx + 3, fy + 3.5);
          } else {
            c.beginPath();
            c.moveTo(fx, fy + 6);
            c.lineTo(fx, fy - 6);
            c.lineTo(fx + 9, fy - 6);
            c.lineTo(fx + 7, fy - 3);
            c.lineTo(fx + 9, fy);
            c.lineTo(fx, fy);
            c.fill();
            c.stroke();
          }
          offset++;
        }
      }

      // City Name below city anchor (xx, yy + 15)
      const showCityLabel =
        isFocus ||
        (world.regions.length <= 48 ? this.scale >= 0.9 || isKey : this.scale >= 1.9 || (this.scale >= 1.25 && isKey));
      if (showCityLabel) {
        drawTextLabel(r.name, xx, yy + 15, isFocus ? 12 : 11, isFocus, !isFocus);
      }
    }

    if (g && getMotionMode() === 'full' && this.scale >= 1.15) {
      const tAmb = ((typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.00024) % 1000;
      c.save();
      // A signed contract can still fail its price or stock checks. Only show settled cargo.
      let drawnTrades = 0;
      for (const tr of g.seasonEvents ?? []) {
        if (tr.subkind !== 'trade' || !tr.amount || !tr.route || tr.route.length < 2) continue;
        if (drawnTrades++ >= 24) break;
        const pos = (tAmb * 1.3 + drawnTrades * 0.37) % 1;
        const segFloat = pos * (tr.route.length - 1);
        const segIdx = Math.min(tr.route.length - 2, Math.floor(segFloat));
        const frac = segFloat - segIdx;
        const ra = world.regions[tr.route[segIdx]];
        const rb = world.regions[tr.route[segIdx + 1]];
        if (!ra || !rb) continue;
        const cxCar = ox + (ra.x + (rb.x - ra.x) * frac) * this.width;
        const cyCar = oy + (ra.y + (rb.y - ra.y) * frac) * this.height;
        if (cxCar < -12 || cxCar > w + 12 || cyCar < -12 || cyCar > h + 12) continue;
        c.fillStyle = '#d49a2a';
        c.strokeStyle = '#fff5db';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(cxCar, cyCar, 2.7, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      // Animated sea-lane sails
      let drawnSails = 0;
      for (const [sa, sb] of world.seaLanes ?? []) {
        if (drawnSails++ >= 24) break;
        const ra = world.regions[sa];
        const rb = world.regions[sb];
        if (!ra || !rb) continue;
        const pos = (tAmb * 0.85 + drawnSails * 0.29) % 1;
        const sx = ox + (ra.x + (rb.x - ra.x) * pos) * this.width;
        const sy = oy + (ra.y + (rb.y - ra.y) * pos) * this.height;
        if (sx < -12 || sx > w + 12 || sy < -12 || sy > h + 12) continue;
        c.fillStyle = '#fbf4df';
        c.strokeStyle = '#385766';
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(sx, sy - 5);
        c.lineTo(sx + 4, sy + 1);
        c.lineTo(sx - 2, sy + 1);
        c.closePath();
        c.fill();
        c.stroke();
      }
      // City hearth smoke, coastal ripples, and active disaster shimmer when zoomed in
      if (this.scale >= 1.85) {
        for (const r of world.regions) {
          const xx = ox + r.x * this.width;
          const yy = oy + r.y * this.height;
          if (xx < -20 || xx > w + 20 || yy < -20 || yy > h + 20) continue;
          const prov = g.provinces[r.id];
          if ((prov?.cityTier ?? 0) >= 3) {
            for (let sIdx = 0; sIdx < 2; sIdx++) {
              const rise = (tAmb * 2.2 + (r.id * 0.19 + sIdx * 0.5)) % 1;
              c.fillStyle = `rgba(92, 84, 70, ${(1 - rise) * 0.34})`;
              c.beginPath();
              c.arc(xx - 4 + Math.sin(rise * 5 + r.id) * 2.5, yy - 11 - rise * 12, 1.8 + rise * 1.4, 0, Math.PI * 2);
              c.fill();
            }
          }
          if (r.port) {
            const rip = (tAmb * 1.7 + r.id * 0.31) % 1;
            c.strokeStyle = `rgba(54, 114, 128, ${(1 - rip) * 0.45})`;
            c.lineWidth = 1;
            c.beginPath();
            c.arc(xx + 7, yy + 7, 3 + rip * 7, 0.2, Math.PI * 1.35);
            c.stroke();
          }
          if (prov?.disaster) {
            const wave = (tAmb * 3.1 + r.id * 0.23) % 1;
            c.strokeStyle = prov.disaster.kind === '洪水' ? `rgba(42, 118, 138, ${0.55 - wave * 0.4})` : `rgba(148, 86, 46, ${0.55 - wave * 0.4})`;
            c.lineWidth = 1.2;
            c.beginPath();
            c.arc(xx, yy, 7 + wave * 10, 0, Math.PI * 2);
            c.stroke();
          }
        }
      }
      c.restore();
    }

    if (this.cues.length) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const alive: typeof this.cues = [];
      for (const cue of this.cues) {
        const elapsed = now - cue.started;
        if (elapsed >= cue.duration) continue;
        alive.push(cue);
        if (elapsed < 0) continue;
        const t = Math.max(0, Math.min(1, elapsed / cue.duration));
        const alpha = t < 0.15 ? t / 0.15 : 1 - Math.pow((t - 0.15) / 0.85, 1.4);
        const target = world.regions[cue.region];
        if (!target) continue;
        const tx = sx(target),
          ty = sy(target);
        const palette: Record<MapCue['kind'], { stroke: string; bg: string; text: string }> = {
          battle: { stroke: '#a83324', bg: '#7d2219', text: '#fff5e4' },
          capture: { stroke: '#d07d1f', bg: '#8a4c14', text: '#fff7e6' },
          disaster: { stroke: '#4d7785', bg: '#284a54', text: '#eef8fa' },
          upgrade: { stroke: '#b98b2c', bg: '#6e5214', text: '#fff7dc' },
          diplomacy: { stroke: '#3a6f59', bg: '#1e4636', text: '#eff8f2' },
          march: { stroke: '#29576b', bg: '#193d4d', text: '#f0f7fa' },
          siege: { stroke: '#914228', bg: '#662b17', text: '#fff4eb' },
          trade: { stroke: '#88712d', bg: '#615322', text: '#fffae7' },
          tech: { stroke: '#476b85', bg: '#264459', text: '#eef6fc' },
          ambition: { stroke: '#b98b2c', bg: '#6e5214', text: '#fff7dc' },
        };
        const pal = cue.playerWon === false && (cue.kind === 'capture' || cue.kind === 'battle')
          ? palette.battle : palette[cue.kind];
        c.save();
        c.globalAlpha = Math.max(0, Math.min(1, alpha));
        const routeIds = cue.route && cue.route.length >= 2 ? cue.route : cue.from !== undefined ? [cue.from, cue.region] : null;
        if (routeIds) {
          const pts = routeIds.map((id) => world.regions[id]).filter(Boolean);
          if (pts.length >= 2 && cue.kind === 'trade') {
            // Draw the settled cargo route through each recorded stop, including the pass.
            c.strokeStyle = pal.stroke;
            c.lineWidth = 2;
            c.setLineDash([3, 3]);
            c.beginPath();
            pts.forEach((p, i) => i ? c.lineTo(sx(p), sy(p)) : c.moveTo(sx(p), sy(p)));
            c.stroke();
            c.setLineDash([]);
            const progress = Math.min(1, t / 0.75) * (pts.length - 1);
            const leg = Math.min(Math.floor(progress), pts.length - 2);
            const fraction = progress - leg;
            const px = sx(pts[leg]) + (sx(pts[leg + 1]) - sx(pts[leg])) * fraction;
            const py = sy(pts[leg]) + (sy(pts[leg + 1]) - sy(pts[leg])) * fraction;
            c.fillStyle = '#efcf77';
            c.fillRect(px - 3.5, py - 3.5, 7, 7);
            c.strokeRect(px - 3.5, py - 3.5, 7, 7);
          } else if (pts.length >= 2) {
            const fx = sx(pts[0]),
              fy = sy(pts[0]);
            const mx = (fx + tx) / 2,
              my = (fy + ty) / 2 - Math.min(34, Math.hypot(tx - fx, ty - fy) * 0.22);
            c.strokeStyle = pal.stroke;
            c.lineWidth = 2.2;
            c.setLineDash([6, 4]);
            c.lineDashOffset = -elapsed * 0.05;
            c.beginPath();
            c.moveTo(fx, fy);
            c.quadraticCurveTo(mx, my, tx, ty);
            c.stroke();
            c.setLineDash([]);
            // Animated marching army pennant along the curve during the first 42% of cue time
            const marchU = Math.min(1, t / 0.42);
            const inv = 1 - marchU;
            const px = inv * inv * fx + 2 * inv * marchU * mx + marchU * marchU * tx;
            const py = inv * inv * fy + 2 * inv * marchU * my + marchU * marchU * ty;
            const military = cue.kind === 'march' || cue.kind === 'siege' || cue.kind === 'capture' || cue.kind === 'battle';
            if (military && (marchU < 1 || cue.kind === 'march')) {
              c.fillStyle = cue.actorColor ?? pal.bg;
              c.strokeStyle = '#fff5dc';
              c.lineWidth = 1.3;
              c.beginPath();
              c.arc(px, py, 5.5, 0, Math.PI * 2);
              c.fill();
              c.stroke();
              c.fillStyle = '#fff6df';
              c.beginPath();
              c.moveTo(px - 1, py - 9);
              c.lineTo(px + 6, py - 6.5);
              c.lineTo(px - 1, py - 4);
              c.closePath();
              c.fill();
            }
          }
        }
        const arrival = cue.kind === 'trade' ? 0.75 : 0.42;
        const impactT = routeIds ? Math.max(0, (t - arrival) / (1 - arrival)) : t;
        if (impactT > 0) {
          const radius = 8 + impactT * 28;
          c.strokeStyle = pal.stroke;
          c.lineWidth = 2.2 * (1 - impactT * 0.6);
          c.beginPath();
          c.arc(tx, ty, radius, 0, Math.PI * 2);
          c.stroke();
          if (cue.kind === 'battle' || cue.kind === 'capture') {
            c.beginPath();
            for (let k = 0; k < 4; k++) {
              const ang = (k * Math.PI) / 2 + Math.PI / 4;
              const r0 = 4 + impactT * 5;
              const r1 = 9 + impactT * 11;
              c.moveTo(tx + Math.cos(ang) * r0, ty + Math.sin(ang) * r0);
              c.lineTo(tx + Math.cos(ang) * r1, ty + Math.sin(ang) * r1);
            }
            c.stroke();
          }
          if (cue.kind === 'disaster' || cue.kind === 'capture' || cue.kind === 'ambition') {
            c.beginPath();
            c.arc(tx, ty, Math.max(4, radius * 0.58), 0, Math.PI * 2);
            c.stroke();
          }
        }
        if (cue.label) {
          c.font = '700 11px "Source Sans 3", "Noto Sans CJK SC", sans-serif';
          const tw = c.measureText(cue.label).width + 14;
          const ly = ty - 16 - t * 20;
          c.fillStyle = pal.bg;
          c.strokeStyle = '#f4e6c3';
          c.lineWidth = 1;
          c.beginPath();
          c.roundRect?.(tx - tw / 2, ly - 10, tw, 19, 9);
          if (!c.roundRect) c.rect(tx - tw / 2, ly - 10, tw, 19);
          c.fill();
          c.stroke();
          c.fillStyle = pal.text;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(cue.label, tx, ly);
        }
        c.restore();
      }
      this.cues = alive;
      if (this.cues.length) this.invalidate();
    }

    const px = w - 39,
      py = Math.max(98, h * 0.24);
    c.fillStyle = '#3d564d';
    c.textAlign = 'center';
    c.font = '12px serif';
    c.fillText('北', px, py - 23);
    this.print.stamp(c, '罗盘', px, py, 48);
  }
}
