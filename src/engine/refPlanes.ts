import {
  ArchModel,
  OsnapResult,
  Point,
  ReferencePlane,
} from '../types/model';

export const DEFAULT_REF_PLANE_COLOR = '#10b981';

export const REF_PLANE_COLORS: Array<{ label: string; value: string }> = [
  { label: 'Emerald (Revit)', value: '#10b981' },
  { label: 'Cyan', value: '#06b6d4' },
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Rose', value: '#f43f5e' },
];

export interface HorizontalPlanePreset {
  id: string;
  label: string;
  offsetFromLevel: number; // inches above active level
  color?: string;
}

export const HORIZONTAL_PLANE_PRESETS: HorizontalPlanePreset[] = [
  { id: 'sill', label: 'Window Sill', offsetFromLevel: 36, color: '#10b981' },
  { id: 'counter', label: 'Counter / Mid', offsetFromLevel: 48, color: '#06b6d4' },
  { id: 'head', label: 'Door / Window Head', offsetFromLevel: 84, color: '#10b981' },
  { id: 'ceiling', label: 'Ceiling Datum', offsetFromLevel: 96, color: '#8b5cf6' },
  { id: 'parapet', label: 'Parapet Top', offsetFromLevel: 144, color: '#f59e0b' },
];

export interface ModelBounds3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Computes plan (X, Y) and vertical (Z) extents for placing datum/reference planes cleanly around the building.
 */
export function computeModelDatumBounds(
  model: Pick<ArchModel, 'entities' | 'levels' | 'referencePlanes'>,
  marginXY = 48
): ModelBounds3D {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const eatPt = (p?: Point) => {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  };

  for (const e of model.entities) {
    if (e.type === 'wall' || e.type === 'line' || e.type === 'grid' || e.type === 'beam') {
      eatPt(e.start);
      eatPt(e.end);
    } else if (e.type === 'floor' || e.type === 'roof' || e.type === 'room') {
      for (const p of e.polygon || []) eatPt(p);
    } else if (e.type === 'column' || e.type === 'footing') {
      eatPt(e.position);
    } else if (e.type === 'rectangle') {
      eatPt(e.p1);
      eatPt(e.p2);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || maxX - minX < 24) {
    minX = 0;
    maxX = 336;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY - minY < 24) {
    minY = 0;
    maxY = 216;
  }

  const levels = model.levels || [];
  let minZ = levels.length ? Math.min(...levels.map((l) => l.elevation)) : 0;
  let maxZ = levels.length ? Math.max(...levels.map((l) => l.elevation)) + 108 : 216;

  for (const rp of model.referencePlanes || []) {
    if (rp.kind === 'horizontal' && typeof rp.elevation === 'number') {
      if (rp.elevation < minZ) minZ = rp.elevation;
      if (rp.elevation > maxZ) maxZ = rp.elevation;
    }
  }

  return {
    minX: minX - marginXY,
    maxX: maxX + marginXY,
    minY: minY - marginXY,
    maxY: maxY + marginXY,
    minZ: Math.min(0, minZ) - 12,
    maxZ: maxZ + 36,
  };
}

export function createHorizontalRefPlane(opts: {
  name: string;
  elevation: number;
  levelId?: string;
  color?: string;
}): ReferencePlane {
  return {
    id: `rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name.trim() || 'Ref Plane',
    kind: 'horizontal',
    elevation: opts.elevation,
    levelId: opts.levelId,
    color: opts.color || DEFAULT_REF_PLANE_COLOR,
    visible: true,
    showIn3D: true,
  };
}

export function createVerticalRefPlane(opts: {
  name: string;
  start: Point;
  end: Point;
  color?: string;
}): ReferencePlane {
  return {
    id: `rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name.trim() || 'Ref Plane',
    kind: 'vertical',
    start: { ...opts.start },
    end: { ...opts.end },
    color: opts.color || DEFAULT_REF_PLANE_COLOR,
    visible: true,
    showIn3D: true,
  };
}

/**
 * Creates an axis-aligned vertical reference plane along X = coord (N–S) or Y = coord (E–W)
 * spanning the current model bounds.
 */
export function createAxisRefPlane(opts: {
  axis: 'x' | 'y';
  coord: number;
  name: string;
  model: Pick<ArchModel, 'entities' | 'levels' | 'referencePlanes'>;
  color?: string;
}): ReferencePlane {
  const b = computeModelDatumBounds(opts.model, 54);
  const start: Point =
    opts.axis === 'x' ? { x: opts.coord, y: b.minY } : { x: b.minX, y: opts.coord };
  const end: Point =
    opts.axis === 'x' ? { x: opts.coord, y: b.maxY } : { x: b.maxX, y: opts.coord };
  return createVerticalRefPlane({
    name: opts.name,
    start,
    end,
    color: opts.color,
  });
}

function segmentIntersection(a1: Point, a2: Point, b1: Point, b2: Point): Point | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom;
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;
  if (t < -0.001 || t > 1.001 || u < -0.001 || u > 1.001) return null;
  return { x: a1.x + t * dax, y: a1.y + t * day };
}

function projectPointOnSegment(p: Point, a: Point, b: Point): { point: Point; dist: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    return { point: a, dist: Math.hypot(p.x - a.x, p.y - a.y), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const pt = { x: a.x + t * dx, y: a.y + t * dy };
  return { point: pt, dist: Math.hypot(p.x - pt.x, p.y - pt.y), t };
}

/**
 * Snaps a 2D plan cursor point to visible vertical reference planes:
 * 1. Plane-to-plane intersections (highest priority)
 * 2. Endpoints & midpoints
 * 3. Perpendicular foot from refPoint (when drawing)
 * 4. Nearest point along the reference plane line
 */
export function snapPointToRefPlanes(
  cursor: Point,
  planes: ReferencePlane[] | undefined,
  tol: number,
  refPoint?: Point | null
): OsnapResult | null {
  if (!planes || planes.length === 0) return null;
  const vertical = planes.filter(
    (p): p is ReferencePlane & { start: Point; end: Point } =>
      p.kind === 'vertical' && p.visible !== false && !!p.start && !!p.end
  );
  if (vertical.length === 0) return null;

  let bestResult: OsnapResult | null = null;
  let bestScore = Infinity;
  const consider = (point: Point, type: OsnapResult['type'], entityId: string | undefined, priorityBias: number) => {
    const d = Math.hypot(cursor.x - point.x, cursor.y - point.y);
    if (d > tol) return;
    const score = d + priorityBias;
    if (score < bestScore) {
      bestScore = score;
      bestResult = { point, type, entityId };
    }
  };

  // 1. Intersections between pairs of vertical reference planes
  for (let i = 0; i < vertical.length; i++) {
    for (let j = i + 1; j < vertical.length; j++) {
      const ix = segmentIntersection(vertical[i].start, vertical[i].end, vertical[j].start, vertical[j].end);
      if (ix) consider(ix, 'Intersection', vertical[i].id, -tol * 0.35);
    }
  }

  for (const rp of vertical) {
    // 2. Endpoints & midpoint
    consider(rp.start, 'Endpoint', rp.id, -tol * 0.25);
    consider(rp.end, 'Endpoint', rp.id, -tol * 0.25);
    const mid = { x: (rp.start.x + rp.end.x) / 2, y: (rp.start.y + rp.end.y) / 2 };
    consider(mid, 'Midpoint', rp.id, -tol * 0.2);

    // 3. Perpendicular from refPoint
    if (refPoint) {
      const perp = projectPointOnSegment(refPoint, rp.start, rp.end);
      consider(perp.point, 'Perpendicular', rp.id, -tol * 0.15);
    }

    // 4. Nearest point along plane line
    const nearest = projectPointOnSegment(cursor, rp.start, rp.end);
    if (nearest.dist <= tol) {
      consider(nearest.point, 'Nearest', rp.id, 0);
    }
  }

  return bestResult;
}

/**
 * Formats the next default name for a new Reference Plane (e.g. "Ref Plane 1", "Ref Plane 2").
 */
export function nextRefPlaneName(existing: ReferencePlane[] | undefined, prefix = 'Ref Plane'): string {
  const list = existing || [];
  let n = list.length + 1;
  const used = new Set(list.map((p) => p.name.toLowerCase()));
  while (used.has(`${prefix} ${n}`.toLowerCase())) n++;
  return `${prefix} ${n}`;
}

export type BuiltinWorkPlaneId = 'wp-level' | 'wp-front' | 'wp-back' | 'wp-left' | 'wp-right';

export interface WorkPlaneOption {
  id: string;
  name: string;
  shortLabel: string;
  kind: 'horizontal' | 'vertical';
  group: 'level' | 'standard' | 'custom';
  color: string;
  elevation?: number;
}

export type ResolvedWorkPlane =
  | {
      id: string;
      name: string;
      kind: 'horizontal';
      elevation: number;
      color: string;
      isDefaultLevel: boolean;
    }
  | {
      id: string;
      name: string;
      kind: 'vertical';
      start: Point;
      end: Point;
      midpoint: Point;
      /** Unit normal pointing outward from the vertical plane in 2D plan (X, Y) */
      normal: Point;
      /** Plan rotation in degrees aligned along start → end */
      angleDeg: number;
      color: string;
      isDefaultLevel: false;
    };

/**
 * Lists all selectable Work Planes for creating BIM:
 * - Active Level (XY horizontal)
 * - Built-in Vertical Planes (Front/Back XZ, Left/Right YZ)
 * - User-created Reference Planes (Horizontal Z & Vertical Plan)
 */
export function listAvailableWorkPlanes(
  model: Pick<ArchModel, 'levels' | 'activeLevelId' | 'referencePlanes'>
): WorkPlaneOption[] {
  const levels = model.levels || [];
  const activeLvl =
    levels.find((l) => l.id === (model.activeLevelId || 'level-1')) ||
    levels[0] || { id: 'level-1', name: 'Level 1', elevation: 0 };

  const out: WorkPlaneOption[] = [
    {
      id: 'wp-level',
      name: `${activeLvl.name} (XY Horizontal)`,
      shortLabel: `${activeLvl.name} (XY)`,
      kind: 'horizontal',
      group: 'level',
      color: '#0ea5e9',
      elevation: activeLvl.elevation,
    },
    {
      id: 'wp-front',
      name: 'Front Plane (South · XZ)',
      shortLabel: 'Front (XZ)',
      kind: 'vertical',
      group: 'standard',
      color: '#10b981',
    },
    {
      id: 'wp-back',
      name: 'Back Plane (North · XZ)',
      shortLabel: 'Back (XZ)',
      kind: 'vertical',
      group: 'standard',
      color: '#10b981',
    },
    {
      id: 'wp-left',
      name: 'Left Plane (West · YZ)',
      shortLabel: 'Left (YZ)',
      kind: 'vertical',
      group: 'standard',
      color: '#06b6d4',
    },
    {
      id: 'wp-right',
      name: 'Right Plane (East · YZ)',
      shortLabel: 'Right (YZ)',
      kind: 'vertical',
      group: 'standard',
      color: '#06b6d4',
    },
  ];

  for (const rp of model.referencePlanes || []) {
    out.push({
      id: rp.id,
      name: rp.kind === 'horizontal' ? `${rp.name} (Horiz Z)` : `${rp.name} (Vert Plan)`,
      shortLabel: rp.name,
      kind: rp.kind,
      group: 'custom',
      color: rp.color || DEFAULT_REF_PLANE_COLOR,
      elevation: rp.kind === 'horizontal' ? rp.elevation ?? 0 : undefined,
    });
  }

  return out;
}

/**
 * Resolves a workPlaneId (or model.activeWorkPlaneId) into concrete 3D/2D plane geometry.
 */
export function resolveActiveWorkPlane(
  model: Pick<ArchModel, 'entities' | 'levels' | 'activeLevelId' | 'referencePlanes' | 'activeWorkPlaneId'>,
  overridePlaneId?: string | null
): ResolvedWorkPlane {
  const planeId = overridePlaneId !== undefined ? overridePlaneId : model.activeWorkPlaneId;
  const levels = model.levels || [];
  const activeLvl =
    levels.find((l) => l.id === (model.activeLevelId || 'level-1')) ||
    levels[0] || { id: 'level-1', name: 'Level 1', elevation: 0 };

  if (!planeId || planeId === 'wp-level') {
    return {
      id: 'wp-level',
      name: `${activeLvl.name} (XY)`,
      kind: 'horizontal',
      elevation: activeLvl.elevation,
      color: '#0ea5e9',
      isDefaultLevel: true,
    };
  }

  // Check if it matches a Level ID directly
  const matchingLvl = levels.find((l) => l.id === planeId);
  if (matchingLvl) {
    return {
      id: matchingLvl.id,
      name: `${matchingLvl.name} (XY)`,
      kind: 'horizontal',
      elevation: matchingLvl.elevation,
      color: '#0ea5e9',
      isDefaultLevel: matchingLvl.id === activeLvl.id,
    };
  }

  const bounds = computeModelDatumBounds(model, 0);
  const pad = 24;
  const makeVertical = (
    id: string,
    name: string,
    start: Point,
    end: Point,
    color: string,
    explicitNormal?: Point
  ): ResolvedWorkPlane => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy) || 1;
    const normal = explicitNormal || { x: -dy / len, y: dx / len };
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    return {
      id,
      name,
      kind: 'vertical',
      start,
      end,
      midpoint: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      normal,
      angleDeg,
      color,
      isDefaultLevel: false,
    };
  };

  if (planeId === 'wp-front') {
    return makeVertical(
      'wp-front',
      'Front Plane (South · XZ)',
      { x: bounds.minX - pad, y: bounds.maxY },
      { x: bounds.maxX + pad, y: bounds.maxY },
      '#10b981',
      { x: 0, y: 1 }
    );
  }
  if (planeId === 'wp-back') {
    return makeVertical(
      'wp-back',
      'Back Plane (North · XZ)',
      { x: bounds.maxX + pad, y: bounds.minY },
      { x: bounds.minX - pad, y: bounds.minY },
      '#10b981',
      { x: 0, y: -1 }
    );
  }
  if (planeId === 'wp-left') {
    return makeVertical(
      'wp-left',
      'Left Plane (West · YZ)',
      { x: bounds.minX, y: bounds.minY - pad },
      { x: bounds.minX, y: bounds.maxY + pad },
      '#06b6d4',
      { x: -1, y: 0 }
    );
  }
  if (planeId === 'wp-right') {
    return makeVertical(
      'wp-right',
      'Right Plane (East · YZ)',
      { x: bounds.maxX, y: bounds.maxY + pad },
      { x: bounds.maxX, y: bounds.minY - pad },
      '#06b6d4',
      { x: 1, y: 0 }
    );
  }

  // Custom ReferencePlane
  const rp = (model.referencePlanes || []).find((p) => p.id === planeId);
  if (rp) {
    if (rp.kind === 'horizontal') {
      return {
        id: rp.id,
        name: rp.name,
        kind: 'horizontal',
        elevation: rp.elevation ?? activeLvl.elevation,
        color: rp.color || DEFAULT_REF_PLANE_COLOR,
        isDefaultLevel: false,
      };
    }
    if (rp.start && rp.end) {
      return makeVertical(
        rp.id,
        rp.name,
        rp.start,
        rp.end,
        rp.color || DEFAULT_REF_PLANE_COLOR
      );
    }
  }

  return {
    id: 'wp-level',
    name: `${activeLvl.name} (XY)`,
    kind: 'horizontal',
    elevation: activeLvl.elevation,
    color: '#0ea5e9',
    isDefaultLevel: true,
  };
}

/**
 * Returns the Z offset (in inches) of the active horizontal Work Plane relative to the active level.
 * Returns 0 when using the default active level plane or a vertical work plane.
 */
export function computeWorkPlaneElevationOffset(
  model: Pick<ArchModel, 'entities' | 'levels' | 'activeLevelId' | 'referencePlanes' | 'activeWorkPlaneId'>,
  overridePlaneId?: string | null
): number {
  const plane = resolveActiveWorkPlane(model, overridePlaneId);
  if (plane.kind !== 'horizontal' || plane.isDefaultLevel) return 0;
  const levels = model.levels || [];
  const activeLvl =
    levels.find((l) => l.id === (model.activeLevelId || 'level-1')) ||
    levels[0] || { id: 'level-1', name: 'Level 1', elevation: 0 };
  return Math.round((plane.elevation - activeLvl.elevation) * 100) / 100;
}

/**
 * Computes BIM placement (position, rotation, elevationOffset) hosted directly on a Work Plane.
 */
export function computePlacementOnWorkPlane(
  model: Pick<ArchModel, 'entities' | 'levels' | 'activeLevelId' | 'referencePlanes' | 'activeWorkPlaneId'>,
  plane: ResolvedWorkPlane,
  _width: number,
  depth: number
): { position?: Point; rotation: number; elevationOffset: number } {
  const levels = model.levels || [];
  const activeLvl =
    levels.find((l) => l.id === (model.activeLevelId || 'level-1')) ||
    levels[0] || { id: 'level-1', name: 'Level 1', elevation: 0 };

  if (plane.kind === 'horizontal') {
    return {
      rotation: 0,
      elevationOffset: Math.round((plane.elevation - activeLvl.elevation) * 100) / 100,
    };
  }

  // Vertical plane: center the BIM object on the plane midpoint, offset by half depth along the outward normal,
  // and align rotation to the plane direction.
  const offset = Math.max(2, depth / 2 + 2);
  return {
    position: {
      x: Math.round(plane.midpoint.x + plane.normal.x * offset),
      y: Math.round(plane.midpoint.y + plane.normal.y * offset),
    },
    rotation: Math.round(plane.angleDeg * 10) / 10,
    elevationOffset: 0,
  };
}

