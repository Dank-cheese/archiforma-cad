/**
 * BIM COMPONENT LIBRARY — cabin & living, kitchen & bath, stairs / porches / site (pure data).
 *
 * Each component is a BlockDefinition with a 2D architectural plan symbol (local coordinates centred
 * on 0,0; +Y = the component's "front") and a `libKind` that selects its parametric 3D model in
 * components/library3d.ts. Width × depth × height scale both.
 */
import type { ArchEntity, BlockCategory, BlockDefinition } from '../types/model';

type E = ArchEntity;
let n = 0;
const id = (p: string) => `${p}-${n++}`;
const rect = (x1: number, y1: number, x2: number, y2: number): E => ({ id: id('r'), type: 'rectangle', layer: '0', p1: { x: x1, y: y1 }, p2: { x: x2, y: y2 } });
const line = (x1: number, y1: number, x2: number, y2: number): E => ({ id: id('l'), type: 'line', layer: '0', start: { x: x1, y: y1 }, end: { x: x2, y: y2 } });
const circle = (cx: number, cy: number, r: number): E => ({ id: id('c'), type: 'circle', layer: '0', center: { x: cx, y: cy }, radius: r });
const arc = (cx: number, cy: number, r: number, a0: number, a1: number): E => ({ id: id('a'), type: 'arc', layer: '0', center: { x: cx, y: cy }, radius: r, startAngle: a0, endAngle: a1 });
const poly = (pts: Array<[number, number]>, closed = true): E => ({ id: id('p'), type: 'polyline', layer: '0', points: pts.map(([x, y]) => ({ x, y })), closed });

interface Spec {
  libKind: string;
  name: string;
  category: BlockCategory;
  w: number;
  d: number;
  h: number;
  color: string;
  tags: string[];
  mount?: BlockDefinition['mount'];
  symbol: (w: number, d: number) => E[];
}

const W2 = (w: number) => w / 2;

/** Stone-coursing lines inside a rectangle (plan). */
const stoneLines = (x1: number, y1: number, x2: number, y2: number, step = 8): E[] => {
  const out: E[] = [];
  for (let y = y1 + step; y < y2; y += step) out.push(line(x1, y, x2, y));
  return out;
};

const stairSymbol = (w: number, d: number, risers = 14): E[] => {
  const out: E[] = [rect(-W2(w), -W2(d), W2(w), W2(d))];
  for (let i = 1; i < risers; i++) {
    const y = -W2(d) + (d * i) / risers;
    out.push(line(-W2(w), y, W2(w), y));
  }
  out.push(line(0, W2(d) - 6, 0, -W2(d) + 10), line(-4, -W2(d) + 16, 0, -W2(d) + 10), line(4, -W2(d) + 16, 0, -W2(d) + 10));
  return out;
};

const SPECS: Spec[] = [
  // ======================================================================== CABIN & LIVING
  {
    libKind: 'fireplace-stone', name: 'Stone Hearth & Wood-Burning Fireplace', category: 'Cabin & Living', w: 72, d: 30, h: 96, color: '#9c9083',
    tags: ['fireplace', 'hearth', 'stone', 'chimney', 'wood burning', 'cabin'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) * 0.45, -W2(d) + 4, W2(w) * 0.45, W2(d) * 0.3), rect(-W2(w) - 6, W2(d), W2(w) + 6, W2(d) + 18), ...stoneLines(-W2(w), -W2(d), W2(w), W2(d), 7)],
  },
  {
    libKind: 'woodstove', name: 'Cast-Iron Wood Stove with Flue Pipe', category: 'Cabin & Living', w: 28, d: 24, h: 32, color: '#2b2b2b',
    tags: ['stove', 'wood stove', 'cast iron', 'flue', 'heater'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), circle(0, -W2(d) * 0.4, 3.5), rect(-W2(w) - 9, W2(d) + 2, W2(w) + 9, W2(d) + 20)],
  },
  {
    libKind: 'chandelier-antler', name: 'Antler Chandelier', category: 'Cabin & Living', w: 36, d: 36, h: 30, color: '#d8ccb4', mount: 'ceiling',
    tags: ['chandelier', 'antler', 'light', 'ceiling', 'lodge'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, 3), ...[0, 60, 120, 180, 240, 300].map((a) => line(0, 0, W2(w) * Math.cos((a * Math.PI) / 180), W2(w) * Math.sin((a * Math.PI) / 180)))],
  },
  {
    libKind: 'chandelier-iron', name: 'Wrought-Iron Chandelier', category: 'Cabin & Living', w: 32, d: 32, h: 28, color: '#1f1f1f', mount: 'ceiling',
    tags: ['chandelier', 'wrought iron', 'light', 'ceiling', 'candle'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, W2(w) * 0.6), ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => circle(W2(w) * Math.cos((a * Math.PI) / 180), W2(w) * Math.sin((a * Math.PI) / 180), 1.5))],
  },
  {
    libKind: 'table-liveedge', name: 'Live-Edge Timber Dining Table', category: 'Cabin & Living', w: 96, d: 40, h: 30, color: '#8a5a33',
    tags: ['table', 'dining', 'live edge', 'slab', 'timber'],
    symbol: (w, d) => [poly([[-W2(w), -W2(d) + 2], [-W2(w) * 0.5, -W2(d)], [0, -W2(d) + 3], [W2(w) * 0.5, -W2(d) + 1], [W2(w), -W2(d) + 3], [W2(w), W2(d) - 2], [W2(w) * 0.4, W2(d)], [-W2(w) * 0.3, W2(d) - 3], [-W2(w), W2(d) - 1]]), rect(-W2(w) + 10, -W2(d) - 14, W2(w) - 10, -W2(d) - 4), rect(-W2(w) + 10, W2(d) + 4, W2(w) - 10, W2(d) + 14)],
  },
  {
    libKind: 'sofa-leather', name: 'Leather Sofa with Log Frame', category: 'Cabin & Living', w: 84, d: 38, h: 34, color: '#6b3f24',
    tags: ['sofa', 'couch', 'leather', 'log', 'rustic'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w), -W2(d), W2(w), -W2(d) + 9), circle(-W2(w) + 4, W2(d) - 4, 4), circle(W2(w) - 4, W2(d) - 4, 4), line(-W2(w) / 3, -W2(d) + 9, -W2(w) / 3, W2(d)), line(W2(w) / 3, -W2(d) + 9, W2(w) / 3, W2(d))],
  },
  {
    libKind: 'armchair-log', name: 'Log-Frame Leather Armchair', category: 'Cabin & Living', w: 36, d: 36, h: 36, color: '#6b3f24',
    tags: ['armchair', 'chair', 'log', 'leather'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w), -W2(d), W2(w), -W2(d) + 8), circle(-W2(w) + 4, W2(d) - 4, 4), circle(W2(w) - 4, W2(d) - 4, 4)],
  },
  {
    libKind: 'bunkbed', name: 'Bunk Beds (twin over twin)', category: 'Cabin & Living', w: 42, d: 80, h: 66, color: '#a87a4a',
    tags: ['bunk', 'bed', 'kids', 'cabin', 'sleeping'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) + 3, -W2(d) + 3, W2(w) - 3, -W2(d) + 14), line(-W2(w), -W2(d), W2(w), W2(d)), line(W2(w), -W2(d), -W2(w), W2(d)), rect(W2(w), -W2(d) + 20, W2(w) + 4, W2(d) - 20)],
  },
  {
    libKind: 'windowseat', name: 'Built-in Window Seat Bench', category: 'Cabin & Living', w: 72, d: 24, h: 18, color: '#e3c48f',
    tags: ['window seat', 'bench', 'built-in', 'nook'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w) / 3, -W2(d), -W2(w) / 3, W2(d)), line(W2(w) / 3, -W2(d), W2(w) / 3, W2(d)), rect(-W2(w), -W2(d), W2(w), -W2(d) + 6)],
  },
  {
    libKind: 'bookcase', name: 'Bookcase (timber)', category: 'Cabin & Living', w: 36, d: 14, h: 84, color: '#8a5a33',
    tags: ['bookcase', 'shelves', 'library', 'storage'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w) / 3, -W2(d), -W2(w) / 3, W2(d)), line(W2(w) / 3, -W2(d), W2(w) / 3, W2(d))],
  },
  // ======================================================================== KITCHEN & BATH
  {
    libKind: 'sink-farmhouse', name: 'Farmhouse Apron-Front Sink Cabinet', category: 'Kitchen & Bath', w: 36, d: 25, h: 36, color: '#f5f5f4',
    tags: ['sink', 'farmhouse', 'apron', 'kitchen'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) + 3, -W2(d) + 4, W2(w) - 3, W2(d) - 2), circle(0, -W2(d) + 3, 1.5), circle(0, 2, 1.2)],
  },
  {
    libKind: 'island-butcher', name: 'Kitchen Island with Butcher-Block Top', category: 'Kitchen & Bath', w: 72, d: 36, h: 36, color: '#3f5f4a',
    tags: ['island', 'kitchen', 'butcher block', 'counter'],
    symbol: (w, d) => [rect(-W2(w) - 1.5, -W2(d) - 1.5, W2(w) + 1.5, W2(d) + 12), rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w) / 3, -W2(d), -W2(w) / 3, W2(d)), line(W2(w) / 3, -W2(d), W2(w) / 3, W2(d))],
  },
  {
    libKind: 'hood-copper', name: 'Range Hood — Copper', category: 'Kitchen & Bath', w: 36, d: 22, h: 30, color: '#b8733a', mount: 'wall-high',
    tags: ['range hood', 'hood', 'copper', 'kitchen', 'vent'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) * 0.35, -W2(d), W2(w) * 0.35, -W2(d) + 8), line(-W2(w), W2(d), 0, -W2(d) + 8), line(W2(w), W2(d), 0, -W2(d) + 8)],
  },
  {
    libKind: 'hood-timber', name: 'Range Hood — Timber Mantel', category: 'Kitchen & Bath', w: 42, d: 24, h: 30, color: '#8a5a33', mount: 'wall-high',
    tags: ['range hood', 'hood', 'timber', 'mantel', 'kitchen'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) * 0.35, -W2(d), W2(w) * 0.35, -W2(d) + 8)],
  },
  {
    libKind: 'hood-stainless', name: 'Range Hood — Stainless Chimney', category: 'Kitchen & Bath', w: 36, d: 22, h: 30, color: '#c7ccd1', mount: 'wall-high',
    tags: ['range hood', 'hood', 'stainless', 'steel', 'kitchen'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) * 0.25, -W2(d), W2(w) * 0.25, -W2(d) + 7)],
  },
  {
    libKind: 'tub-clawfoot', name: 'Freestanding Clawfoot Tub', category: 'Kitchen & Bath', w: 66, d: 30, h: 24, color: '#f8fafc',
    tags: ['tub', 'bathtub', 'clawfoot', 'bath', 'freestanding'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) + 4, -W2(d) + 4, W2(w) - 4, W2(d) - 4), circle(-W2(w) + 9, 0, 1.6), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => circle(sx * (W2(w) - 6), sy * (W2(d) - 3), 2))],
  },
  {
    libKind: 'tub-soaking', name: 'Freestanding Soaking Tub', category: 'Kitchen & Bath', w: 67, d: 32, h: 22, color: '#f8fafc',
    tags: ['tub', 'soaking', 'bath', 'freestanding', 'oval'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) + 5, -W2(d) + 5, W2(w) - 5, W2(d) - 5), circle(0, 0, 1.6)],
  },
  {
    libKind: 'shower-glass', name: 'Walk-in Glass Shower Enclosure', category: 'Kitchen & Bath', w: 60, d: 36, h: 80, color: '#e5e7eb',
    tags: ['shower', 'glass', 'walk-in', 'enclosure', 'bath'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), W2(d), W2(w) * 0.2, W2(d)), circle(0, -W2(d) + 6, 2), line(-W2(w), -W2(d), W2(w), W2(d)), line(W2(w), -W2(d), -W2(w), W2(d))],
  },
  {
    libKind: 'vanity-double', name: 'Double Vanity', category: 'Kitchen & Bath', w: 72, d: 22, h: 34, color: '#5b6b73',
    tags: ['vanity', 'double', 'sink', 'bathroom'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) * 0.75, -W2(d) + 4, -W2(w) * 0.25, W2(d) - 3), rect(W2(w) * 0.25, -W2(d) + 4, W2(w) * 0.75, W2(d) - 3)],
  },
  {
    libKind: 'sauna', name: 'Sauna Benches & Heater', category: 'Kitchen & Bath', w: 72, d: 60, h: 84, color: '#d9b77e',
    tags: ['sauna', 'bench', 'heater', 'spa', 'cedar'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w), -W2(d), W2(w), -W2(d) + 20), rect(-W2(w), -W2(d) + 20, W2(w), -W2(d) + 36), rect(W2(w) - 20, W2(d) - 20, W2(w) - 2, W2(d) - 2), circle(W2(w) - 11, W2(d) - 11, 5)],
  },
  // ======================================================================== STAIRS, PORCHES & SITE
  { libKind: 'stair-straight', name: 'Straight Stair', category: 'Stairs, Porches & Site', w: 36, d: 132, h: 108, color: '#a87a4a', tags: ['stair', 'straight', 'steps'], symbol: (w, d) => stairSymbol(w, d) },
  {
    libKind: 'stair-l', name: 'L-Shape Stair (landing)', category: 'Stairs, Porches & Site', w: 84, d: 96, h: 108, color: '#a87a4a', tags: ['stair', 'l-shape', 'landing'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), -W2(w) + 36, W2(d)), rect(-W2(w), -W2(d), W2(w), -W2(d) + 36), ...Array.from({ length: 7 }, (_, i) => line(-W2(w), W2(d) - i * 9, -W2(w) + 36, W2(d) - i * 9)), ...Array.from({ length: 6 }, (_, i) => line(-W2(w) + 36 + i * 8, -W2(d), -W2(w) + 36 + i * 8, -W2(d) + 36))],
  },
  {
    libKind: 'stair-u', name: 'U-Shape Stair (switchback)', category: 'Stairs, Porches & Site', w: 78, d: 108, h: 108, color: '#a87a4a', tags: ['stair', 'u-shape', 'switchback', 'landing'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(0, -W2(d) + 36, 0, W2(d)), line(-W2(w), -W2(d) + 36, W2(w), -W2(d) + 36), ...Array.from({ length: 7 }, (_, i) => line(-W2(w), W2(d) - i * 10, 0, W2(d) - i * 10)), ...Array.from({ length: 7 }, (_, i) => line(0, W2(d) - i * 10, W2(w), W2(d) - i * 10))],
  },
  {
    libKind: 'stair-spiral', name: 'Spiral Stair', category: 'Stairs, Porches & Site', w: 60, d: 60, h: 108, color: '#3f3f46', tags: ['stair', 'spiral', 'helical', 'loft'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, 3), ...Array.from({ length: 12 }, (_, i) => line(0, 0, W2(w) * Math.cos((i * Math.PI) / 6), W2(w) * Math.sin((i * Math.PI) / 6)))],
  },
  {
    libKind: 'stair-splitlog', name: 'Split-Log Cabin Stairs with Log Handrail', category: 'Stairs, Porches & Site', w: 40, d: 132, h: 108, color: '#b07a4e', tags: ['stair', 'split log', 'log', 'cabin', 'handrail'],
    symbol: (w, d) => [...stairSymbol(w, d), circle(-W2(w) - 2, -W2(d) + 4, 3), circle(-W2(w) - 2, W2(d) - 4, 3), line(-W2(w) - 2, -W2(d) + 4, -W2(w) - 2, W2(d) - 4)],
  },
  {
    libKind: 'porch-post', name: 'Cabin Porch Log Post', category: 'Stairs, Porches & Site', w: 10, d: 10, h: 96, color: '#b07a4e', tags: ['porch', 'post', 'log', 'column', 'wrap-around'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, W2(w) * 0.6)],
  },
  {
    libKind: 'railing-branch', name: 'Rustic Branch Railing (8 ft)', category: 'Stairs, Porches & Site', w: 96, d: 4, h: 36, color: '#8a6240', tags: ['railing', 'branch', 'rustic', 'porch'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), ...[-1, 1].map((s) => circle(s * (W2(w) - 2), 0, 2.5))],
  },
  {
    libKind: 'railing-cable', name: 'Cable Railing (8 ft)', category: 'Stairs, Porches & Site', w: 96, d: 4, h: 36, color: '#57534e', tags: ['railing', 'cable', 'modern', 'deck'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), 0, W2(w), 0)],
  },
  {
    libKind: 'railing-picket', name: 'Picket Railing (8 ft)', category: 'Stairs, Porches & Site', w: 96, d: 4, h: 36, color: '#f5f5f4', tags: ['railing', 'picket', 'porch', 'baluster'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), ...Array.from({ length: 15 }, (_, i) => line(-W2(w) + 6 + i * 6, -W2(d), -W2(w) + 6 + i * 6, W2(d)))],
  },
  {
    libKind: 'pergola', name: 'Outdoor Timber Pergola', category: 'Stairs, Porches & Site', w: 144, d: 120, h: 108, color: '#a87a4a', tags: ['pergola', 'outdoor', 'timber', 'shade', 'garden'],
    symbol: (w, d) => [...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => rect(sx * (W2(w) - 10) - 3, sy * (W2(d) - 10) - 3, sx * (W2(w) - 10) + 3, sy * (W2(d) - 10) + 3)), ...Array.from({ length: 9 }, (_, i) => line(-W2(w), -W2(d) + 6 + i * ((d - 12) / 8), W2(w), -W2(d) + 6 + i * ((d - 12) / 8)))],
  },
  {
    libKind: 'pavilion', name: 'Timber Pavilion (gable roof)', category: 'Stairs, Porches & Site', w: 192, d: 144, h: 168, color: '#8a5a33', tags: ['pavilion', 'gazebo', 'timber', 'shelter', 'outdoor'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), 0, W2(w), 0), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => rect(sx * (W2(w) - 18) - 4, sy * (W2(d) - 18) - 4, sx * (W2(w) - 18) + 4, sy * (W2(d) - 18) + 4))],
  },
  {
    libKind: 'adirondack', name: 'Adirondack Chair', category: 'Stairs, Porches & Site', w: 30, d: 36, h: 38, color: '#3f6b4f', tags: ['adirondack', 'chair', 'outdoor', 'porch', 'deck'],
    symbol: (w, d) => [poly([[-W2(w), W2(d)], [W2(w), W2(d)], [W2(w) - 2, -W2(d)], [-W2(w) + 2, -W2(d)]]), ...Array.from({ length: 5 }, (_, i) => line(-W2(w) + 3 + i * ((w - 6) / 4), -W2(d), -W2(w) + 3 + i * ((w - 6) / 4), -W2(d) + 12))],
  },
  {
    libKind: 'firepit', name: 'Fire Pit with Stone Seating Ring', category: 'Stairs, Porches & Site', w: 144, d: 144, h: 18, color: '#8b8178', tags: ['fire pit', 'stone', 'seating', 'outdoor', 'campfire'],
    symbol: (w) => [circle(0, 0, 20), circle(0, 0, 15), arc(0, 0, W2(w), 200, 340), arc(0, 0, W2(w) - 16, 200, 340), arc(0, 0, W2(w), 20, 160), arc(0, 0, W2(w) - 16, 20, 160)],
  },
  {
    libKind: 'firewood', name: 'Stacked Firewood Rack', category: 'Stairs, Porches & Site', w: 96, d: 24, h: 60, color: '#8a5a33', tags: ['firewood', 'wood pile', 'rack', 'logs'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), ...Array.from({ length: 14 }, (_, i) => circle(-W2(w) + 4 + i * ((w - 8) / 13), 0, 3))],
  },
  { libKind: 'tree-pine', name: 'Pine Tree', category: 'Stairs, Porches & Site', w: 144, d: 144, h: 360, color: '#2f5d3a', tags: ['tree', 'pine', 'evergreen', 'conifer', 'landscape'], symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, 6), ...Array.from({ length: 8 }, (_, i) => line(0, 0, W2(w) * 0.9 * Math.cos((i * Math.PI) / 4), W2(w) * 0.9 * Math.sin((i * Math.PI) / 4)))] },
  { libKind: 'tree-birch', name: 'Birch Tree', category: 'Stairs, Porches & Site', w: 120, d: 120, h: 300, color: '#7aa35a', tags: ['tree', 'birch', 'deciduous', 'landscape'], symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, 4), arc(0, 0, W2(w) * 0.7, 30, 150), arc(0, 0, W2(w) * 0.7, 210, 330)] },
  { libKind: 'tree-cedar', name: 'Cedar Tree', category: 'Stairs, Porches & Site', w: 108, d: 108, h: 336, color: '#3d6b45', tags: ['tree', 'cedar', 'evergreen', 'landscape'], symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, W2(w) * 0.55), circle(0, 0, 5)] },
  {
    libKind: 'boulder', name: 'Boulder', category: 'Stairs, Porches & Site', w: 48, d: 40, h: 30, color: '#8d8a84', tags: ['boulder', 'rock', 'stone', 'landscape'],
    symbol: (w, d) => [poly([[-W2(w), 0], [-W2(w) * 0.6, -W2(d)], [W2(w) * 0.3, -W2(d) * 0.9], [W2(w), -W2(d) * 0.1], [W2(w) * 0.7, W2(d)], [-W2(w) * 0.5, W2(d) * 0.85]])],
  },

  // ------------------------------------------------------------------ PLUMBING MEP EQUIPMENT
  {
    libKind: 'mep-water-heater', name: 'Water Heater (50 Gal)', category: 'Plumbing', w: 22, d: 22, h: 60, color: '#0284c7', tags: ['plumbing', 'water heater', 'boiler', 'hot water', 'tank', 'mep'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, W2(w) * 0.72), line(-W2(w) * 0.5, 0, W2(w) * 0.5, 0), line(0, -W2(w) * 0.5, 0, W2(w) * 0.5), circle(-4, -4, 1.8), circle(4, -4, 1.8)],
  },
  {
    libKind: 'mep-manifold', name: 'Plumbing Manifold / Shutoff', category: 'Plumbing', w: 20, d: 8, h: 28, color: '#0369a1', mount: 'wall-high', tags: ['plumbing', 'manifold', 'pex', 'valve', 'shutoff', 'mep'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w) + 2, -1.5, W2(w) - 2, -1.5), line(-W2(w) + 2, 1.5, W2(w) - 2, 1.5), ...Array.from({ length: 4 }, (_, i) => circle(-W2(w) + 4 + i * 4, 0, 1.2))],
  },
  {
    libKind: 'mep-floor-drain', name: 'Floor Drain', category: 'Plumbing', w: 10, d: 10, h: 2, color: '#16a34a', tags: ['plumbing', 'drain', 'floor drain', 'sanitary', 'mep'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, W2(w) * 0.6), line(-W2(w) * 0.65, -W2(w) * 0.65, W2(w) * 0.65, W2(w) * 0.65), line(W2(w) * 0.65, -W2(w) * 0.65, -W2(w) * 0.65, W2(w) * 0.65)],
  },

  // ------------------------------------------------------------------ ELECTRICAL DEVICES
  {
    libKind: 'mep-elec-panel', name: '200A Main Electrical Panel', category: 'Electrical', w: 20, d: 6, h: 36, color: '#d97706', mount: 'wall-high', tags: ['electrical', 'panel', 'breaker', 'distribution', '200a', 'mep'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), 0, W2(w), 0)],
  },
  {
    libKind: 'mep-outlet', name: 'Duplex Power Outlet', category: 'Electrical', w: 8, d: 6, h: 5, color: '#f59e0b', tags: ['electrical', 'outlet', 'receptacle', 'power', 'duplex', 'mep'],
    symbol: () => [circle(0, 0, 3.2), line(-4.2, -1.2, 4.2, -1.2), line(-4.2, 1.2, 4.2, 1.2)],
  },
  {
    libKind: 'mep-switch', name: 'Wall Light Switch', category: 'Electrical', w: 8, d: 6, h: 5, color: '#a855f7', mount: 'wall-high', tags: ['electrical', 'switch', 'lighting', 'dimmer', 'mep'],
    symbol: () => [circle(0, 0, 2.5), line(-2, 2.5, 4, -3.5), line(1.5, -3.5, 4, -3.5)],
  },
  {
    libKind: 'mep-recessed-light', name: 'Recessed Ceiling LED Can', category: 'Electrical', w: 10, d: 10, h: 4, color: '#eab308', mount: 'ceiling', tags: ['electrical', 'light', 'recessed', 'led', 'ceiling', 'fixture', 'mep'],
    symbol: (w) => [circle(0, 0, W2(w)), circle(0, 0, W2(w) * 0.55), line(-W2(w), 0, W2(w), 0), line(0, -W2(w), 0, W2(w))],
  },

  // ------------------------------------------------------------------ HVAC EQUIPMENT & DIFFUSERS
  {
    libKind: 'mep-air-handler', name: 'HVAC Air Handler / Furnace', category: 'HVAC', w: 28, d: 30, h: 66, color: '#2563eb', tags: ['hvac', 'furnace', 'air handler', 'ahu', 'mechanical', 'mep'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), -W2(d), W2(w), W2(d)), line(W2(w), -W2(d), -W2(w), W2(d)), circle(0, 0, Math.min(W2(w), W2(d)) * 0.55)],
  },
  {
    libKind: 'mep-condenser', name: 'Outdoor HVAC Condenser', category: 'HVAC', w: 34, d: 34, h: 36, color: '#475569', tags: ['hvac', 'condenser', 'ac', 'heat pump', 'outdoor', 'mechanical', 'mep'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), circle(0, 0, W2(w) * 0.78), circle(0, 0, 3.5), line(-W2(w) * 0.65, 0, W2(w) * 0.65, 0), line(0, -W2(d) * 0.65, 0, W2(d) * 0.65)],
  },
  {
    libKind: 'mep-supply-diffuser', name: 'Ceiling Supply Diffuser', category: 'HVAC', w: 16, d: 16, h: 4, color: '#3b82f6', mount: 'ceiling', tags: ['hvac', 'diffuser', 'supply', 'register', 'vent', 'ceiling', 'mep'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), rect(-W2(w) * 0.55, -W2(d) * 0.55, W2(w) * 0.55, W2(d) * 0.55), line(-W2(w), -W2(d), W2(w), W2(d)), line(W2(w), -W2(d), -W2(w), W2(d))],
  },
  {
    libKind: 'mep-return-grille', name: 'Return Air Grille', category: 'HVAC', w: 20, d: 14, h: 4, color: '#ea580c', mount: 'ceiling', tags: ['hvac', 'return', 'grille', 'intake', 'vent', 'mep'],
    symbol: (w, d) => [rect(-W2(w), -W2(d), W2(w), W2(d)), line(-W2(w), -W2(d), W2(w), W2(d)), ...Array.from({ length: 4 }, (_, i) => line(-W2(w) + 2, -W2(d) + 2.5 + i * 3, W2(w) - 2, -W2(d) + 2.5 + i * 3))],
  },
  {
    libKind: 'mep-thermostat', name: 'Smart Thermostat', category: 'HVAC', w: 6, d: 4, h: 6, color: '#0ea5e9', mount: 'wall-high', tags: ['hvac', 'thermostat', 'control', 'sensor', 'mep'],
    symbol: () => [circle(0, 0, 3), circle(0, 0, 1.5)],
  },

  // ------------------------------------------------------------------ PARKING LOTS & PAVING
  {
    libKind: 'parking-stall-9x18',
    name: "Parking Stall (9' × 18' Standard)",
    category: 'Parking & Landscaping',
    w: 108,
    d: 216,
    h: 6,
    color: '#334155',
    tags: ['parking', 'stall', 'space', 'asphalt', 'lot', 'paving', 'car'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      line(-W2(w) + 3, -W2(d) + 3, -W2(w) + 3, W2(d) - 3),
      line(W2(w) - 3, -W2(d) + 3, W2(w) - 3, W2(d) - 3),
      line(-W2(w) + 3, -W2(d) + 3, W2(w) - 3, -W2(d) + 3),
      rect(-W2(w) + 18, -W2(d) + 22, W2(w) - 18, -W2(d) + 28),
    ],
  },
  {
    libKind: 'parking-ada-12x18',
    name: "ADA Accessible Parking Stall + 5' Access Aisle",
    category: 'Parking & Landscaping',
    w: 168,
    d: 216,
    h: 72,
    color: '#1d4ed8',
    tags: ['parking', 'ada', 'accessible', 'handicap', 'stall', 'lot', 'aisle'],
    symbol: (w, d) => {
      const stallRight = -W2(w) + 108;
      const hatchLines: E[] = [];
      for (let y = -W2(d) + 18; y <= W2(d) - 18; y += 24) {
        hatchLines.push(line(stallRight, y, W2(w), y - 14));
      }
      return [
        rect(-W2(w), -W2(d), W2(w), W2(d)),
        line(stallRight, -W2(d), stallRight, W2(d)),
        rect(-W2(w) + 18, -W2(d) + 22, stallRight - 18, -W2(d) + 28),
        circle(-W2(w) + 54, -W2(d) - 10, 4),
        circle(-W2(w) + 54, 12, 16),
        arc(-W2(w) + 54, 12, 10, 45, 270),
        line(-W2(w) + 54, 2, -W2(w) + 54, 14),
        line(-W2(w) + 54, 14, -W2(w) + 64, 14),
        ...hatchLines,
      ];
    },
  },
  {
    libKind: 'parking-row-4',
    name: "4-Space Parking Row (36' × 18')",
    category: 'Parking & Landscaping',
    w: 432,
    d: 216,
    h: 6,
    color: '#334155',
    tags: ['parking', 'row', 'bay', 'stalls', 'lot', 'asphalt', '4'],
    symbol: (w, d) => {
      const sw = w / 4;
      const out: E[] = [rect(-W2(w), -W2(d), W2(w), W2(d))];
      for (let i = 1; i < 4; i++) {
        const x = -W2(w) + i * sw;
        out.push(line(x, -W2(d), x, W2(d)));
      }
      for (let i = 0; i < 4; i++) {
        const cx = -W2(w) + (i + 0.5) * sw;
        out.push(rect(cx - 32, -W2(d) + 22, cx + 32, -W2(d) + 28));
      }
      return out;
    },
  },
  {
    libKind: 'parking-double-8',
    name: "8-Space Double-Loaded Parking Bay (36' × 36')",
    category: 'Parking & Landscaping',
    w: 432,
    d: 432,
    h: 6,
    color: '#334155',
    tags: ['parking', 'double', 'bay', 'lot', 'stalls', 'asphalt', '8'],
    symbol: (w, d) => {
      const sw = w / 4;
      const out: E[] = [
        rect(-W2(w), -W2(d), W2(w), W2(d)),
        line(-W2(w), 0, W2(w), 0),
      ];
      for (let i = 1; i < 4; i++) {
        const x = -W2(w) + i * sw;
        out.push(line(x, -W2(d), x, W2(d)));
      }
      for (let i = 0; i < 4; i++) {
        const cx = -W2(w) + (i + 0.5) * sw;
        out.push(rect(cx - 32, -28, cx + 32, -22));
        out.push(rect(cx - 32, 22, cx + 32, 28));
      }
      return out;
    },
  },
  {
    libKind: 'asphalt-drive',
    name: "Asphalt Drive Aisle / Driveway Pad (24' × 20')",
    category: 'Parking & Landscaping',
    w: 288,
    d: 240,
    h: 4,
    color: '#1e293b',
    tags: ['parking', 'asphalt', 'driveway', 'aisle', 'road', 'paving', 'lot'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      line(-W2(w) + 24, 0, W2(w) - 24, 0),
      line(-36, -42, 36, -42),
      line(24, -50, 36, -42),
      line(24, -34, 36, -42),
      line(36, 42, -36, 42),
      line(-24, 34, -36, 42),
      line(-24, 50, -36, 42),
    ],
  },
  {
    libKind: 'parking-island',
    name: "Curbed Parking Landscape Island (9' × 18')",
    category: 'Parking & Landscaping',
    w: 108,
    d: 216,
    h: 144,
    color: '#15803d',
    tags: ['parking', 'island', 'curb', 'median', 'tree', 'landscape', 'lot'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-W2(w) + 6, -W2(d) + 6, W2(w) - 6, W2(d) - 6),
      circle(0, 0, 34),
      circle(0, 0, 4),
      circle(0, -W2(d) + 38, 16),
      circle(0, W2(d) - 38, 16),
    ],
  },
  {
    libKind: 'parking-ev-station',
    name: 'EV Dual Charging Station & Bollards',
    category: 'Parking & Landscaping',
    w: 72,
    d: 36,
    h: 64,
    color: '#059669',
    tags: ['parking', 'ev', 'charger', 'electric vehicle', 'station', 'bollard'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-14, -8, 14, 8),
      circle(-W2(w) + 10, W2(d) - 8, 4),
      circle(W2(w) - 10, W2(d) - 8, 4),
      line(-6, 0, 2, -5),
      line(2, -5, -2, 0),
      line(-2, 0, 6, 5),
    ],
  },
  {
    libKind: 'site-light-pole',
    name: "Parking Lot LED Light Pole (20' Tall)",
    category: 'Parking & Landscaping',
    w: 36,
    d: 36,
    h: 240,
    color: '#475569',
    tags: ['parking', 'light', 'pole', 'led', 'site lighting', 'lamp'],
    symbol: (w) => [
      circle(0, 0, 10),
      circle(0, 0, 4),
      rect(-W2(w), -5, -6, 5),
      rect(6, -5, W2(w), 5),
      line(-6, 0, 6, 0),
    ],
  },
  {
    libKind: 'car-sedan',
    name: 'Parked Passenger Vehicle (Sedan)',
    category: 'Parking & Landscaping',
    w: 76,
    d: 184,
    h: 58,
    color: '#2563eb',
    tags: ['parking', 'car', 'vehicle', 'sedan', 'auto', 'automobile'],
    symbol: (w, d) => [
      poly([
        [-W2(w) + 6, -W2(d)],
        [W2(w) - 6, -W2(d)],
        [W2(w), -W2(d) + 22],
        [W2(w), W2(d) - 18],
        [W2(w) - 6, W2(d)],
        [-W2(w) + 6, W2(d)],
        [-W2(w), W2(d) - 18],
        [-W2(w), -W2(d) + 22],
      ]),
      rect(-W2(w) + 9, -W2(d) + 42, W2(w) - 9, W2(d) - 36),
      line(-W2(w) + 9, -W2(d) + 66, W2(w) - 9, -W2(d) + 66),
      line(-W2(w) + 9, W2(d) - 54, W2(w) - 9, W2(d) - 54),
    ],
  },

  // ------------------------------------------------------------------ LANDSCAPING & HARDSCAPE
  {
    libKind: 'tree-oak',
    name: 'Oak Shade Tree (Deciduous)',
    category: 'Parking & Landscaping',
    w: 180,
    d: 180,
    h: 320,
    color: '#166534',
    tags: ['landscape', 'landscaping', 'tree', 'oak', 'shade', 'deciduous', 'planting'],
    symbol: (w) => [
      circle(0, 0, W2(w)),
      circle(0, 0, W2(w) * 0.72),
      circle(0, 0, 7),
      ...Array.from({ length: 8 }, (_, i) =>
        line(
          0,
          0,
          W2(w) * 0.85 * Math.cos((i * Math.PI) / 4),
          W2(w) * 0.85 * Math.sin((i * Math.PI) / 4)
        )
      ),
    ],
  },
  {
    libKind: 'tree-maple',
    name: 'Ornamental Red Maple Tree',
    category: 'Parking & Landscaping',
    w: 144,
    d: 144,
    h: 260,
    color: '#b91c1c',
    tags: ['landscape', 'landscaping', 'tree', 'maple', 'ornamental', 'autumn', 'planting'],
    symbol: (w) => [
      circle(0, 0, W2(w)),
      circle(0, 0, W2(w) * 0.65),
      circle(0, 0, 5),
      ...Array.from({ length: 6 }, (_, i) =>
        line(
          0,
          0,
          W2(w) * 0.8 * Math.cos((i * Math.PI) / 3),
          W2(w) * 0.8 * Math.sin((i * Math.PI) / 3)
        )
      ),
    ],
  },
  {
    libKind: 'shrub-boxwood',
    name: "Boxwood Hedge Row (8' × 2.5')",
    category: 'Parking & Landscaping',
    w: 96,
    d: 30,
    h: 36,
    color: '#15803d',
    tags: ['landscape', 'landscaping', 'shrub', 'hedge', 'boxwood', 'bush', 'planting'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      ...Array.from({ length: 4 }, (_, i) =>
        circle(-W2(w) + 12 + i * 24, 0, W2(d) * 0.82)
      ),
    ],
  },
  {
    libKind: 'flower-bed',
    name: "Curbed Garden Planter & Flower Bed (10' × 4')",
    category: 'Parking & Landscaping',
    w: 120,
    d: 48,
    h: 24,
    color: '#be185d',
    tags: ['landscape', 'landscaping', 'flower', 'planter', 'garden', 'bed', 'planting'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-W2(w) + 4, -W2(d) + 4, W2(w) - 4, W2(d) - 4),
      ...Array.from({ length: 5 }, (_, i) =>
        circle(-W2(w) + 16 + i * 22, (i % 2 === 0 ? -1 : 1) * 5, 9)
      ),
    ],
  },
  {
    libKind: 'pathway-pavers',
    name: "Flagstone / Paver Walkway (12' × 4')",
    category: 'Parking & Landscaping',
    w: 144,
    d: 48,
    h: 3,
    color: '#a8a29e',
    tags: ['landscape', 'landscaping', 'walkway', 'pathway', 'pavers', 'sidewalk', 'hardscape'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      line(-W2(w), 0, W2(w), 0),
      ...Array.from({ length: 5 }, (_, i) =>
        line(-W2(w) + (i + 1) * (w / 6), -W2(d), -W2(w) + (i + 1) * (w / 6), W2(d))
      ),
    ],
  },
  {
    libKind: 'lawn-turf',
    name: "Landscaped Lawn / Turf Area (20' × 15')",
    category: 'Parking & Landscaping',
    w: 240,
    d: 180,
    h: 2,
    color: '#22c55e',
    tags: ['landscape', 'landscaping', 'lawn', 'grass', 'turf', 'yard', 'green'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-W2(w) + 4, -W2(d) + 4, W2(w) - 4, W2(d) - 4),
      line(-W2(w) * 0.5, -W2(d) * 0.4, -W2(w) * 0.5 + 8, -W2(d) * 0.4 - 8),
      line(0, 0, 8, -8),
      line(W2(w) * 0.45, W2(d) * 0.35, W2(w) * 0.45 + 8, W2(d) * 0.35 - 8),
    ],
  },
  {
    libKind: 'site-bench',
    name: "Outdoor Park & Plaza Bench (6')",
    category: 'Parking & Landscaping',
    w: 72,
    d: 26,
    h: 34,
    color: '#8a5a33',
    tags: ['landscape', 'landscaping', 'bench', 'seating', 'park', 'outdoor', 'site'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-W2(w), -W2(d), W2(w), -W2(d) + 6),
      line(-W2(w) + 4, 0, W2(w) - 4, 0),
      rect(-W2(w), -W2(d), -W2(w) + 3, W2(d)),
      rect(W2(w) - 3, -W2(d), W2(w), W2(d)),
    ],
  },

  // ------------------------------------------------------------------ WORKSHOP & OFFICE STORAGE
  {
    libKind: 'storage-cabinet',
    name: "Workshop Storage Cabinet Run (5' Wide)",
    category: 'Furniture',
    w: 60,
    d: 24,
    h: 84,
    color: '#475569',
    tags: ['cabinet', 'storage', 'workshop', 'garage', 'tool', 'locker', 'closet'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      line(-W2(w), W2(d) - 2.5, W2(w), W2(d) - 2.5),
      line(0, -W2(d), 0, W2(d)),
      line(-W2(w), -W2(d), 0, W2(d) - 2.5),
      line(0, -W2(d), W2(w), W2(d) - 2.5),
      rect(-5, W2(d) - 1.5, -1.5, W2(d) + 1),
      rect(1.5, W2(d) - 1.5, 5, W2(d) + 1),
    ],
  },
  {
    libKind: 'workbench',
    name: "Workshop Bench & Lower Cabinets (6')",
    category: 'Furniture',
    w: 72,
    d: 30,
    h: 36,
    color: '#92400e',
    tags: ['workbench', 'bench', 'workshop', 'cabinet', 'counter', 'tools', 'shop'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-W2(w) + 2, -W2(d) + 2, W2(w) - 2, -W2(d) + 6),
      line(-W2(w) / 3, -W2(d) + 6, -W2(w) / 3, W2(d)),
      line(W2(w) / 3, -W2(d) + 6, W2(w) / 3, W2(d)),
      rect(W2(w) - 14, W2(d) - 7, W2(w) - 5, W2(d) + 2),
    ],
  },
  {
    libKind: 'office-desk',
    name: "Executive Office Desk & Chair (5')",
    category: 'Furniture',
    w: 60,
    d: 30,
    h: 30,
    color: '#78350f',
    tags: ['desk', 'office', 'chair', 'workstation', 'study', 'computer'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      rect(-W2(w) + 3, -W2(d) + 3, -W2(w) + 18, W2(d) - 3),
      rect(W2(w) - 18, -W2(d) + 3, W2(w) - 3, W2(d) - 3),
      rect(-11, -W2(d) + 6, 11, -W2(d) + 12),
      circle(0, W2(d) + 13, 10),
      arc(0, W2(d) + 13, 12, 20, 160),
    ],
  },
  {
    libKind: 'shelving-rack',
    name: "Industrial Steel Shelving Rack (4')",
    category: 'Furniture',
    w: 48,
    d: 20,
    h: 78,
    color: '#64748b',
    tags: ['shelving', 'rack', 'storage', 'warehouse', 'workshop', 'steel', 'shelves'],
    symbol: (w, d) => [
      rect(-W2(w), -W2(d), W2(w), W2(d)),
      line(-W2(w), -W2(d), W2(w), W2(d)),
      line(W2(w), -W2(d), -W2(w), W2(d)),
      rect(-W2(w), -W2(d), -W2(w) + 2.5, -W2(d) + 2.5),
      rect(W2(w) - 2.5, -W2(d), W2(w), -W2(d) + 2.5),
      rect(-W2(w), W2(d) - 2.5, -W2(w) + 2.5, W2(d)),
      rect(W2(w) - 2.5, W2(d) - 2.5, W2(w), W2(d)),
    ],
  },
];

/** Library component definitions (merged into the project's blocks). */
export function createLibraryBlocks(): BlockDefinition[] {
  return SPECS.map((s) => ({
    id: `lib-${s.libKind}`,
    name: s.name,
    category: s.category,
    kind: 'custom',
    libKind: s.libKind,
    tags: s.tags,
    mount: s.mount,
    width: s.w,
    depth: s.d,
    height: s.h,
    color: s.color,
    entities: s.symbol(s.w, s.d),
  }));
}

/** Search across names, categories and keywords. */
export function searchBlocks(blocks: BlockDefinition[], q: string, category?: string): BlockDefinition[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  return blocks.filter((b) => {
    if (category && category !== 'All' && b.category !== category) return false;
    if (!terms.length) return true;
    const hay = `${b.name} ${b.category} ${(b.tags || []).join(' ')}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

export const LIBRARY_CATEGORIES = [
  'All',
  'Parking & Landscaping',
  'Cabin & Living',
  'Kitchen & Bath',
  'Stairs, Porches & Site',
  'Furniture',
  'Plumbing',
  'Electrical',
  'HVAC',
  'Kitchen',
  'Architecture',
  'Site',
  'Custom',
];
