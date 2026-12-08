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
  RoofMaterial,
  RoofStyle,
  RoomEntity,
  WallAssemblyLayer,
  WallEntity,
  WallType,
  WindowEntity,
} from '../types/model';
import { computeModelExtents } from './geometry';
import { roofMaterialDef } from './facade';
import { defaultEdgeSlopes } from './roof';

export type AiWallSide = 'north' | 'south' | 'east' | 'west';

export type AiExteriorWallPreset =
  | 'ext-2x6'
  | 'cmu-brick-metal-stud'
  | 'cmu-8'
  | 'concrete-8'
  | 'brick-veneer'
  | 'cabin-log';

export interface AiExteriorWallAssemblySpec {
  name: string;
  preset: AiExteriorWallPreset;
  thicknessIn: number;
  structuralMaterial: 'cmu' | 'wood' | 'steel' | 'concrete';
}

export interface AiInteriorWallAssemblySpec {
  name: string;
  thicknessIn: number;
  framing: 'metal-stud' | 'wood-stud' | 'cmu';
}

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
    | 'porch'
    | 'workshop'
    | 'storage'
    | 'utility'
    | 'lobby'
    | 'conference'
    | 'retail';
}

export interface AiDoorSpec {
  roomIndex: number;
  side: AiWallSide;
  offsetRatio: number;
  widthIn: number;
  heightIn?: number;
  kind: 'single' | 'double' | 'sliding' | 'garage';
}

export interface AiWindowSpec {
  roomIndex: number;
  side: AiWallSide;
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
    | 'fireplace'
    | 'storage-cabinet'
    | 'workbench'
    | 'office-desk'
    | 'shelving-rack';
  relX: number;
  relY: number;
  rotationDeg: number;
  wallSide?: AiWallSide | 'none';
}

export interface AiFloorPlanSpec {
  projectName: string;
  summary: string;
  roofStyle: RoofStyle;
  roofSlope: number;
  roofMaterial?: RoofMaterial;
  wallHeightIn?: number;
  exteriorFinish: ExteriorFinish;
  exteriorWallAssembly?: AiExteriorWallAssemblySpec;
  interiorWallAssembly?: AiInteriorWallAssemblySpec;
  lotSide?: AiWallSide | 'none';
  includeParkingLot?: boolean;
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
    garageDoors: number;
    windows: number;
    furniture: number;
    storageUnits: number;
    totalSqFt: number;
    footprintWidthFt: number;
    footprintDepthFt: number;
    wallHeightFt: number;
    exteriorWallLabel: string;
    interiorWallLabel: string;
    roofMaterialLabel: string;
    hasParkingLot: boolean;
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

const VALID_ROOF_MATERIALS = new Set<RoofMaterial>([
  'asphalt-shingle',
  'standing-seam',
  'corrugated-metal',
  'clay-tile',
  'slate',
  'membrane',
  'green-roof',
]);

const STORAGE_KINDS = new Set<AiFurnitureSpec['kind']>([
  'storage-cabinet',
  'workbench',
  'shelving-rack',
]);

function snapInches(ft: number): number {
  const inches = Math.round(ft * 2) * 6; // snap to 6-inch increments for ultra-clean CAD alignment
  return Math.max(0, inches);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundTenth(n: number): number {
  return Math.round(n * 10) / 10;
}

function sumLayers(layers: WallAssemblyLayer[]): number {
  return Math.round(layers.reduce((s, l) => s + l.thickness, 0) * 100) / 100;
}

function findBlockForKind(blocks: BlockDefinition[], kind: AiFurnitureSpec['kind']): BlockDefinition | undefined {
  if (kind === 'fireplace') {
    return (
      blocks.find((b) => b.libKind === 'fireplace-stone') ||
      blocks.find((b) => b.name.toLowerCase().includes('fireplace'))
    );
  }
  const byLib = blocks.find((b) => b.libKind === kind);
  if (byLib) return byLib;
  const direct = blocks.find((b) => b.kind === kind);
  if (direct) return direct;
  const tagMatch = blocks.find(
    (b) =>
      b.tags?.some((t) => t.toLowerCase().includes(kind.split('-')[0])) ||
      b.name.toLowerCase().includes(kind.split('-')[0])
  );
  return tagMatch;
}

function resolveExteriorWallAssembly(
  spec: AiFloorPlanSpec,
  exteriorFinish: ExteriorFinish,
  wallHeightIn: number
): {
  wallTypeId: string;
  thickness: number;
  label: string;
  structuralMaterialId: string;
  exteriorFinish: ExteriorFinish;
  customWallType?: WallType;
} {
  const asm = spec.exteriorWallAssembly;
  const preset = asm?.preset || 'ext-2x6';

  if (preset === 'cmu-brick-metal-stud') {
    const layers: WallAssemblyLayer[] = [
      { id: 'l-brick', name: 'Brick Veneer 3-5/8"', function: 'finish1', thickness: 3.625, color: '#a84a32' },
      { id: 'l-air', name: 'Air Cavity / WRB 1"', function: 'thermal', thickness: 1.0, color: '#e2e8f0' },
      { id: 'l-cmu', name: 'CMU Block 7-5/8"', function: 'structure', thickness: 7.625, color: '#94a3b8' },
      { id: 'l-mstud', name: 'Metal Studs 3-5/8" + Insul.', function: 'thermal', thickness: 3.625, color: '#cbd5e1' },
      { id: 'l-gyp', name: 'Gypsum Board 5/8"', function: 'finish2', thickness: 0.625, color: '#f8fafc' },
    ];
    const thickness = sumLayers(layers); // 16.5"
    const name = asm?.name?.trim() || 'CMU Brick w/ Metal Studs';
    const customWallType: WallType = {
      id: 'wt-ai-cmu-brick-mstud',
      name,
      layers,
      defaultHeight: wallHeightIn,
      exteriorFinish: 'brick',
      interiorFinish: 'paint',
    };
    return {
      wallTypeId: customWallType.id,
      thickness,
      label: `${name} (${roundTenth(thickness)}")`,
      structuralMaterialId: 'cmu',
      exteriorFinish: 'brick',
      customWallType,
    };
  }

  if (preset === 'cmu-8') {
    const targetT = clamp(Number(asm?.thicknessIn) || 8, 6, 14);
    const coreT = Math.max(5.5, targetT - 0.375);
    const layers: WallAssemblyLayer[] = [
      { id: 'l-sealer', name: 'Masonry Sealer / Parapet Coat 3/8"', function: 'finish1', thickness: 0.375, color: '#cbd5e1' },
      { id: 'l-cmu', name: `CMU Block ${roundTenth(coreT)}"`, function: 'structure', thickness: coreT, color: '#94a3b8' },
    ];
    const thickness = sumLayers(layers);
    const name = asm?.name?.trim() || `CMU Block ${roundTenth(thickness)}"`;
    const customWallType: WallType = {
      id: `wt-ai-cmu-${Math.round(thickness * 10)}`,
      name,
      layers,
      defaultHeight: wallHeightIn,
      exteriorFinish: exteriorFinish === 'brick' ? 'brick' : 'concrete',
      interiorFinish: 'exposed',
    };
    return {
      wallTypeId: customWallType.id,
      thickness,
      label: `${name} (${roundTenth(thickness)}")`,
      structuralMaterialId: 'cmu',
      exteriorFinish: exteriorFinish === 'brick' ? 'brick' : 'concrete',
      customWallType,
    };
  }

  if (preset === 'brick-veneer') {
    const layers: WallAssemblyLayer[] = [
      { id: 'l-brick', name: 'Brick Veneer 3-5/8"', function: 'finish1', thickness: 3.625, color: '#a84a32' },
      { id: 'l-air', name: 'Air Gap 1"', function: 'thermal', thickness: 1.0, color: '#e2e8f0' },
      { id: 'l-sheath', name: 'Sheathing 1/2"', function: 'substrate', thickness: 0.5, color: '#d4a373' },
      {
        id: 'l-stud',
        name: asm?.structuralMaterial === 'steel' ? 'Metal Studs 3-5/8" + Batt' : 'Wood Studs 5-1/2" + Batt',
        function: 'structure',
        thickness: asm?.structuralMaterial === 'steel' ? 3.625 : 5.5,
        color: asm?.structuralMaterial === 'steel' ? '#94a3b8' : '#b45309',
      },
      { id: 'l-gyp', name: 'Gypsum Board 5/8"', function: 'finish2', thickness: 0.625, color: '#f8fafc' },
    ];
    const thickness = sumLayers(layers);
    const name = asm?.name?.trim() || 'Brick Veneer Exterior';
    const customWallType: WallType = {
      id: `wt-ai-brick-${asm?.structuralMaterial === 'steel' ? 'mstud' : 'wood'}`,
      name,
      layers,
      defaultHeight: wallHeightIn,
      exteriorFinish: 'brick',
      interiorFinish: 'paint',
    };
    return {
      wallTypeId: customWallType.id,
      thickness,
      label: `${name} (${roundTenth(thickness)}")`,
      structuralMaterialId: asm?.structuralMaterial === 'steel' ? 'a992' : 'spf2',
      exteriorFinish: 'brick',
      customWallType,
    };
  }

  if (preset === 'concrete-8') {
    return {
      wallTypeId: 'wt-conc-8',
      thickness: 8,
      label: asm?.name?.trim() || 'Concrete 8"',
      structuralMaterialId: 'conc-4000',
      exteriorFinish: 'concrete',
    };
  }

  if (preset === 'cabin-log') {
    return {
      wallTypeId: 'wt-log-round-10',
      thickness: 10,
      label: asm?.name?.trim() || 'Round Log 10"',
      structuralMaterialId: 'spf2',
      exteriorFinish: 'log-round',
    };
  }

  return {
    wallTypeId: 'wt-ext-2x6',
    thickness: 6.5,
    label: asm?.name?.trim() || 'Exterior 2x6 Frame (6.5")',
    structuralMaterialId: asm?.structuralMaterial === 'cmu' ? 'cmu' : 'spf2',
    exteriorFinish,
  };
}

function resolveInteriorWallAssembly(
  spec: AiFloorPlanSpec,
  wallHeightIn: number
): {
  wallTypeId: string;
  thickness: number;
  label: string;
  customWallType?: WallType;
} {
  const asm = spec.interiorWallAssembly;
  if (!asm) {
    return {
      wallTypeId: 'wt-int-45',
      thickness: 4.5,
      label: 'Interior 4-1/2" Partition',
    };
  }

  const targetT = clamp(Math.round((Number(asm.thicknessIn) || 4.5) * 4) / 4, 3.5, 12);
  const framing = asm.framing || 'wood-stud';
  if (Math.abs(targetT - 4.5) < 0.15 && framing === 'wood-stud') {
    return {
      wallTypeId: 'wt-int-45',
      thickness: 4.5,
      label: asm.name?.trim() || 'Interior 4-1/2" Partition',
    };
  }

  const gyp = 0.625;
  const coreT = Math.max(2.25, Math.round((targetT - gyp * 2) * 100) / 100);
  const layers: WallAssemblyLayer[] =
    framing === 'cmu'
      ? [
          { id: 'l-p1', name: 'Finish Coat 1/4"', function: 'finish1', thickness: 0.25, color: '#f1f5f9' },
          { id: 'l-core', name: `CMU Core ${roundTenth(targetT - 0.5)}"`, function: 'structure', thickness: Math.max(3, targetT - 0.5), color: '#94a3b8' },
          { id: 'l-p2', name: 'Finish Coat 1/4"', function: 'finish2', thickness: 0.25, color: '#f1f5f9' },
        ]
      : [
          { id: 'l-g1', name: 'Gypsum Board 5/8"', function: 'finish1', thickness: gyp, color: '#f8fafc' },
          {
            id: 'l-stud',
            name: framing === 'metal-stud' ? `Metal Stud ${roundTenth(coreT)}"` : `Framing Core ${roundTenth(coreT)}"`,
            function: 'structure',
            thickness: coreT,
            color: framing === 'metal-stud' ? '#94a3b8' : '#d97706',
          },
          { id: 'l-g2', name: 'Gypsum Board 5/8"', function: 'finish2', thickness: gyp, color: '#f8fafc' },
        ];

  const thickness = sumLayers(layers);
  const name = asm.name?.trim() || `Generic ${roundTenth(thickness)}" Partition`;
  const customWallType: WallType = {
    id: `wt-ai-int-${Math.round(thickness * 10)}-${framing}`,
    name,
    layers,
    defaultHeight: wallHeightIn,
    interiorFinish: 'paint',
  };
  return {
    wallTypeId: customWallType.id,
    thickness,
    label: `${name} (${roundTenth(thickness)}")`,
    customWallType,
  };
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
    .slice(0, 28);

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

  const hasWorkshop = sanitizedRooms.some((r) => r.kind === 'workshop');
  const wallHeightIn = clamp(
    Math.round(Number(spec.wallHeightIn) || (hasWorkshop ? 144 : 108)),
    96,
    192
  );

  const requestedFinish: ExteriorFinish = VALID_FINISHES.has(spec.exteriorFinish)
    ? spec.exteriorFinish
    : 'lap-siding';
  const extAsm = resolveExteriorWallAssembly(spec, requestedFinish, wallHeightIn);
  const intAsm = resolveInteriorWallAssembly(spec, wallHeightIn);
  const exteriorFinish = extAsm.exteriorFinish;

  const roofStyle: RoofStyle = VALID_ROOF_STYLES.has(spec.roofStyle) ? spec.roofStyle : 'gable';
  const roofSlope =
    roofStyle === 'flat' ? 0 : clamp(Number(spec.roofSlope) || (hasWorkshop ? 14 : 22), 6, 38);
  const roofMaterial: RoofMaterial =
    spec.roofMaterial && VALID_ROOF_MATERIALS.has(spec.roofMaterial)
      ? spec.roofMaterial
      : roofStyle === 'flat'
      ? 'membrane'
      : exteriorFinish === 'wood-cladding' || exteriorFinish === 'board-batten'
      ? 'standing-seam'
      : 'asphalt-shingle';

  const roofId = `${uid}-roof`;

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

    // Explicitly determine outward face for every exterior wall relative to its room
    let exteriorSide: 'left' | 'right' | undefined;
    if (isExterior) {
      const adjRoom = rects[seg.roomIndices[0]];
      if (adjRoom) {
        if (seg.axis === 'h') {
          const roomMidY = (adjRoom.y0 + adjRoom.y1) / 2;
          // Horizontal start->end goes +X, so plan left normal is +Y (south)
          exteriorSide = seg.coord >= roomMidY ? 'left' : 'right';
        } else {
          const roomMidX = (adjRoom.x0 + adjRoom.x1) / 2;
          // Vertical start->end goes +Y, so plan left normal is -X (west)
          exteriorSide = seg.coord <= roomMidX ? 'left' : 'right';
        }
      }
    }

    return {
      id: `${uid}-w-${idx}`,
      type: 'wall',
      layer: 'A-WALL',
      levelId,
      wallTypeId: isExterior ? extAsm.wallTypeId : intAsm.wallTypeId,
      start,
      end,
      thickness: isExterior ? extAsm.thickness : intAsm.thickness,
      height: wallHeightIn,
      baseOffset: 0,
      justification: 'center',
      exteriorFinish: isExterior ? exteriorFinish : undefined,
      exteriorSide,
      interiorFinish: 'paint',
      attachedRoofId: roofStyle !== 'flat' ? roofId : undefined,
      structural: isExterior,
      structuralMaterialId: isExterior ? extAsm.structuralMaterialId : undefined,
    };
  });

  // Helper to locate best wall for a (roomIndex, side, offsetRatio) request
  const findWallForRoomSide = (
    roomIdx: number,
    side: AiWallSide,
    ratio: number,
    requireExterior: boolean
  ): { wall: WallEntity; wallOffset: number; segLen: number; isExterior: boolean; seg: RawWallSeg } | null => {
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
    const targetPos = targetMin + clamp(ratio, 0.1, 0.9) * (targetMax - targetMin);

    let best: {
      wall: WallEntity;
      wallOffset: number;
      segLen: number;
      isExterior: boolean;
      seg: RawWallSeg;
      dist: number;
    } | null = null;

    for (let i = 0; i < rawSegs.length; i++) {
      const seg = rawSegs[i];
      if (seg.axis !== targetAxis || Math.abs(seg.coord - targetCoord) > 1) continue;
      if (seg.end <= targetMin + 1 || seg.start >= targetMax - 1) continue;
      const isExt = seg.roomIndices.length === 1;
      if (requireExterior && !isExt) continue;
      const segLen = seg.end - seg.start;
      const clampedPos = clamp(targetPos, seg.start + 8, seg.end - 8);
      const distToTarget = Math.abs(clampedPos - targetPos);
      const wallOffset = clamp((clampedPos - seg.start) / segLen, 0.12, 0.88);
      if (!best || distToTarget < best.dist - 0.5 || (Math.abs(distToTarget - best.dist) <= 0.5 && segLen > best.segLen)) {
        best = {
          wall: walls[i],
          wallOffset,
          segLen,
          isExterior: isExt,
          seg,
          dist: distToTarget,
        };
      }
    }
    return best;
  };

  // Track occupied intervals per wall so doors & windows never collide
  const wallOccupied = new Map<string, Array<[number, number]>>();
  const doorSpansByRoomSide = new Map<string, Array<[number, number]>>();

  const recordDoorSpan = (roomIdx: number, side: AiWallSide, lo: number, hi: number) => {
    const key = `${roomIdx}:${side}`;
    const arr = doorSpansByRoomSide.get(key) ?? [];
    arr.push([lo, hi]);
    doorSpansByRoomSide.set(key, arr);
  };

  const canPlaceOnWall = (wallId: string, segLen: number, offset: number, width: number): number | null => {
    if (segLen < width + 8) return null;
    const halfW = width / 2 + 2;
    const occ = wallOccupied.get(wallId) ?? [];
    const desiredCenter = clamp(offset * segLen, halfW + 3, segLen - halfW - 3);

    // 1. Try the requested position first
    const dLo = desiredCenter - halfW;
    const dHi = desiredCenter + halfW;
    if (!occ.some(([a, b]) => dLo < b && dHi > a)) {
      occ.push([dLo, dHi]);
      wallOccupied.set(wallId, occ);
      return desiredCenter / segLen;
    }

    // 2. Otherwise inspect actual free intervals along [3, segLen - 3] and pick the closest slot
    const sorted = [...occ].sort((a, b) => a[0] - b[0]);
    const gaps: Array<[number, number]> = [];
    let cursor = 3;
    for (const [a, b] of sorted) {
      if (a > cursor) gaps.push([cursor, a]);
      cursor = Math.max(cursor, b);
    }
    if (cursor < segLen - 3) gaps.push([cursor, segLen - 3]);

    let bestCenter: number | null = null;
    let bestDist = Infinity;
    for (const [gLo, gHi] of gaps) {
      if (gHi - gLo < width + 4) continue;
      const candCenter = clamp(desiredCenter, gLo + halfW, gHi - halfW);
      const dist = Math.abs(candCenter - desiredCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestCenter = candCenter;
      }
    }

    if (bestCenter !== null) {
      occ.push([bestCenter - halfW, bestCenter + halfW]);
      wallOccupied.set(wallId, occ);
      return bestCenter / segLen;
    }
    return null;
  };

  // 2. Doors (including 16' and 9' overhead garage doors)
  const doors: DoorEntity[] = [];
  let doorNum = 1;
  for (const d of spec.doors || []) {
    const match = findWallForRoomSide(d.roomIndex, d.side, d.offsetRatio, false);
    if (!match) continue;
    const maxAllowedW = Math.max(28, match.segLen - 8);
    const width = clamp(Math.round(d.widthIn || 32), 28, maxAllowedW);
    if (width < 28) continue;
    const placedOffset = canPlaceOnWall(match.wall.id, match.segLen, match.wallOffset, width);
    if (placedOffset === null) continue;

    const kind = d.kind === 'garage' && match.isExterior ? 'garage' : d.kind || 'single';
    const doorTypeId =
      kind === 'garage'
        ? width >= 156
          ? 'dt-garage-16x7'
          : 'dt-rollup-9x7'
        : kind === 'sliding'
        ? 'dt-sl-72x80'
        : kind === 'double'
        ? 'dt-dbl-60x80'
        : match.isExterior
        ? 'dt-36x80'
        : 'dt-32x80';

    const defaultDoorH = kind === 'garage' ? (wallHeightIn >= 120 ? 96 : 84) : 80;
    const height = clamp(
      Math.round(Number(d.heightIn) || defaultDoorH),
      78,
      Math.max(80, wallHeightIn - 12)
    );

    const doorCenterWorld = match.seg.start + placedOffset * match.segLen;
    for (const rIdx of match.seg.roomIndices) {
      const r = rects[rIdx];
      if (!r) continue;
      const sideForRoom: AiWallSide =
        match.seg.axis === 'h'
          ? Math.abs(match.seg.coord - r.y0) < 1
            ? 'north'
            : 'south'
          : Math.abs(match.seg.coord - r.x0) < 1
          ? 'west'
          : 'east';
      recordDoorSpan(rIdx, sideForRoom, doorCenterWorld - width / 2 - 12, doorCenterWorld + width / 2 + 12);
    }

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
      height,
      swing: doorNum % 2 === 0 ? 'right-in' : 'left-in',
      kind,
      panelStyle: kind === 'garage' ? 'sectional' : undefined,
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
    let width = clamp(Math.round(w.widthIn || 48), 24, Math.min(84, match.segLen - 14));
    if (width < 24) continue;
    const height = clamp(Math.round(w.heightIn || 48), 24, 66);
    let placedOffset = canPlaceOnWall(match.wall.id, match.segLen, match.wallOffset, width);
    if (placedOffset === null && width > 30) {
      // If a slightly narrower standard window fits in the remaining free span, auto-fit rather than dropping
      for (const fallbackW of [width - 6, width - 12, 36, 30]) {
        if (fallbackW < 28 || fallbackW >= width) continue;
        const attempt = canPlaceOnWall(match.wall.id, match.segLen, match.wallOffset, fallbackW);
        if (attempt !== null) {
          width = fallbackW;
          placedOffset = attempt;
          break;
        }
      }
    }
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
    foundation: false,
  };

  const roofEdgeSlopes = defaultEdgeSlopes(footprintPoly, roofStyle);
  const roof: RoofEntity = {
    id: roofId,
    type: 'roof',
    layer: 'A-ROOF',
    levelId,
    polygon: footprintPoly,
    roofStyle,
    slope: roofSlope,
    edgeSlopes: roofEdgeSlopes,
    thickness: 8,
    overhang: roofStyle === 'flat' ? 6 : 18,
    roofVersion: 2,
    baseOffset: wallHeightIn,
    fasciaDepth: 8,
    gutter: roofStyle !== 'flat',
    material: roofMaterial,
  };

  // 6. Furniture / fixtures / wall-aligned storage cabinets mapped to component library blocks
  const blocks = currentModel.blocks ?? [];
  const furnitureEntities: BlockInstanceEntity[] = [];
  const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number; roomIdx: number }> = [];
  let furnNum = 1;
  let storageUnits = 0;

  const wallClearance = Math.max(extAsm.thickness / 2, intAsm.thickness / 2) + 2;

  for (const f of (spec.furniture || []).slice(0, 48)) {
    const rect = rects[f.roomIndex];
    if (!rect) continue;
    const def = findBlockForKind(blocks, f.kind);
    if (!def) continue;

    let fx: number;
    let fy: number;
    let rotation = ((Math.round((f.rotationDeg || 0) / 90) * 90) % 360 + 360) % 360;
    const wallSide = f.wallSide && f.wallSide !== 'none' ? f.wallSide : undefined;

    if (wallSide) {
      // Snap flush along interior face of the specified wall, facing into the room
      const isHorizWall = wallSide === 'north' || wallSide === 'south';
      const alongHalf = def.width / 2 + wallClearance + 2;
      const perpOffset = def.depth / 2 + wallClearance;
      if (wallSide === 'north') {
        rotation = 0; // local +Y front faces South (+Y) into room
        fx = clamp(rect.x0 + clamp(f.relX, 0.08, 0.92) * rect.w, rect.x0 + alongHalf, rect.x1 - alongHalf);
        fy = rect.y0 + perpOffset;
      } else if (wallSide === 'south') {
        rotation = 180; // local +Y front faces North (-Y) into room
        fx = clamp(rect.x0 + clamp(f.relX, 0.08, 0.92) * rect.w, rect.x0 + alongHalf, rect.x1 - alongHalf);
        fy = rect.y1 - perpOffset;
      } else if (wallSide === 'east') {
        rotation = 90; // local +Y front rotated 90° CW faces West (-X) into room
        fx = rect.x1 - perpOffset;
        fy = clamp(rect.y0 + clamp(f.relY, 0.08, 0.92) * rect.d, rect.y0 + alongHalf, rect.y1 - alongHalf);
      } else {
        rotation = 270; // local +Y front rotated 270° CW faces East (+X) into room
        fx = rect.x0 + perpOffset;
        fy = clamp(rect.y0 + clamp(f.relY, 0.08, 0.92) * rect.d, rect.y0 + alongHalf, rect.y1 - alongHalf);
      }

      // Skip if this wall-mounted unit would block a door opening along the same wall
      const doorSpans = doorSpansByRoomSide.get(`${f.roomIndex}:${wallSide}`) ?? [];
      const alongCenter = isHorizWall ? fx : fy;
      const unitLo = alongCenter - def.width / 2;
      const unitHi = alongCenter + def.width / 2;
      if (doorSpans.some(([dLo, dHi]) => unitLo < dHi && unitHi > dLo)) {
        continue;
      }
    } else {
      const marginX = Math.min(rect.w * 0.25, def.width / 2 + wallClearance);
      const marginY = Math.min(rect.d * 0.25, def.depth / 2 + wallClearance);
      fx = clamp(
        rect.x0 + clamp(f.relX, 0.12, 0.88) * rect.w,
        rect.x0 + marginX,
        rect.x1 - marginX
      );
      fy = clamp(
        rect.y0 + clamp(f.relY, 0.12, 0.88) * rect.d,
        rect.y0 + marginY,
        rect.y1 - marginY
      );
    }

    const rotated = rotation === 90 || rotation === 270;
    const halfBoxW = (rotated ? def.depth : def.width) / 2 - 2;
    const halfBoxH = (rotated ? def.width : def.depth) / 2 - 2;
    const box = {
      x0: fx - halfBoxW,
      y0: fy - halfBoxH,
      x1: fx + halfBoxW,
      y1: fy + halfBoxH,
      roomIdx: f.roomIndex,
    };

    // Prevent severe overlaps among wall cabinets / equipment in the same room
    if (
      wallSide &&
      placedBoxes.some(
        (b) => b.roomIdx === box.roomIdx && box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0
      )
    ) {
      continue;
    }
    placedBoxes.push(box);

    if (STORAGE_KINDS.has(f.kind)) storageUnits++;

    furnitureEntities.push({
      id: `${uid}-blk-${furnNum++}`,
      type: 'block',
      layer: 'A-FURN',
      levelId,
      blockId: def.id,
      name: def.name,
      position: { x: Math.round(fx), y: Math.round(fy) },
      rotation,
      scale: 1,
      width: def.width,
      depth: def.depth,
      height: def.height,
      color: def.color,
    });
  }

  // 7. Optional Parking Lot & Connected Asphalt Apron outside the lot-facing side
  const siteEntities: BlockInstanceEntity[] = [];
  const lotSide = spec.lotSide && spec.lotSide !== 'none' ? spec.lotSide : undefined;
  if (spec.includeParkingLot && lotSide) {
    const parkRowDef =
      blocks.find((b) => b.libKind === 'parking-row-4') ||
      blocks.find((b) => b.libKind === 'asphalt-drive');
    const driveDef = blocks.find((b) => b.libKind === 'asphalt-drive');
    if (parkRowDef) {
      const centerX = Math.round((minX + maxX) / 2);
      const centerY = Math.round((minY + maxY) / 2);
      const bldgW = maxX - minX;
      const bldgD = maxY - minY;
      const setback = 168; // 14' paved vehicle approach apron between building wall & stalls
      let px = centerX;
      let py = centerY;
      let pRot = 0;
      let apronX = centerX;
      let apronY = centerY;
      let apronW = Math.max(parkRowDef.width, bldgW);
      let apronD = setback + 12;

      if (lotSide === 'south') {
        py = Math.round(maxY + setback + parkRowDef.depth / 2);
        pRot = 0;
        apronY = Math.round(maxY + setback / 2);
      } else if (lotSide === 'north') {
        py = Math.round(minY - setback - parkRowDef.depth / 2);
        pRot = 180;
        apronY = Math.round(minY - setback / 2);
      } else if (lotSide === 'east') {
        px = Math.round(maxX + setback + parkRowDef.depth / 2);
        pRot = 90;
        apronX = Math.round(maxX + setback / 2);
        apronW = Math.max(parkRowDef.width, bldgD);
      } else {
        px = Math.round(minX - setback - parkRowDef.depth / 2);
        pRot = 270;
        apronX = Math.round(minX - setback / 2);
        apronW = Math.max(parkRowDef.width, bldgD);
      }

      if (driveDef) {
        siteEntities.push({
          id: `${uid}-site-apron`,
          type: 'block',
          layer: 'L-SITE-PARK',
          levelId,
          blockId: driveDef.id,
          name: 'Asphalt Driveway Apron',
          position: { x: apronX, y: apronY },
          rotation: pRot,
          scale: 1,
          width: Math.round(apronW),
          depth: Math.round(apronD),
          height: driveDef.height,
          color: driveDef.color,
        });
      }

      siteEntities.push({
        id: `${uid}-site-park`,
        type: 'block',
        layer: 'L-SITE-PARK',
        levelId,
        blockId: parkRowDef.id,
        name: parkRowDef.name,
        position: { x: px, y: py },
        rotation: pRot,
        scale: 1,
        width: parkRowDef.width,
        depth: parkRowDef.depth,
        height: parkRowDef.height,
        color: parkRowDef.color,
      });
    }
  }

  const generatedEntities: ArchEntity[] = [
    floorSlab,
    ...walls,
    ...doors,
    ...windows,
    ...rooms,
    roof,
    ...furnitureEntities,
    ...siteEntities,
  ];

  let preservedEntities: ArchEntity[];
  if (options.mode === 'replace') {
    const removedIds = new Set<string>();
    const kept = currentModel.entities.filter((e) => {
      const entLevel = e.levelId || 'level-1';
      if (entLevel === levelId || e.type === 'camera') {
        removedIds.add(e.id);
        return false;
      }
      return true;
    });

    const FRAMING_ONLY_TYPES = new Set([
      'beam',
      'beamsystem',
      'rebar',
      'areareinf',
      'connection',
      'sjoint',
      'load',
      'truss',
    ]);
    const levelsWithArch = new Set<string>();
    for (const e of kept) {
      if (!FRAMING_ONLY_TYPES.has(e.type)) {
        levelsWithArch.add(e.levelId || 'level-1');
      }
    }
    const lowestLevelId =
      currentModel.levels && currentModel.levels.length > 0
        ? [...currentModel.levels].sort((a, b) => a.elevation - b.elevation)[0].id
        : 'level-1';
    const replacingGround = levelId === lowestLevelId || levelId === 'level-1';

    let remaining = kept;
    let changed = true;
    while (changed) {
      changed = false;
      remaining = remaining.filter((e) => {
        const entLevel = e.levelId || 'level-1';
        if (replacingGround && FRAMING_ONLY_TYPES.has(e.type) && !levelsWithArch.has(entLevel)) {
          removedIds.add(e.id);
          changed = true;
          return false;
        }
        const ref = e as unknown as {
          wallId?: string;
          roofId?: string;
          hostId?: string;
          columnId?: string;
          topBeamId?: string;
          memberIds?: string[];
        };
        const referencesDeleted =
          (ref.wallId && removedIds.has(ref.wallId)) ||
          (ref.roofId && removedIds.has(ref.roofId)) ||
          (ref.hostId && removedIds.has(ref.hostId)) ||
          (ref.columnId && removedIds.has(ref.columnId)) ||
          (ref.topBeamId && removedIds.has(ref.topBeamId)) ||
          (Array.isArray(ref.memberIds) && ref.memberIds.some((id) => removedIds.has(id)));
        if (referencesDeleted) {
          removedIds.add(e.id);
          changed = true;
          return false;
        }
        return true;
      });
    }
    preservedEntities = remaining;
  } else {
    preservedEntities = currentModel.entities;
  }

  // Merge any custom AI-synthesized WallTypes without mutating starter wall catalog
  const existingWallTypes = currentModel.wallTypes ?? [];
  const nextWallTypes = [...existingWallTypes];
  for (const wt of [extAsm.customWallType, intAsm.customWallType]) {
    if (!wt) continue;
    const idx = nextWallTypes.findIndex((existing) => existing.id === wt.id);
    if (idx >= 0) nextWallTypes[idx] = wt;
    else nextWallTypes.push(wt);
  }

  const totalSqFt = Math.round(
    rects.reduce((sum, r) => sum + (r.w * r.d) / 144, 0)
  );
  const garageDoors = doors.filter((d) => d.kind === 'garage').length;

  const nextModel: ArchModel = {
    ...currentModel,
    projectName:
      options.mode === 'replace' && spec.projectName?.trim()
        ? spec.projectName.trim()
        : currentModel.projectName,
    wallTypes: nextWallTypes,
    entities: [...preservedEntities, ...generatedEntities],
  };

  return {
    nextModel,
    stats: {
      rooms: rooms.length,
      walls: walls.length,
      doors: doors.length,
      garageDoors,
      windows: windows.length,
      furniture: furnitureEntities.length,
      storageUnits,
      totalSqFt,
      footprintWidthFt: roundTenth((maxX - minX) / 12),
      footprintDepthFt: roundTenth((maxY - minY) / 12),
      wallHeightFt: roundTenth(wallHeightIn / 12),
      exteriorWallLabel: extAsm.label,
      interiorWallLabel: intAsm.label,
      roofMaterialLabel: roofMaterialDef(roofMaterial).label,
      hasParkingLot: siteEntities.length > 0,
    },
  };
}
