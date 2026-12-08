import type { FloorEntity, Point, WallEntity } from '../types/model';
import { joinedWallCorners, lineX, wallFaces } from './wallJoins';
import { exteriorSideOf } from './openings';

export interface WallExteriorFinishSegment {
  wallId: string;
  levelId: string;
  start: Point;
  end: Point;
  dir: Point;
  outwardNormal: Point;
  length: number;
  thickness: number;
  exteriorSide: 'left' | 'right';
}

export interface WallFinishSnapResult {
  point: Point;
  kind: 'exterior-corner' | 'exterior-face' | 'exterior-edge-align';
  wallId: string;
  segment: WallExteriorFinishSegment;
  secondarySegment?: WallExteriorFinishSegment;
  distance: number;
  label: string;
}

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const scale = (v: Point, k: number): Point => ({ x: v.x * k, y: v.y * k });
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
const len = (v: Point): number => Math.hypot(v.x, v.y);
const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const perpLeft = (u: Point): Point => ({ x: -u.y, y: u.x });
const unit = (v: Point): Point => {
  const l = len(v);
  return l < 1e-9 ? { x: 1, y: 0 } : { x: v.x / l, y: v.y / l };
};

function projectToSegment(
  p: Point,
  a: Point,
  b: Point
): { point: Point; t: number; s: number; length: number; distance: number } {
  const ab = sub(b, a);
  const length = len(ab);
  if (length < 1e-6) {
    return { point: a, t: 0, s: 0, length: 0, distance: dist(p, a) };
  }
  const dir = { x: ab.x / length, y: ab.y / length };
  const s = dot(sub(p, a), dir);
  const clampedS = Math.max(0, Math.min(length, s));
  const pt = { x: a.x + dir.x * clampedS, y: a.y + dir.y * clampedS };
  return {
    point: pt,
    t: clampedS / length,
    s,
    length,
    distance: dist(p, pt),
  };
}

/**
 * Computes the exterior finish line segment for every wall in `walls`,
 * respecting each wall's thickness, justification, mitered/joined corners, and exterior side.
 */
export function getWallExteriorFinishSegments(
  walls: WallEntity[]
): WallExteriorFinishSegment[] {
  if (!walls || walls.length === 0) return [];

  // Group walls by level so exteriorSideOf and joinedWallCorners resolve cleanly per level
  const byLevel = new Map<string, WallEntity[]>();
  for (const w of walls) {
    const lid = w.levelId || 'level-1';
    const arr = byLevel.get(lid);
    if (arr) arr.push(w);
    else byLevel.set(lid, [w]);
  }

  const out: WallExteriorFinishSegment[] = [];
  for (const [levelId, levelWalls] of byLevel.entries()) {
    for (const wall of levelWalls) {
      if (dist(wall.start, wall.end) < 1e-3) continue;
      const faces = wallFaces(wall);
      const extSide = exteriorSideOf(wall, levelWalls);
      const corners = joinedWallCorners(wall, levelWalls);
      // corners = [startLeft, endLeft, endRight, startRight]
      const start = extSide === 'left' ? corners[0] : corners[3];
      const end = extSide === 'left' ? corners[1] : corners[2];
      const segLen = dist(start, end);
      if (segLen < 1e-3) continue;

      const dir = unit(sub(end, start));
      const outwardNormal =
        extSide === 'left' ? faces.n : { x: -faces.n.x, y: -faces.n.y };

      out.push({
        wallId: wall.id,
        levelId,
        start,
        end,
        dir,
        outwardNormal,
        length: segLen,
        thickness: wall.thickness,
        exteriorSide: extSide,
      });
    }
  }

  return out;
}

/**
 * Snaps a single 2D point (e.g. a dragged floor slab vertex or sketch point)
 * onto the nearest wall exterior finish corner or wall exterior finish face line.
 */
export function snapPointToWallExteriorFinish(
  point: Point,
  walls: WallEntity[],
  tolerance: number
): WallFinishSnapResult | null {
  const segments = getWallExteriorFinishSegments(walls);
  if (segments.length === 0) return null;

  // Priority 1: Exact exterior finish corners (segment endpoints & finish-line intersections)
  let bestCorner: WallFinishSnapResult | null = null;
  const cornerTol = tolerance * 1.15;

  for (const seg of segments) {
    for (const corner of [seg.start, seg.end]) {
      const d = dist(point, corner);
      if (d <= cornerTol && (!bestCorner || d < bestCorner.distance)) {
        bestCorner = {
          point: corner,
          kind: 'exterior-corner',
          wallId: seg.wallId,
          segment: seg,
          distance: d,
          label: 'Wall Ext. Finish Corner',
        };
      }
    }
  }

  // Also check pairwise intersections of nearby exterior finish lines (handles T-joins / non-mitered corners)
  for (let i = 0; i < segments.length; i++) {
    const a = segments[i];
    for (let j = i + 1; j < segments.length; j++) {
      const b = segments[j];
      if (Math.abs(dot(a.dir, b.dir)) > 0.995) continue;
      const ix = lineX(a.start, a.dir, b.start, b.dir);
      if (!ix) continue;
      const d = dist(point, ix);
      if (d > cornerTol) continue;

      // Ensure intersection is reasonably close to both wall finish segments
      const projA = projectToSegment(ix, a.start, a.end);
      const projB = projectToSegment(ix, b.start, b.end);
      const reachA = Math.max(18, a.thickness * 2.5);
      const reachB = Math.max(18, b.thickness * 2.5);
      if (projA.distance <= reachA && projB.distance <= reachB) {
        if (!bestCorner || d < bestCorner.distance - 0.05) {
          bestCorner = {
            point: ix,
            kind: 'exterior-corner',
            wallId: a.wallId,
            segment: a,
            secondarySegment: b,
            distance: d,
            label: 'Wall Ext. Finish Corner',
          };
        }
      }
    }
  }

  if (bestCorner) return bestCorner;

  // Priority 2: Closest projection onto a wall's exterior finish edge (with slight end extension)
  let bestFace: WallFinishSnapResult | null = null;
  for (const seg of segments) {
    const proj = projectToSegment(point, seg.start, seg.end);
    const maxExt = Math.max(12, seg.thickness * 1.5);
    let candidatePt = proj.point;
    let candidateDist = proj.distance;

    // Allow snapping to the collinear exterior finish line slightly past the end of a wall
    if (proj.s < 0 && proj.s >= -maxExt) {
      const extPt = add(seg.start, scale(seg.dir, proj.s));
      const dExt = dist(point, extPt);
      if (dExt < candidateDist) {
        candidatePt = extPt;
        candidateDist = dExt;
      }
    } else if (proj.s > seg.length && proj.s <= seg.length + maxExt) {
      const extPt = add(seg.start, scale(seg.dir, proj.s));
      const dExt = dist(point, extPt);
      if (dExt < candidateDist) {
        candidatePt = extPt;
        candidateDist = dExt;
      }
    }

    if (candidateDist <= tolerance && (!bestFace || candidateDist < bestFace.distance)) {
      bestFace = {
        point: candidatePt,
        kind: 'exterior-face',
        wallId: seg.wallId,
        segment: seg,
        distance: candidateDist,
        label: 'Wall Ext. Finish',
      };
    }
  }

  return bestFace;
}

/**
 * Moves edge `edgeIndex` of a polygon parallel to itself so that it passes through `targetPoint`.
 */
export function movePolygonEdgeParallel(
  polygon: Point[],
  edgeIndex: number,
  targetPoint: Point
): Point[] {
  const n = polygon.length;
  if (n < 3 || edgeIndex < 0 || edgeIndex >= n) return polygon;
  const i = edgeIndex;
  const j = (edgeIndex + 1) % n;
  const pA = polygon[i];
  const pB = polygon[j];
  const eDir = unit(sub(pB, pA));
  const eNorm = perpLeft(eDir);
  const mid = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
  const signedOffset = dot(sub(targetPoint, mid), eNorm);
  const delta = scale(eNorm, signedOffset);

  return polygon.map((pt, idx) =>
    idx === i || idx === j ? add(pt, delta) : pt
  );
}

/**
 * Adjusts a floor slab edge (`edgeIndex`) toward `targetPoint`, snapping the entire edge
 * flush onto any parallel wall exterior finish line within `tolerance`.
 */
export function snapFloorEdgeToWallExteriorFinish(
  floor: FloorEntity,
  edgeIndex: number,
  targetPoint: Point,
  walls: WallEntity[],
  tolerance: number
): { polygon: Point[]; snappedPoint: Point; snap: WallFinishSnapResult | null } {
  const poly = floor.polygon;
  const n = poly.length;
  if (n < 3 || edgeIndex < 0 || edgeIndex >= n) {
    return { polygon: poly, snappedPoint: targetPoint, snap: null };
  }

  const i = edgeIndex;
  const j = (edgeIndex + 1) % n;
  const pA = poly[i];
  const pB = poly[j];
  const edgeLen = dist(pA, pB);
  if (edgeLen < 1e-3) {
    return { polygon: poly, snappedPoint: targetPoint, snap: null };
  }

  const eDir = unit(sub(pB, pA));
  const eNorm = perpLeft(eDir);
  const mid = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
  const rawOffset = dot(sub(targetPoint, mid), eNorm);
  const edgeMinS = Math.min(dot(pA, eDir), dot(pB, eDir));
  const edgeMaxS = Math.max(dot(pA, eDir), dot(pB, eDir));

  const segments = getWallExteriorFinishSegments(walls);
  let bestParallel: {
    seg: WallExteriorFinishSegment;
    wallOffset: number;
    diff: number;
  } | null = null;

  for (const seg of segments) {
    // Only snap edge-to-edge against parallel (or near-parallel) wall exterior finish lines
    if (Math.abs(dot(eDir, seg.dir)) < 0.985) continue;

    // Check overlap along the edge direction (with generous margin so adjacent wall alignments snap too)
    const s1 = dot(seg.start, eDir);
    const s2 = dot(seg.end, eDir);
    const segMinS = Math.min(s1, s2);
    const segMaxS = Math.max(s1, s2);
    const margin = Math.max(24, seg.thickness * 2);
    if (segMaxS < edgeMinS - margin || segMinS > edgeMaxS + margin) continue;

    const wallOffset = dot(sub(seg.start, mid), eNorm);
    const diff = Math.abs(rawOffset - wallOffset);
    if (diff <= tolerance && (!bestParallel || diff < bestParallel.diff)) {
      bestParallel = { seg, wallOffset, diff };
    }
  }

  if (bestParallel) {
    const snappedMid = add(mid, scale(eNorm, bestParallel.wallOffset));
    const nextPoly = movePolygonEdgeParallel(poly, edgeIndex, snappedMid);
    return {
      polygon: nextPoly,
      snappedPoint: snappedMid,
      snap: {
        point: snappedMid,
        kind: 'exterior-edge-align',
        wallId: bestParallel.seg.wallId,
        segment: bestParallel.seg,
        distance: bestParallel.diff,
        label: 'Wall Ext. Finish',
      },
    };
  }

  // Fallback: check if the cursor is right on an exterior finish corner/face
  const ptSnap = snapPointToWallExteriorFinish(targetPoint, walls, tolerance);
  if (ptSnap) {
    const nextPoly = movePolygonEdgeParallel(poly, edgeIndex, ptSnap.point);
    return {
      polygon: nextPoly,
      snappedPoint: ptSnap.point,
      snap: ptSnap,
    };
  }

  return {
    polygon: movePolygonEdgeParallel(poly, edgeIndex, targetPoint),
    snappedPoint: targetPoint,
    snap: null,
  };
}

/**
 * Snaps every edge and vertex of a floor slab polygon to the nearest wall exterior finish
 * line / corner within `maxSnapDist` inches.
 */
export function snapFloorPolygonToWallExteriorFinish(
  floor: FloorEntity,
  walls: WallEntity[],
  maxSnapDist = 24
): { polygon: Point[]; snappedEdges: number; snappedVertices: number } {
  const segments = getWallExteriorFinishSegments(walls);
  if (segments.length === 0 || floor.polygon.length < 3) {
    return { polygon: floor.polygon, snappedEdges: 0, snappedVertices: 0 };
  }

  let poly = floor.polygon.map((p) => ({ ...p }));
  let snappedEdges = 0;
  let snappedVertices = 0;

  // Step 1: Align each edge parallel to a nearby wall exterior finish line
  for (let i = 0; i < poly.length; i++) {
    const pA = poly[i];
    const pB = poly[(i + 1) % poly.length];
    const mid = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
    const res = snapFloorEdgeToWallExteriorFinish(
      { ...floor, polygon: poly },
      i,
      mid,
      walls,
      maxSnapDist
    );
    if (res.snap && res.snap.kind === 'exterior-edge-align') {
      poly = res.polygon;
      snappedEdges++;
    }
  }

  // Step 2: Snap any vertex close to an exact exterior finish corner
  poly = poly.map((pt) => {
    const hit = snapPointToWallExteriorFinish(pt, walls, maxSnapDist);
    if (hit && hit.kind === 'exterior-corner') {
      snappedVertices++;
      return hit.point;
    }
    return pt;
  });

  return { polygon: poly, snappedEdges, snappedVertices };
}
