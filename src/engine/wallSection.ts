/**
 * DETAILED WALL SECTION & MULTI-LEVEL WALL/PARAPET ENGINE
 *
 * Provides:
 *  1. Multi-level Floor 1 wall access on 2nd Floor (`level-2`) and Roof (`level-roof`) plans.
 *  2. Automatic upper floor slab generation from accessible Floor 1 walls (`addFloorSlabFromAccessibleWalls`).
 *  3. Connecting Floor 1 walls and roofs to the top of a parapet (`connectRoofToTopOfParapet`).
 *  4. High-detail architectural & structural Wall Section generator (`computeDetailedWallSection`)
 *     cutting through Foundation/Footing -> 1st Floor Slab -> Compound Wall Assembly Layers ->
 *     Window Sill/Header -> 2nd Floor Slab & Rim Joist -> Roof Eave OR Parapet & Metal Coping Cap.
 */
import type {
  ArchEntity,
  ArchModel,
  DoorEntity,
  FloorEntity,
  Point,
  RoofEntity,
  RoofStyle,
  WallAssemblyLayer,
  WallEntity,
  WallType,
  WindowEntity,
} from '../types/model';
import { computeOuterFootprintFromWalls, dist, formatLength } from './geometry';
import {
  connectWallsToLevelAndRoof,
  finishDef,
  wallSpansLevel,
  wallTopElevation,
} from './facade';
import type { PlanPrim } from './planPrimitives';
import { connectedWallChain, defaultEdgeSlopes, footprintFromWalls, normalizeFootprint } from './roof';

const INK = '#1c1917';
const INK_SOFT = '#44403c';
const INK_MUTED = '#78716c';
const BLUE_DATUM = '#1e3a8a';

const levelElev = (model: Pick<ArchModel, 'levels'>, levelId?: string): number =>
  (model.levels || []).find((l) => l.id === (levelId || 'level-1'))?.elevation ?? 0;

/**
 * Returns true when a wall is accessible on `levelId`.
 * By default (`includeFloor1OnUpperPlans = true`), walls originating on Floor 1 (`level-1`)
 * are also accessible on the Second Floor (`level-2`), Roof (`level-roof`), or any upper floor plan
 * so users can select them, snap to them, add additional floor slabs, or connect roofs to the top of parapet.
 */
export function isWallAccessibleOnLevel(
  model: Pick<ArchModel, 'levels'>,
  wall: WallEntity,
  levelId: string,
  includeFloor1OnUpperPlans = true
): boolean {
  if (wallSpansLevel(model, wall, levelId)) return true;
  if (includeFloor1OnUpperPlans) {
    const baseLevelId = wall.levelId || 'level-1';
    if (baseLevelId === 'level-1' && levelId !== 'level-1') {
      return true;
    }
  }
  return false;
}

/**
 * Returns all walls accessible on `levelId` (including Floor 1 walls when on 2nd Floor or Roof Plan).
 */
export function getAccessibleWallsForLevel(
  model: Pick<ArchModel, 'entities' | 'levels'>,
  levelId: string
): WallEntity[] {
  return model.entities.filter(
    (e): e is WallEntity => e.type === 'wall' && isWallAccessibleOnLevel(model, e, levelId, true)
  );
}

/**
 * Adds a Floor Slab on `targetLevelId` (e.g. 'level-2' or 'level-roof') using the footprint of
 * walls accessible on that level (including Floor 1 walls) and ensures supporting Floor 1 walls
 * connect up to at least `targetLevelId`.
 */
export function addFloorSlabFromAccessibleWalls(
  model: ArchModel,
  targetLevelId: string,
  options?: {
    wallIds?: string[];
    thickness?: number;
  }
): {
  entities: ArchEntity[];
  slab: FloorEntity | null;
  connectedWallsCount: number;
} {
  const accessible = getAccessibleWallsForLevel(model, targetLevelId);
  const pickedWalls =
    options?.wallIds && options.wallIds.length > 0
      ? accessible.filter((w) => options.wallIds!.includes(w.id))
      : accessible;
  const sourceWalls = pickedWalls.length >= 3 ? pickedWalls : accessible;

  if (sourceWalls.length === 0) {
    return { entities: model.entities, slab: null, connectedWallsCount: 0 };
  }

  let footprint: Point[] = [];
  if (sourceWalls.length >= 3) {
    const longest = sourceWalls
      .slice()
      .sort((a, b) => dist(b.start, b.end) - dist(a.start, a.end))[0];
    const chain = connectedWallChain(sourceWalls, longest.id);
    footprint = footprintFromWalls(chain);
  }
  if (footprint.length < 3) {
    footprint = computeOuterFootprintFromWalls(sourceWalls, 0) || [];
  }
  if (footprint.length < 3) {
    return { entities: model.entities, slab: null, connectedWallsCount: 0 };
  }

  const targetLevel = (model.levels || []).find((l) => l.id === targetLevelId);
  const targetElev = targetLevel?.elevation ?? 108;

  // Connect Floor 1 walls up to at least targetLevelId so the new floor slab sits on them
  let connectedWallsCount = 0;
  const updatedEntities = model.entities.map((ent) => {
    if (ent.type !== 'wall') return ent;
    const isSource = sourceWalls.some((w) => w.id === ent.id);
    if (!isSource) return ent;
    const curTop = wallTopElevation(model, ent);
    if (curTop < targetElev) {
      connectedWallsCount++;
      const baseZ = levelElev(model, ent.levelId) + (ent.baseOffset || 0);
      return {
        ...ent,
        topLevelId: targetLevelId,
        topOffset: 0,
        height: Math.max(12, targetElev - baseZ),
      };
    }
    return ent;
  });

  const ft = (model.floorTypes || [])[0];
  const newSlab: FloorEntity = {
    id: `floor-${targetLevelId}-${Date.now()}`,
    type: 'floor',
    layer: 'A-FLOR',
    levelId: targetLevelId,
    polygon: normalizeFootprint(footprint).polygon,
    thickness: options?.thickness ?? ft?.thickness ?? 6,
    floorTypeId: ft?.id ?? 'ft-wood-oak',
    material: ft?.material ?? 'Oak Hardwood',
    structural: true,
  };

  return {
    entities: [...updatedEntities, newSlab],
    slab: newSlab,
    connectedWallsCount,
  };
}

/**
 * Connects Floor 1 (or selected) walls up to the Roof level with a parapet extension and connects
 * the roof to the top of parapet (creating a roof from the Floor 1 walls if none exists yet).
 */
export function connectRoofToTopOfParapet(
  model: ArchModel,
  options?: {
    parapetHeight?: number;
    wallIds?: string[];
    roofStyle?: RoofStyle;
  }
): {
  entities: ArchEntity[];
  updatedWallCount: number;
  roofId: string;
  parapetHeight: number;
  topOfParapetElevation: number;
} {
  const parapetHeight = Math.max(12, options?.parapetHeight ?? 36);
  const levels = model.levels || [];
  const roofLevel =
    levels.find((l) => l.id === 'level-roof') ||
    levels.slice().sort((a, b) => b.elevation - a.elevation)[0] || {
      id: 'level-roof',
      name: 'Roof',
      elevation: 216,
    };

  // First connect Floor 1 (or selected) walls up to the roof level
  const connected = connectWallsToLevelAndRoof(model, roofLevel.id, {
    sourceLevelId: 'level-1',
    wallIds: options?.wallIds,
    attachToRoof: true,
  });

  const idSet =
    options?.wallIds && options.wallIds.length > 0 ? new Set(options.wallIds) : null;

  let existingRoofs = connected.entities.filter((e): e is RoofEntity => e.type === 'roof');
  let targetRoof: RoofEntity | undefined = existingRoofs[0];
  let entities = [...connected.entities];

  const targetWalls = entities.filter(
    (e): e is WallEntity =>
      e.type === 'wall' && (idSet ? idSet.has(e.id) : (e.levelId || 'level-1') === 'level-1')
  );

  if (!targetRoof) {
    // Generate a roof from the Floor 1 walls so the roof connects to the top of parapet immediately
    const sourceWalls =
      targetWalls.length >= 3
        ? targetWalls
        : entities.filter((e): e is WallEntity => e.type === 'wall');
    let fp: Point[] = [];
    if (sourceWalls.length >= 3) {
      const longest = sourceWalls
        .slice()
        .sort((a, b) => dist(b.start, b.end) - dist(a.start, a.end))[0];
      fp = footprintFromWalls(connectedWallChain(sourceWalls, longest.id));
    }
    if (fp.length < 3) {
      fp = computeOuterFootprintFromWalls(sourceWalls, 0) || [
        { x: 0, y: 0 },
        { x: 336, y: 0 },
        { x: 336, y: 216 },
        { x: 0, y: 216 },
      ];
    }
    const norm = normalizeFootprint(fp);
    const style: RoofStyle = options?.roofStyle ?? 'flat';
    targetRoof = {
      id: `roof-parapet-${Date.now()}`,
      type: 'roof',
      layer: 'A-ROOF',
      levelId: roofLevel.id,
      roofVersion: 2,
      polygon: norm.polygon,
      edgeSlopes: defaultEdgeSlopes(norm.polygon, style),
      roofStyle: style,
      slope: style === 'flat' ? 0 : 18.43,
      thickness: 8,
      overhang: style === 'flat' ? 0 : 12,
      baseOffset: 0,
      fasciaDepth: 8,
      gutter: style !== 'flat',
      material: style === 'flat' ? 'membrane' : 'asphalt-shingle',
      parapetHeight,
      wallIds: sourceWalls.map((w) => w.id),
    };
    entities.push(targetRoof);
  } else {
    const roofIdToUpdate = targetRoof.id;
    entities = entities.map((ent) => {
      if (ent.type === 'roof' && ent.id === roofIdToUpdate) {
        const updatedRoof: RoofEntity = {
          ...ent,
          levelId: roofLevel.id,
          baseOffset: 0,
          parapetHeight,
        };
        targetRoof = updatedRoof;
        return updatedRoof;
      }
      return ent;
    });
  }

  const finalRoofId = targetRoof.id;
  let updatedWallCount = 0;

  entities = entities.map((ent) => {
    if (ent.type !== 'wall') return ent;
    const shouldUpdate = idSet
      ? idSet.has(ent.id)
      : (ent.levelId || 'level-1') === 'level-1' || ent.topLevelId === roofLevel.id;
    if (!shouldUpdate) return ent;

    const baseZ = levelElev(model, ent.levelId) + (ent.baseOffset || 0);
    const heightToRoof = Math.max(12, roofLevel.elevation - baseZ);
    updatedWallCount++;
    return {
      ...ent,
      topLevelId: roofLevel.id,
      topOffset: 0,
      height: heightToRoof,
      parapetHeight,
      attachedRoofId: finalRoofId,
    };
  });

  return {
    entities,
    updatedWallCount,
    roofId: finalRoofId,
    parapetHeight,
    topOfParapetElevation: roofLevel.elevation + parapetHeight,
  };
}

// ============================================================================================
// DETAILED WALL SECTION GENERATOR
// ============================================================================================

export interface WallSectionCallout {
  id: string;
  title: string;
  subtitle: string;
  z: number;
  targetX: number;
  side: 'left' | 'right';
}

export interface WallSectionDatumLevel {
  id: string;
  name: string;
  z: number;
  elevationText: string;
  datumLeftX: number;
  datumRightX: number;
}

export interface WallSectionDimensionSpan {
  id: string;
  z0: number;
  z1: number;
  label: string;
  dimX: number;
}

export interface DetailedWallSectionResult {
  prims: PlanPrim[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  geometryBounds: { minX: number; minY: number; maxX: number; maxY: number };
  wall: WallEntity;
  wallType: WallType;
  layers: WallAssemblyLayer[];
  baseElevation: number;
  secondFloorElevation: number | null;
  roofElevation: number;
  parapetHeight: number;
  topOfParapetElevation: number;
  hasSecondFloorSlab: boolean;
  hasParapet: boolean;
  callouts: WallSectionCallout[];
  datumLevels: WallSectionDatumLevel[];
  dimensionSpans: WallSectionDimensionSpan[];
  titleText: string;
}

export interface DetailedWallSectionOptions {
  wallId?: string;
  mmPerIn?: number;
  showCallouts?: boolean;
  showDimensions?: boolean;
  showInsulation?: boolean;
  showOpeningCut?: boolean;
  topCondition?: 'auto' | 'parapet' | 'eave';
  /** When false, omits world-space text/leaders so the view can render stationary screen-space text. Default true. */
  includeWorldText?: boolean;
}

const DEFAULT_ASSEMBLY_LAYERS: WallAssemblyLayer[] = [
  { id: 'lyr-ext', name: 'Exterior Cladding 7/8"', function: 'finish1', thickness: 0.875, color: '#b5654d' },
  { id: 'lyr-sh', name: 'Plywood Sheathing 1/2"', function: 'substrate', thickness: 0.5, color: '#d6b48c' },
  { id: 'lyr-core', name: '2x6 Wood Stud + R-21 Batt (5-1/2")', function: 'structure', thickness: 5.5, color: '#fde68a' },
  { id: 'lyr-int', name: 'Gypsum Wallboard 5/8"', function: 'finish2', thickness: 0.625, color: '#f5f5f4' },
];

/**
 * Generates a rich, architectural & structural Detailed Wall Section (1" = 1'-0" / 3/4" = 1'-0" style)
 * showing every compound wall layer, foundation footing & rebar, ground slab, window header & sill,
 * 2nd floor slab & rim joist connection, and roof eave or parapet with metal coping cap.
 */
export function computeDetailedWallSection(
  model: ArchModel,
  opts: DetailedWallSectionOptions = {}
): DetailedWallSectionResult {
  const showCallouts = opts.showCallouts !== false;
  const showDimensions = opts.showDimensions !== false;
  const showInsulation = opts.showInsulation !== false;
  const showOpeningCut = opts.showOpeningCut !== false;
  const includeWorldText = opts.includeWorldText !== false;
  const units = model.settings?.units ?? 'imperial';

  const allWalls = model.entities.filter((e): e is WallEntity => e.type === 'wall');
  const fallbackWall: WallEntity = {
    id: 'wall-sample',
    type: 'wall',
    layer: 'A-WALL',
    levelId: 'level-1',
    topLevelId: 'level-roof',
    wallTypeId: 'wt-ext-2x6',
    start: { x: 0, y: 0 },
    end: { x: 240, y: 0 },
    thickness: 7.5,
    height: 216,
    baseOffset: 0,
    parapetHeight: 30,
    justification: 'center',
  };
  const wall =
    (opts.wallId ? allWalls.find((w) => w.id === opts.wallId) : undefined) ||
    allWalls.find((w) => w.topLevelId === 'level-roof' || (w.parapetHeight ?? 0) > 0) ||
    allWalls[0] ||
    fallbackWall;

  const wallTypes = model.wallTypes || [];
  const wallType: WallType =
    wallTypes.find((wt) => wt.id === wall.wallTypeId) ||
    wallTypes[0] || {
      id: 'wt-ext-2x6',
      name: 'Exterior 2x6 Compound Assembly',
      layers: DEFAULT_ASSEMBLY_LAYERS,
      defaultHeight: 108,
    };

  const layers =
    wallType.layers && wallType.layers.length > 0 ? wallType.layers : DEFAULT_ASSEMBLY_LAYERS;
  const totalT = Math.max(
    4,
    layers.reduce((sum, l) => sum + l.thickness, 0) || wall.thickness || 7.5
  );

  // Levels & Heights
  const sortedLevels = [...(model.levels || [])].sort((a, b) => a.elevation - b.elevation);
  const l1 = sortedLevels.find((l) => l.id === 'level-1') || sortedLevels[0] || {
    id: 'level-1',
    name: 'Level 1',
    elevation: 0,
  };
  const l2 = sortedLevels.find((l) => l.id === 'level-2') || sortedLevels[1] || {
    id: 'level-2',
    name: 'Level 2',
    elevation: 108,
  };
  const lRoof =
    sortedLevels.find((l) => l.id === 'level-roof') ||
    sortedLevels[sortedLevels.length - 1] || {
      id: 'level-roof',
      name: 'Roof',
      elevation: 216,
    };

  const baseZ = levelElev(model, wall.levelId) + (wall.baseOffset || 0);
  const rawTopZ = wallTopElevation(model, wall);
  const roofOnModel = model.entities.find((e): e is RoofEntity => e.type === 'roof');

  const modelHasParapet =
    (wall.parapetHeight ?? 0) > 0 ||
    (roofOnModel?.parapetHeight ?? 0) > 0 ||
    roofOnModel?.roofStyle === 'flat';
  const hasParapet =
    opts.topCondition === 'parapet'
      ? true
      : opts.topCondition === 'eave'
      ? false
      : modelHasParapet;

  const parapetHeight = hasParapet
    ? Math.max(24, wall.parapetHeight || roofOnModel?.parapetHeight || 36)
    : 0;
  const roofElevation = Math.max(baseZ + 108, rawTopZ, lRoof.elevation);
  const secondFloorElevation =
    l2 && l2.elevation > baseZ + 24 && l2.elevation < roofElevation - 24 ? l2.elevation : 108;
  const topOfParapetElevation = roofElevation + parapetHeight;

  const hasSecondFloorSlab = model.entities.some(
    (e) => e.type === 'floor' && e.levelId === 'level-2'
  );

  // Hosted window or door on this wall
  const hostedWindow = model.entities.find(
    (e): e is WindowEntity => e.type === 'window' && e.wallId === wall.id
  );
  const hostedDoor = model.entities.find(
    (e): e is DoorEntity => e.type === 'door' && e.wallId === wall.id
  );

  // Coordinate mapping:
  // x = horizontal section coordinate in inches.
  // Exterior face of wall is at x = 0; interior face of wall is at x = +totalT.
  // Exterior is to the LEFT (-x), Building Interior is to the RIGHT (+x).
  // y = -z (SVG convention: +z is UP, so y = -z).
  const pt = (x: number, z: number): Point => ({ x, y: -z });
  const rect = (x0: number, x1: number, z0: number, z1: number): Point[] => [
    pt(x0, z0),
    pt(x1, z0),
    pt(x1, z1),
    pt(x0, z1),
  ];

  const prims: PlanPrim[] = [];
  const callouts: WallSectionCallout[] = [];

  // -------------------------------------------------------------------------
  // 1. FOUNDATION, FOOTING & SLAB ON GRADE (z = -36" to z = 0")
  // -------------------------------------------------------------------------
  const stemWallT = Math.max(8, totalT + 1);
  const stemX0 = -0.5;
  const stemX1 = stemX0 + stemWallT;
  const footingW = Math.max(20, stemWallT + 12);
  const footingH = 12;
  const footingTopZ = baseZ - 24;
  const footingBotZ = footingTopZ - footingH;
  const footingX0 = (stemX0 + stemX1) / 2 - footingW / 2;
  const footingX1 = footingX0 + footingW;

  // Grade line on exterior (left of wall)
  const gradeZ = baseZ - 6;
  prims.push({
    k: 'poly',
    pts: [pt(-48, gradeZ), pt(stemX0, gradeZ)],
    closed: false,
    stroke: '#57534e',
    w: 0.4,
  });
  for (let gx = -46; gx <= stemX0 - 2; gx += 4) {
    prims.push({
      k: 'poly',
      pts: [pt(gx, gradeZ), pt(gx - 2.5, gradeZ - 3.5)],
      closed: false,
      stroke: '#78716c',
      w: 0.14,
    });
  }

  // Spread Footing
  prims.push({
    k: 'poly',
    pts: rect(footingX0, footingX1, footingBotZ, footingTopZ),
    closed: true,
    fill: '#d6d3d1',
    stroke: INK,
    w: 0.4,
    id: wall.id,
  });
  // Footing rebar dots (#5 longitudinal bars + transverse tie)
  const rebarZ = footingBotZ + 3.5;
  for (const rx of [footingX0 + 3.5, (footingX0 + footingX1) / 2, footingX1 - 3.5]) {
    prims.push({
      k: 'circle',
      c: pt(rx, rebarZ),
      r: 0.85,
      fill: '#dc2626',
      stroke: INK,
      w: 0.12,
    });
  }
  prims.push({
    k: 'poly',
    pts: [pt(footingX0 + 2.5, rebarZ - 1), pt(footingX1 - 2.5, rebarZ - 1)],
    closed: false,
    stroke: '#dc2626',
    w: 0.22,
  });

  // Foundation Stem Wall (from footingTopZ up to baseZ)
  prims.push({
    k: 'poly',
    pts: rect(stemX0, stemX1, footingTopZ, baseZ),
    closed: true,
    fill: '#e7e5e4',
    stroke: INK,
    w: 0.35,
  });
  // Vertical stem wall dowel into footing
  prims.push({
    k: 'poly',
    pts: [
      pt((stemX0 + stemX1) / 2, footingBotZ + 4),
      pt((stemX0 + stemX1) / 2, baseZ - 2),
    ],
    closed: false,
    stroke: '#dc2626',
    w: 0.25,
    dash: [2, 1],
  });

  // Interior First Floor Slab on Grade (x from stemX1 to +54", z from baseZ - 6" to baseZ)
  const slabT = 6;
  const slabX1 = 56;
  // Gravel sub-base under slab
  prims.push({
    k: 'poly',
    pts: rect(stemX1, slabX1, baseZ - slabT - 4, baseZ - slabT),
    closed: true,
    fill: '#f5f5f4',
    stroke: INK_MUTED,
    w: 0.15,
  });
  // Vapor barrier dashed line
  prims.push({
    k: 'poly',
    pts: [pt(stemX1, baseZ - slabT - 0.3), pt(slabX1, baseZ - slabT - 0.3)],
    closed: false,
    stroke: '#0284c7',
    w: 0.28,
    dash: [2.5, 1.2],
  });
  // 6" Concrete Slab on Grade
  prims.push({
    k: 'poly',
    pts: rect(stemX1, slabX1, baseZ - slabT, baseZ),
    closed: true,
    fill: '#d6d3d1',
    stroke: INK,
    w: 0.35,
  });

  // Treated Sill Plate & Anchor Bolt at z = baseZ
  const sillH = 1.5;
  prims.push({
    k: 'poly',
    pts: rect(0, totalT, baseZ, baseZ + sillH),
    closed: true,
    fill: '#d9770633',
    stroke: INK,
    w: 0.25,
  });
  prims.push({
    k: 'poly',
    pts: [pt(0, baseZ), pt(totalT, baseZ + sillH), pt(0, baseZ + sillH), pt(totalT, baseZ)],
    closed: false,
    stroke: INK_SOFT,
    w: 0.12,
  });

  callouts.push({
    id: 'co-footing',
    title: 'CONCRETE SPREAD FOOTING & STEM WALL',
    subtitle: `${formatLength(footingW, units)} × ${formatLength(footingH, units)} FTG W/ (3) #5 CONT. REBAR`,
    z: (footingBotZ + footingTopZ) / 2,
    targetX: footingX0,
    side: 'left',
  });
  callouts.push({
    id: 'co-slab1',
    title: '1ST FLOOR SLAB ON GRADE',
    subtitle: '6" REINFORCED CONC. SLAB OVER 10-MIL VAPOR BARRIER & 4" GRAVEL',
    z: baseZ - 3,
    targetX: totalT + 14,
    side: 'right',
  });

  // -------------------------------------------------------------------------
  // 2. COMPOUND WALL ASSEMBLY LAYERS (Base to Roof / Top of Parapet)
  // -------------------------------------------------------------------------
  const wallTopZ = topOfParapetElevation;

  // Determine window cut interval if enabled
  const winSillZ = showOpeningCut
    ? baseZ + (hostedWindow ? hostedWindow.sillHeight : hostedDoor ? 0 : 36)
    : -1;
  const winHeadZ = showOpeningCut
    ? winSillZ + (hostedWindow ? hostedWindow.height : hostedDoor ? hostedDoor.height : 48)
    : -1;
  const hasOpeningSeg = showOpeningCut && winHeadZ > winSillZ && winHeadZ < secondFloorElevation - 8;

  const verticalSegments: Array<[number, number]> = hasOpeningSeg
    ? [
        [baseZ + sillH, winSillZ],
        [winHeadZ, wallTopZ],
      ]
    : [[baseZ + sillH, wallTopZ]];

  let curX = 0;
  const extFinish = finishDef(wall.exteriorFinish);

  for (const lyr of layers) {
    const x0 = curX;
    const x1 = curX + Math.max(0.35, lyr.thickness);
    const fillCol =
      lyr.function === 'finish1' ? `${extFinish.color}cc` : lyr.color || '#e7e5e4';

    for (const [z0, z1] of verticalSegments) {
      if (z1 <= z0) continue;
      prims.push({
        k: 'poly',
        pts: rect(x0, x1, z0, z1),
        closed: true,
        fill: fillCol,
        stroke: INK,
        w: lyr.function === 'structure' ? 0.3 : 0.2,
        id: wall.id,
      });

      // Exterior finish course ticks (brick / lap siding / stone courses)
      if (lyr.function === 'finish1') {
        for (let cz = z0 + 6; cz < z1; cz += 6) {
          prims.push({
            k: 'poly',
            pts: [pt(x0, cz), pt(x1, cz)],
            closed: false,
            stroke: extFinish.joint,
            w: 0.12,
          });
        }
      }

      // Structural stud core: draw batt insulation sinuous wave + intermediate blocking
      if (lyr.function === 'structure' && showInsulation && x1 - x0 >= 2) {
        const stepZ = 4.5;
        const insPts: Point[] = [];
        let toggle = false;
        for (let iz = z0 + 2; iz < z1 - 2; iz += stepZ) {
          insPts.push(pt(toggle ? x0 + 0.45 : x1 - 0.45, iz));
          toggle = !toggle;
        }
        if (insPts.length >= 2) {
          prims.push({
            k: 'poly',
            pts: insPts,
            closed: false,
            stroke: '#d97706',
            w: 0.16,
          });
        }
      }
    }
    curX = x1;
  }

  const layerSummaryText = layers
    .map((l) => `${l.name} (${formatLength(l.thickness, units)})`)
    .join(' + ');
  callouts.push({
    id: 'co-assembly',
    title: `WALL ASSEMBLY: ${wallType.name.toUpperCase()}`,
    subtitle: layerSummaryText,
    z: baseZ + (secondFloorElevation - baseZ) * 0.78,
    targetX: 0,
    side: 'left',
  });

  // -------------------------------------------------------------------------
  // 3. WINDOW / OPENING SILL & HEADER DETAIL (if enabled)
  // -------------------------------------------------------------------------
  if (hasOpeningSeg) {
    const coreX0 = layers[0]?.thickness ?? 1;
    const coreX1 = Math.max(coreX0 + 2, totalT - (layers[layers.length - 1]?.thickness ?? 0.625));
    // Double Rough Sill (2x6)
    prims.push({
      k: 'poly',
      pts: rect(coreX0, coreX1, winSillZ - 3, winSillZ),
      closed: true,
      fill: '#fde68a',
      stroke: INK,
      w: 0.25,
    });
    // Sloped Exterior Sill Flashing
    prims.push({
      k: 'poly',
      pts: [pt(coreX0, winSillZ + 0.5), pt(-1.8, winSillZ - 1.2), pt(-1.8, winSillZ - 2.0)],
      closed: false,
      stroke: INK,
      w: 0.25,
    });
    // Double Header above window
    const headerH = 7.25;
    prims.push({
      k: 'poly',
      pts: rect(coreX0, coreX1, winHeadZ, winHeadZ + headerH),
      closed: true,
      fill: '#fcd34d',
      stroke: INK,
      w: 0.28,
    });
    prims.push({
      k: 'poly',
      pts: [
        pt(coreX0, winHeadZ),
        pt(coreX1, winHeadZ + headerH),
        pt(coreX0, winHeadZ + headerH),
        pt(coreX1, winHeadZ),
      ],
      closed: false,
      stroke: INK_SOFT,
      w: 0.14,
    });
    // Double-pane Insulated Glazing
    const glassX = (coreX0 + coreX1) / 2;
    prims.push({
      k: 'poly',
      pts: rect(glassX - 0.6, glassX + 0.6, winSillZ, winHeadZ),
      closed: true,
      fill: '#38bdf844',
      stroke: '#0284c7',
      w: 0.28,
    });

    callouts.push({
      id: 'co-window',
      title: 'OPENING HEADER & GLAZING DETAIL',
      subtitle: '(2) 2×8 INSULATED HEADER, DOUBLE-PANE LOW-E GLASS & SILL FLASHING',
      z: (winSillZ + winHeadZ) / 2,
      targetX: 0,
      side: 'left',
    });
  }

  // -------------------------------------------------------------------------
  // 4. SECOND FLOOR SLAB & RIM JOIST CONNECTION (at secondFloorElevation)
  // -------------------------------------------------------------------------
  if (secondFloorElevation > baseZ + 24 && secondFloorElevation < roofElevation - 12) {
    const fl2SlabT = 10;
    const zFl2Top = secondFloorElevation;
    const zFl2Bot = zFl2Top - fl2SlabT;
    const rimX0 = layers[0]?.thickness ?? 1.25;

    // Rim Joist & Bearing Plate inside the wall core
    prims.push({
      k: 'poly',
      pts: rect(rimX0, totalT, zFl2Bot, zFl2Top),
      closed: true,
      fill: '#fcd34d',
      stroke: INK,
      w: 0.32,
    });
    prims.push({
      k: 'poly',
      pts: [pt(rimX0, zFl2Bot), pt(totalT, zFl2Top), pt(rimX0, zFl2Top), pt(totalT, zFl2Bot)],
      closed: false,
      stroke: INK_SOFT,
      w: 0.14,
    });

    // 2nd Floor Slab / Joist Assembly extending into the building (+x)
    prims.push({
      k: 'poly',
      pts: rect(totalT, slabX1, zFl2Bot, zFl2Top),
      closed: true,
      fill: hasSecondFloorSlab ? '#fbbf2444' : '#e7e5e4',
      stroke: INK,
      w: 0.35,
    });
    // Subfloor sheathing + finish floor layer at top of 2nd floor slab
    prims.push({
      k: 'poly',
      pts: rect(totalT, slabX1, zFl2Top, zFl2Top + 1.25),
      closed: true,
      fill: '#b4530944',
      stroke: INK,
      w: 0.22,
    });

    callouts.push({
      id: 'co-floor2',
      title: hasSecondFloorSlab
        ? '2ND FLOOR SLAB CONNECTED TO FLOOR 1 WALL'
        : '2ND FLOOR FRAMING & RIM JOIST BEARING',
      subtitle: `EL. ${formatLength(secondFloorElevation, units)} — 3/4" SUBFLOOR + 10" STRUCTURAL SLAB / JOIST`,
      z: secondFloorElevation - 4,
      targetX: totalT + 14,
      side: 'right',
    });
  }

  // -------------------------------------------------------------------------
  // 5. TOP OF WALL: PARAPET + METAL COPING CAP OR SLOPED ROOF EAVE
  // -------------------------------------------------------------------------
  const roofSlabT = roofOnModel?.thickness ?? 8;
  const zRoofTop = roofElevation;
  const zRoofBot = zRoofTop - roofSlabT;

  if (hasParapet) {
    // Structural Roof Deck Slab bearing on the wall at roofElevation
    prims.push({
      k: 'poly',
      pts: rect(totalT, slabX1, zRoofBot, zRoofTop),
      closed: true,
      fill: '#d6d3d1',
      stroke: INK,
      w: 0.35,
    });
    // Tapered Rigid Roof Insulation above roof deck
    const insH = 4;
    prims.push({
      k: 'poly',
      pts: [
        pt(totalT, zRoofTop),
        pt(slabX1, zRoofTop),
        pt(slabX1, zRoofTop + insH + 1.5),
        pt(totalT, zRoofTop + insH),
      ],
      closed: true,
      fill: '#fef08a',
      stroke: INK,
      w: 0.22,
    });
    // 45-degree Cant Strip at interior parapet corner
    const cantZ = zRoofTop + insH;
    prims.push({
      k: 'poly',
      pts: [pt(totalT, cantZ), pt(totalT + 4, cantZ), pt(totalT, cantZ + 4)],
      closed: true,
      fill: '#a8a29e',
      stroke: INK,
      w: 0.2,
    });
    // Waterproof Roof Membrane turned up the parapet wall under the coping
    prims.push({
      k: 'poly',
      pts: [
        pt(slabX1, cantZ + 1.8),
        pt(totalT + 4, cantZ + 0.3),
        pt(totalT + 0.4, cantZ + 4.3),
        pt(totalT + 0.4, topOfParapetElevation - 2),
      ],
      closed: false,
      stroke: '#0284c7',
      w: 0.38,
    });

    // Metal Coping Cap at Top of Parapet (with sloped top & exterior/interior drip legs)
    const capTopZ = topOfParapetElevation + 2.2;
    const capBotZ = topOfParapetElevation - 3.0;
    prims.push({
      k: 'poly',
      pts: [
        pt(-1.8, capBotZ),
        pt(-1.8, topOfParapetElevation + 1.4),
        pt(totalT + 1.8, capTopZ),
        pt(totalT + 1.8, capBotZ),
        pt(totalT + 0.8, capBotZ),
        pt(totalT + 0.8, topOfParapetElevation),
        pt(-0.8, topOfParapetElevation),
        pt(-0.8, capBotZ),
      ],
      closed: true,
      fill: '#94a3b8',
      stroke: INK,
      w: 0.35,
    });

    callouts.push({
      id: 'co-parapet-top',
      title: 'TOP OF PARAPET & METAL COPING CAP',
      subtitle: `EL. ${formatLength(topOfParapetElevation, units)} (${formatLength(parapetHeight, units)} PARAPET ABOVE ROOF)`,
      z: topOfParapetElevation + 1,
      targetX: -1.8,
      side: 'left',
    });
    callouts.push({
      id: 'co-roof-parapet',
      title: 'ROOF CONNECTED TO PARAPET WALL',
      subtitle: 'MEMBRANE FLASHING TURNED UP PARAPET W/ CANT STRIP & TAPERED INSULATION',
      z: zRoofTop + 3,
      targetX: totalT + 14,
      side: 'right',
    });
  } else {
    // Sloped Roof Rafter, Eave Overhang, Soffit, Fascia & Gutter
    const slopeDeg = roofOnModel?.slope && roofOnModel.slope > 2 ? roofOnModel.slope : 22.5;
    const tanA = Math.tan((slopeDeg * Math.PI) / 180);
    const overhang = Math.min(24, Math.max(12, roofOnModel?.overhang ?? 18));
    const rafterD = 8;

    // Double Top Plate at roofElevation
    prims.push({
      k: 'poly',
      pts: rect(0, totalT, roofElevation - 3, roofElevation),
      closed: true,
      fill: '#fcd34d',
      stroke: INK,
      w: 0.28,
    });

    // Sloped Rafter running from eave (-overhang) up into building (+48")
    const xEave = -overhang;
    const xIn = 48;
    const zAt = (x: number) => roofElevation + x * tanA;
    prims.push({
      k: 'poly',
      pts: [
        pt(xEave, zAt(xEave)),
        pt(xIn, zAt(xIn)),
        pt(xIn, zAt(xIn) + rafterD),
        pt(xEave, zAt(xEave) + rafterD),
      ],
      closed: true,
      fill: '#fde68a',
      stroke: INK,
      w: 0.35,
    });
    // Roof Sheathing + Shingles on top of rafter
    prims.push({
      k: 'poly',
      pts: [
        pt(xEave - 1, zAt(xEave) + rafterD),
        pt(xIn, zAt(xIn) + rafterD),
        pt(xIn, zAt(xIn) + rafterD + 1.5),
        pt(xEave - 1, zAt(xEave) + rafterD + 1.5),
      ],
      closed: true,
      fill: '#475569',
      stroke: INK,
      w: 0.3,
    });
    // Horizontal Vented Soffit from xEave to 0
    const soffitZ = zAt(xEave);
    prims.push({
      k: 'poly',
      pts: rect(xEave, 0, soffitZ - 1, soffitZ),
      closed: true,
      fill: '#f5f5f4',
      stroke: INK,
      w: 0.22,
    });
    // Fascia Board & Aluminum Gutter at eave
    prims.push({
      k: 'poly',
      pts: rect(xEave - 1.2, xEave, soffitZ - 1, zAt(xEave) + rafterD + 1),
      closed: true,
      fill: '#f5f5f4',
      stroke: INK,
      w: 0.25,
    });

    callouts.push({
      id: 'co-eave',
      title: 'SLOPED ROOF EAVE, RAFTER & SOFFIT DETAIL',
      subtitle: `${formatLength(overhang, units)} OVERHANG W/ DOUBLE TOP PLATE, BIRDSMOUTH CUT & FASCIA`,
      z: roofElevation + 6,
      targetX: xEave,
      side: 'left',
    });
  }

  // -------------------------------------------------------------------------
  // 6. LEVEL DATUM LINES, CALLOUT LEADERS & DIMENSION STRINGS
  // -------------------------------------------------------------------------
  const datumLeftX = -48;
  const datumRightX = 68;
  const datumLevels: WallSectionDatumLevel[] = [
    {
      id: 'datum-l1',
      name: l1.name || '1st Floor',
      z: baseZ,
      elevationText: `EL. ${baseZ >= 0 ? '+' : ''}${formatLength(baseZ, units)}`,
      datumLeftX,
      datumRightX,
    },
    ...(secondFloorElevation > baseZ + 24 && secondFloorElevation < roofElevation - 12
      ? [
          {
            id: 'datum-l2',
            name: l2.name || '2nd Floor',
            z: secondFloorElevation,
            elevationText: `EL. ${secondFloorElevation >= 0 ? '+' : ''}${formatLength(secondFloorElevation, units)}`,
            datumLeftX,
            datumRightX,
          },
        ]
      : []),
    {
      id: 'datum-roof',
      name: lRoof.name || 'Roof Level',
      z: roofElevation,
      elevationText: `EL. ${roofElevation >= 0 ? '+' : ''}${formatLength(roofElevation, units)}`,
      datumLeftX,
      datumRightX,
    },
    ...(hasParapet
      ? [
          {
            id: 'datum-parapet',
            name: 'Top of Parapet',
            z: topOfParapetElevation,
            elevationText: `EL. ${topOfParapetElevation >= 0 ? '+' : ''}${formatLength(topOfParapetElevation, units)}`,
            datumLeftX,
            datumRightX,
          },
        ]
      : []),
  ];

  for (const dl of datumLevels) {
    prims.push({
      k: 'poly',
      pts: [pt(dl.datumLeftX, dl.z), pt(dl.datumRightX, dl.z)],
      closed: false,
      stroke: BLUE_DATUM,
      w: 0.2,
      dash: [4, 2],
    });
    if (includeWorldText) {
      prims.push({
        k: 'circle',
        c: pt(dl.datumRightX + 4, dl.z),
        r: 2.8,
        stroke: BLUE_DATUM,
        fill: '#ffffff',
        w: 0.22,
      });
      prims.push({
        k: 'text',
        p: pt(dl.datumRightX + 8.5, dl.z + 1.5),
        text: dl.name.toUpperCase(),
        size: 2.5,
        align: 'left',
        rot: 0,
        color: BLUE_DATUM,
        bold: true,
      });
      prims.push({
        k: 'text',
        p: pt(dl.datumRightX + 8.5, dl.z - 2.8),
        text: dl.elevationText,
        size: 2.2,
        align: 'left',
        rot: 0,
        color: BLUE_DATUM,
      });
    }
  }

  // Vertical Dimension Chain on Left
  const dimX = -32;
  const dimensionSpans: WallSectionDimensionSpan[] = [];
  if (showDimensions) {
    for (let i = 0; i + 1 < datumLevels.length; i++) {
      const z0 = datumLevels[i].z;
      const z1 = datumLevels[i + 1].z;
      const label = formatLength(z1 - z0, units);
      dimensionSpans.push({
        id: `dim-${i}`,
        z0,
        z1,
        label,
        dimX,
      });
      prims.push({
        k: 'poly',
        pts: [pt(dimX, z0), pt(dimX, z1)],
        closed: false,
        stroke: INK_SOFT,
        w: 0.2,
      });
      // Dimension ticks
      prims.push({
        k: 'poly',
        pts: [pt(dimX - 1.5, z0 - 1.5), pt(dimX + 1.5, z0 + 1.5)],
        closed: false,
        stroke: INK,
        w: 0.25,
      });
      prims.push({
        k: 'poly',
        pts: [pt(dimX - 1.5, z1 - 1.5), pt(dimX + 1.5, z1 + 1.5)],
        closed: false,
        stroke: INK,
        w: 0.25,
      });
      if (includeWorldText) {
        prims.push({
          k: 'text',
          p: pt(dimX - 3, (z0 + z1) / 2),
          text: label,
          size: 2.3,
          align: 'right',
          rot: 0,
          color: INK,
          bold: true,
        });
      }
    }
  }

  // Architectural Callout Leaders (only in world space when includeWorldText is enabled)
  if (showCallouts && includeWorldText) {
    for (const co of callouts) {
      const targetX = co.targetX;
      const kneeX = co.side === 'left' ? -52 : 64;
      const landX = co.side === 'left' ? -58 : 70;
      prims.push({
        k: 'poly',
        pts: [pt(targetX, co.z), pt(kneeX, co.z + 3), pt(landX, co.z + 3)],
        closed: false,
        stroke: INK_SOFT,
        w: 0.18,
      });
      prims.push({
        k: 'circle',
        c: pt(targetX, co.z),
        r: 0.9,
        fill: '#d97706',
        w: 0,
      });
      prims.push({
        k: 'text',
        p: pt(co.side === 'left' ? landX - 1.5 : landX + 1.5, co.z + 4.2),
        text: co.title,
        size: 2.2,
        align: co.side === 'left' ? 'right' : 'left',
        rot: 0,
        color: INK,
        bold: true,
      });
      prims.push({
        k: 'text',
        p: pt(co.side === 'left' ? landX - 1.5 : landX + 1.5, co.z + 1.0),
        text: co.subtitle,
        size: 1.85,
        align: co.side === 'left' ? 'right' : 'left',
        rot: 0,
        color: INK_MUTED,
      });
    }
  }

  // Section Title Banner text
  const titleText = `DETAILED WALL SECTION — ${wallType.name.toUpperCase()} (${wall.id.toUpperCase()})`;
  if (includeWorldText) {
    const titleZ = footingBotZ - 16;
    prims.push({
      k: 'text',
      p: pt(totalT / 2, titleZ),
      text: titleText,
      size: 3.2,
      align: 'center',
      rot: 0,
      color: INK,
      bold: true,
    });
  }

  // Compute tight geometry bounds (wall, footing, slabs, roof, datum lines)
  const geometryBounds = {
    minX: Math.min(datumLeftX, footingX0 - 4),
    maxX: Math.max(datumRightX, slabX1 + 10),
    minY: -(topOfParapetElevation + (hasParapet ? 12 : 34)),
    maxY: -(footingBotZ - 12),
  };

  // Compute full bounding box
  let minX = includeWorldText ? -130 : geometryBounds.minX;
  let maxX = includeWorldText ? 155 : geometryBounds.maxX;
  let minY = includeWorldText ? -(topOfParapetElevation + 24) : geometryBounds.minY;
  let maxY = includeWorldText ? -(footingBotZ - 26) : geometryBounds.maxY;

  for (const p of prims) {
    const pts = p.k === 'poly' ? p.pts : p.k === 'circle' ? [p.c] : [p.p];
    for (const q of pts) {
      minX = Math.min(minX, q.x - 6);
      maxX = Math.max(maxX, q.x + 6);
      minY = Math.min(minY, q.y - 6);
      maxY = Math.max(maxY, q.y + 6);
    }
  }

  return {
    prims,
    bounds: { minX, minY, maxX, maxY },
    geometryBounds,
    wall,
    wallType,
    layers,
    baseElevation: baseZ,
    secondFloorElevation,
    roofElevation,
    parapetHeight,
    topOfParapetElevation,
    hasSecondFloorSlab,
    hasParapet,
    callouts,
    datumLevels,
    dimensionSpans,
    titleText,
  };
}
