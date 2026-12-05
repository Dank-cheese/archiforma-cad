import type {
  ArchEntity,
  ArchModel,
  BlockDefinition,
  BlockInstanceEntity,
  DoorEntity,
  ExteriorFinish,
  FloorEntity,
  Point,
  RoofEntity,
  RoofStyle,
  RoomEntity,
  WallEntity,
  WindowEntity,
} from '../types/model';
import { computeModelExtents } from './geometry';

export interface AiRoomSpec {
  name: string;
  xFt: number;
  yFt: number;
  widthFt: number;
  depthFt: number;
  floorMaterial: 'wood' | 'tile' | 'concrete' | 'stone';
  kind:
    | 'living'
    | 'kitchen'
    | 'dining'
    | 'bedroom'
    | 'bathroom'
    | 'garage'
    | 'office'
    | 'hallway'
    | 'porch';
}

export interface AiDoorSpec {
  roomIndex: number;
  side: 'north' | 'south' | 'east' | 'west';
  offsetRatio: number;
  widthIn: number;
  kind: 'single' | 'double' | 'sliding' | 'garage';
}

export interface AiWindowSpec {
  roomIndex: number;
  side: 'north' | 'south' | 'east' | 'west';
  offsetRatio: number;
  widthIn: number;
  heightIn: number;
}

export interface AiFurnitureSpec {
  roomIndex: number;
  kind:
    | 'sofa'
    | 'bed'
    | 'table-chairs'
    | 'kitchen-counter'
    | 'fridge'
    | 'stove'
    | 'toilet'
    | 'sink'
    | 'bathtub'
    | 'fireplace';
  relX: number;
  relY: number;
  rotationDeg: number;
}

export interface AiFloorPlanSpec {
  projectName: string;
  summary: string;
  roofStyle: RoofStyle;
  roofSlope: number;
  exteriorFinish: ExteriorFinish;
  rooms: AiRoomSpec[];
  doors: AiDoorSpec[];
  windows: AiWindowSpec[];
  furniture: AiFurnitureSpec[];
}

export interface BuiltAiFloorPlan {
  nextModel: ArchModel;
  stats: {
    rooms: number;
    walls: number;
    doors: number;
    windows: number;
    furniture: number;
    totalSqFt: number;
    footprintWidthFt: number;
    footprintDepthFt: number;
  };
}

interface RawWallSeg {
  axis: 'h' | 'v';
  coord: number; // y for h, x for v (in inches)
  start: number; // x0 for h, y0 for v (in inches)
  end: number;   // x1 for h, y1 for v (in inches)
  roomIndices: number[];
}

const VALID_FINISHES = new Set<ExteriorFinish>([
  'lap-siding',
  'brick',
  'stucco',
  'board-batten',
  'wood-cladding',
  'stone',
  'fiber-cement',
  'concrete',
]);

const VALID_ROOF_STYLES = new Set<RoofStyle>(['gable', 'hip', 'shed', 'flat', 'mansard']);

function snapInches(ft: number): number {
  const inches = Math.round(ft * 2) * 6; // snap to 6-inch increments for ultra-clean CAD alignment
  return Math.max(0, inches);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function findBlockForKind(blocks: BlockDefinition[], kind: AiFurnitureSpec['kind']): BlockDefinition | undefined {
  if (kind === 'fireplace') {
    return (
      blocks.find((b) => b.libKind === 'fireplace-stone') ||
      blocks.find((b) => b.name.toLowerCase().includes('fireplace'))
    );
  }
  const direct = blocks.find((b) => b.kind === kind);
  if (direct) return direct;
  const tagMatch = blocks.find(
    (b) =>
      b.tags?.some((t) => t.toLowerCase().includes(kind.split('-')[0])) ||
      b.name.toLowerCase().includes(kind.split('-')[0])
  );
  return tagMatch;
}

/**
 * Splits overlapping collinear room edges into elementary non-overlapping segments,
 * classifying each elementary segment as exterior (1 adjacent room) or interior (2+ adjacent rooms).
 */
function buildCleanWallSegments(
  rects: Array<{ x0: number; y0: number; x1: number; y1: number; idx: number }>
): RawWallSeg[] {
  const hGroups = new Map<number, Array<{ s: number; e: number; idx: number }>>();
  const vGroups = new Map<number, Array<{ s: number; e: number; idx: number }>>();

  const addH = (y: number, x0: number, x1: number, idx: number) => {
    if (x1 <= x0) return;
    const arr = hGroups.get(y) ?? [];
    arr.push({ s: x0, e: x1, idx });
    hGroups.set(y, arr);
  };
  const addV = (x: number, y0: number, y1: number, idx: number) => {
    if (y1 <= y0) return;
    const arr = vGroups.get(x) ?? [];
    arr.push({ s: y0, e: y1, idx });
    vGroups.set(x, arr);
  };

  for (const r of rects) {
    addH(r.y0, r.x0, r.x1, r.idx);
    addH(r.y1, r.x0, r.x1, r.idx);
    addV(r.x0, r.y0, r.y1, r.idx);
    addV(r.x1, r.y0, r.y1, r.idx);
  }

  const out: RawWallSeg[] = [];

  const splitAxis = (
    axis: 'h' | 'v',
    groups: Map<number, Array<{ s: number; e: number; idx: number }>>
  ) => {
    for (const [coord, spans] of groups.entries()) {
      const bpSet = new Set<number>();
      for (const sp of spans) {
        bpSet.add(sp.s);
        bpSet.add(sp.e);
      }
      const bps = Array.from(bpSet).sort((a, b) => a - b);
      for (let i = 0; i < bps.length - 1; i++) {
        const a = bps[i];
        const b = bps[i + 1];
        if (b - a < 6) continue;
        const mid = (a + b) / 2;
        const touching = new Set<number>();
        for (const sp of spans) {
          if (sp.s <= mid && sp.e >= mid) touching.add(sp.idx);
        }
        if (touching.size > 0) {
          out.push({
            axis,
            coord,
            start: a,
            end: b,
            roomIndices: Array.from(touching),
          });
        }
      }
    }
  };

  splitAxis('h', hGroups);
  splitAxis('v', vGroups);
  return out;
}

/**
 * Converts a structured AI Floor Plan specification into a complete, editable ARCHIFORMA model.
 */
export function buildModelFromAiFloorPlan(
  currentModel: ArchModel,
  spec: AiFloorPlanSpec,
  options: { mode: 'replace' | 'append'; levelId?: string }
): BuiltAiFloorPlan {
  const levelId = options.levelId || currentModel.activeLevelId || 'level-1';
  const uid = `ai-${Date.now().toString(36)}`;

  // Normalize rooms so minX = 0, minY = 0
  const sanitizedRooms = spec.rooms
    .filter(
      (r) =>
        r &&
        Number.isFinite(r.xFt) &&
        Number.isFinite(r.yFt) &&
        Number.isFinite(r.widthFt) &&
        Number.isFinite(r.depthFt) &&
        r.widthFt >= 3 &&
        r.depthFt >= 3
    )
    .slice(0, 24);

  if (sanitizedRooms.length === 0) {
    throw new Error('No valid rooms were provided in the AI floor plan.');
  }

  const rawMinX = Math.min(...sanitizedRooms.map((r) => r.xFt));
  const rawMinY = Math.min(...sanitizedRooms.map((r) => r.yFt));

  let offsetX = 0;
  let offsetY = 0;
  if (options.mode === 'append' && currentModel.entities.length > 0) {
    const ext = computeModelExtents(currentModel.entities.filter((e) => e.type !== 'camera'));
    if (Number.isFinite(ext.maxX) && Number.isFinite(ext.minY)) {
      offsetX = Math.ceil((ext.maxX + 96) / 12) * 12;
      offsetY = Math.floor(ext.minY / 12) * 12;
    }
  }

  const rects = sanitizedRooms.map((r, idx) => {
    const x0 = offsetX + snapInches(r.xFt - rawMinX);
    const y0 = offsetY + snapInches(r.yFt - rawMinY);
    const w = Math.max(48, snapInches(r.widthFt));
    const d = Math.max(48, snapInches(r.depthFt));
    return {
      idx,
      spec: r,
      x0,
      y0,
      x1: x0 + w,
      y1: y0 + d,
      w,
      d,
    };
  });

  const minX = Math.min(...rects.map((r) => r.x0));
  const minY = Math.min(...rects.map((r) => r.y0));
  const maxX = Math.max(...rects.map((r) => r.x1));
  const maxY = Math.max(...rects.map((r) => r.y1));

  const exteriorFinish: ExteriorFinish = VALID_FINISHES.has(spec.exteriorFinish)
    ? spec.exteriorFinish
    : 'lap-siding';
  const roofStyle: RoofStyle = VALID_ROOF_STYLES.has(spec.roofStyle) ? spec.roofStyle : 'gable';
  const roofSlope =
    roofStyle === 'flat' ? 0 : clamp(Number(spec.roofSlope) || 22, 6, 38);

  // 1. Clean deduplicated wall segments
  const rawSegs = buildCleanWallSegments(rects);
  const walls: WallEntity[] = rawSegs.map((seg, idx) => {
    const isExterior = seg.roomIndices.length === 1;
    const start: Point =
      seg.axis === 'h'
        ? { x: seg.start, y: seg.coord }
        : { x: seg.coord, y: seg.start };
    const end: Point =
      seg.axis === 'h'
        ? { x: seg.end, y: seg.coord }
        : { x: seg.coord, y: seg.end };
    return {
      id: `${uid}-w-${idx}`,
      type: 'wall',
      layer: 'A-WALL',
      levelId,
      wallTypeId: isExterior ? 'wt-ext-2x6' : 'wt-int-45',
      start,
      end,
      thickness: isExterior ? 6.5 : 4.5,
      height: 108,
      baseOffset: 0,
      justification: 'center',
      exteriorFinish: isExterior ? exteriorFinish : undefined,
      interiorFinish: 'paint',
      structural: isExterior,
    };
  });

  // Helper to locate best wall for a (roomIndex, side, offsetRatio) request
  const findWallForRoomSide = (
    roomIdx: number,
    side: 'north' | 'south' | 'east' | 'west',
    ratio: number,
    requireExterior: boolean
  ): { wall: WallEntity; wallOffset: number; segLen: number; isExterior: boolean } | null => {
    const rect = rects[roomIdx];
    if (!rect) return null;

    const targetAxis = side === 'north' || side === 'south' ? 'h' : 'v';
    const targetCoord =
      side === 'north'
        ? rect.y0
        : side === 'south'
        ? rect.y1
        : side === 'west'
        ? rect.x0
        : rect.x1;
    const targetMin = targetAxis === 'h' ? rect.x0 : rect.y0;
    const targetMax = targetAxis === 'h' ? rect.x1 : rect.y1;
    const targetPos = targetMin + clamp(ratio, 0.15, 0.85) * (targetMax - targetMin);

    let best: { wall: WallEntity; wallOffset: number; segLen: number; isExterior: boolean; dist: number } | null = null;

    for (let i = 0; i < rawSegs.length; i++) {
      const seg = rawSegs[i];
      if (seg.axis !== targetAxis || Math.abs(seg.coord - targetCoord) > 1) continue;
      if (seg.end <= targetMin + 1 || seg.start >= targetMax - 1) continue;
      const isExt = seg.roomIndices.length === 1;
      if (requireExterior && !isExt) continue;
      const segLen = seg.end - seg.start;
      const clampedPos = clamp(targetPos, seg.start + 12, seg.end - 12);
      const distToTarget = Math.abs(clampedPos - targetPos);
      const wallOffset = clamp((clampedPos - seg.start) / segLen, 0.18, 0.82);
      if (!best || distToTarget < best.dist - 0.5 || (Math.abs(distToTarget - best.dist) <= 0.5 && segLen > best.segLen)) {
        best = {
          wall: walls[i],
          wallOffset,
          segLen,
          isExterior: isExt,
          dist: distToTarget,
        };
      }
    }
    return best;
  };

  // Track occupied intervals per wall so doors & windows never collide
  const wallOccupied = new Map<string, Array<[number, number]>>();
  const canPlaceOnWall = (wallId: string, segLen: number, offset: number, width: number): number | null => {
    if (segLen < width + 10) return null;
    const halfW = width / 2 + 4;
    const occ = wallOccupied.get(wallId) ?? [];
    const candidates = [offset, 0.5, 0.35, 0.65, 0.25, 0.75];
    for (const cand of candidates) {
      const center = cand * segLen;
      const lo = center - halfW;
      const hi = center + halfW;
      if (lo < 4 || hi > segLen - 4) continue;
      if (!occ.some(([a, b]) => lo < b && hi > a)) {
        occ.push([lo, hi]);
        wallOccupied.set(wallId, occ);
        return cand;
      }
    }
    return null;
  };

  // 2. Doors
  const doors: DoorEntity[] = [];
  let doorNum = 1;
  for (const d of spec.doors || []) {
    const match = findWallForRoomSide(d.roomIndex, d.side, d.offsetRatio, false);
    if (!match) continue;
    const width = clamp(Math.round(d.widthIn || 32), 28, match.segLen - 12);
    if (width < 28) continue;
    const placedOffset = canPlaceOnWall(match.wall.id, match.segLen, match.wallOffset, width);
    if (placedOffset === null) continue;

    const kind = d.kind === 'garage' && match.isExterior ? 'garage' : d.kind || 'single';
    const doorTypeId =
      kind === 'garage'
        ? 'dt-garage-108x84'
        : kind === 'sliding'
        ? 'dt-sl-72x80'
        : kind === 'double'
        ? 'dt-dbl-60x80'
        : match.isExterior
        ? 'dt-36x80'
        : 'dt-32x80';

    doors.push({
      id: `${uid}-d-${doorNum}`,
      type: 'door',
      layer: 'A-DOOR',
      levelId,
      mark: `D${doorNum}`,
      doorTypeId,
      wallId: match.wall.id,
      offset: placedOffset,
      width,
      height: kind === 'garage' ? 84 : 80,
      swing: doorNum % 2 === 0 ? 'right-in' : 'left-in',
      kind,
      depthPosition: match.isExterior ? 'exterior' : 'center',
      trim: true,
    });
    doorNum++;
  }

  // Ensure at least one exterior entry door exists
  if (!doors.some((dr) => {
    const wIdx = walls.findIndex((w) => w.id === dr.wallId);
    return wIdx >= 0 && rawSegs[wIdx]?.roomIndices.length === 1;
  })) {
    const southExtIdx = rawSegs.findIndex(
      (s) => s.axis === 'h' && s.roomIndices.length === 1 && s.end - s.start >= 60
    );
    if (southExtIdx >= 0) {
      const seg = rawSegs[southExtIdx];
      const placed = canPlaceOnWall(walls[southExtIdx].id, seg.end - seg.start, 0.5, 36);
      if (placed !== null) {
        doors.push({
          id: `${uid}-d-entry`,
          type: 'door',
          layer: 'A-DOOR',
          levelId,
          mark: `D${doorNum++}`,
          doorTypeId: 'dt-36x80',
          wallId: walls[southExtIdx].id,
          offset: placed,
          width: 36,
          height: 80,
          swing: 'right-in',
          kind: 'single',
          depthPosition: 'exterior',
          trim: true,
        });
      }
    }
  }

  // 3. Windows (strictly on exterior perimeter walls)
  const windows: WindowEntity[] = [];
  let winNum = 1;
  for (const w of spec.windows || []) {
    const match = findWallForRoomSide(w.roomIndex, w.side, w.offsetRatio, true);
    if (!match) continue;
    const width = clamp(Math.round(w.widthIn || 48), 24, Math.min(84, match.segLen - 16));
    if (width < 24) continue;
    const height = clamp(Math.round(w.heightIn || 48), 24, 66);
    const placedOffset = canPlaceOnWall(match.wall.id, match.segLen, match.wallOffset, width);
    if (placedOffset === null) continue;

    windows.push({
      id: `${uid}-win-${winNum}`,
      type: 'window',
      layer: 'A-GLAZ',
      levelId,
      mark: `W${winNum}`,
      windowTypeId: width >= 60 ? 'wnt-60x54' : 'wnt-48x48',
      wallId: match.wall.id,
      offset: placedOffset,
      width,
      height,
      sillHeight: height >= 54 ? 28 : 36,
      depthPosition: 'exterior',
      divisions: width >= 60 ? '2x2' : '2x1',
      trim: true,
    });
    winNum++;
  }

  // 4. Rooms
  const rooms: RoomEntity[] = rects.map((r, idx) => ({
    id: `${uid}-rm-${idx}`,
    type: 'room',
    layer: 'A-AREA',
    levelId,
    mark: `${101 + idx}`,
    name: r.spec.name || `Room ${idx + 1}`,
    wallIds: walls
      .filter((_, wIdx) => rawSegs[wIdx].roomIndices.includes(idx))
      .map((w) => w.id),
    polygon: [
      { x: r.x0, y: r.y0 },
      { x: r.x1, y: r.y0 },
      { x: r.x1, y: r.y1 },
      { x: r.x0, y: r.y1 },
    ],
    labelPos: { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 },
    floorMaterial: r.spec.floorMaterial || 'wood',
  }));

  // 5. Overall structural floor slab & roof
  const footprintPoly: Point[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];

  const floorSlab: FloorEntity = {
    id: `${uid}-floor`,
    type: 'floor',
    layer: 'A-FLOR',
    levelId,
    floorTypeId: 'ft-conc-6',
    polygon: footprintPoly,
    thickness: 6,
    material: 'concrete',
    structural: true,
    foundation: true,
  };

  const roof: RoofEntity = {
    id: `${uid}-roof`,
    type: 'roof',
    layer: 'A-ROOF',
    levelId,
    polygon: footprintPoly,
    roofStyle,
    slope: roofSlope,
    thickness: 8,
    overhang: roofStyle === 'flat' ? 6 : 18,
    roofVersion: 2,
    baseOffset: 108,
    fasciaDepth: 8,
    gutter: roofStyle !== 'flat',
    material:
      roofStyle === 'flat'
        ? 'membrane'
        : exteriorFinish === 'wood-cladding' || exteriorFinish === 'board-batten'
        ? 'standing-seam'
        : 'asphalt-shingle',
  };

  // 6. Furniture / fixtures mapped to existing block definitions
  const blocks = currentModel.blocks ?? [];
  const furnitureEntities: BlockInstanceEntity[] = [];
  let furnNum = 1;
  for (const f of spec.furniture || []) {
    const rect = rects[f.roomIndex];
    if (!rect) continue;
    const def = findBlockForKind(blocks, f.kind);
    if (!def) continue;
    const marginX = Math.min(rect.w * 0.25, def.width / 2 + 8);
    const marginY = Math.min(rect.d * 0.25, def.depth / 2 + 8);
    const fx = clamp(
      rect.x0 + clamp(f.relX, 0.15, 0.85) * rect.w,
      rect.x0 + marginX,
      rect.x1 - marginX
    );
    const fy = clamp(
      rect.y0 + clamp(f.relY, 0.15, 0.85) * rect.d,
      rect.y0 + marginY,
      rect.y1 - marginY
    );
    furnitureEntities.push({
      id: `${uid}-blk-${furnNum++}`,
      type: 'block',
      layer: 'A-FURN',
      levelId,
      blockId: def.id,
      name: def.name,
      position: { x: Math.round(fx), y: Math.round(fy) },
      rotation: ((Math.round((f.rotationDeg || 0) / 90) * 90) % 360 + 360) % 360,
      scale: 1,
      width: def.width,
      depth: def.depth,
      height: def.height,
      color: def.color,
    });
  }

  const generatedEntities: ArchEntity[] = [
    floorSlab,
    ...walls,
    ...doors,
    ...windows,
    ...rooms,
    roof,
    ...furnitureEntities,
  ];

  const preservedEntities =
    options.mode === 'replace'
      ? currentModel.entities.filter(
          (e) => (e.levelId || 'level-1') !== levelId && e.type !== 'camera'
        )
      : currentModel.entities;

  const totalSqFt = Math.round(
    rects.reduce((sum, r) => sum + (r.w * r.d) / 144, 0)
  );

  const nextModel: ArchModel = {
    ...currentModel,
    projectName:
      options.mode === 'replace' && spec.projectName?.trim()
        ? spec.projectName.trim()
        : currentModel.projectName,
    entities: [...preservedEntities, ...generatedEntities],
  };

  return {
    nextModel,
    stats: {
      rooms: rooms.length,
      walls: walls.length,
      doors: doors.length,
      windows: windows.length,
      furniture: furnitureEntities.length,
      totalSqFt,
      footprintWidthFt: Math.round(((maxX - minX) / 12) * 10) / 10,
      footprintDepthFt: Math.round(((maxY - minY) / 12) * 10) / 10,
    },
  };
}
