import {
  ArchEntity,
  ArchModel,
  BlockDefinition,
  BlockInstanceEntity,
  Point,
  ToolId,
  WallEntity,
} from '../types/model';

export const SITE_PARKING_TOOLS: ToolId[] = ['parkinglot', 'landscape'];

export function isSiteParkingTool(tool: ToolId): tool is 'parkinglot' | 'landscape' {
  return tool === 'parkinglot' || tool === 'landscape';
}

export function siteLayerForTool(tool: ToolId): string {
  if (tool === 'parkinglot') return 'L-SITE-PARK';
  return 'L-PLNT';
}

const PARKING_LIB_KINDS = new Set([
  'parking-stall-9x18',
  'parking-ada-12x18',
  'parking-row-4',
  'parking-double-8',
  'asphalt-drive',
  'parking-island',
  'parking-ev-station',
  'site-light-pole',
  'car-sedan',
]);

const LANDSCAPE_LIB_KINDS = new Set([
  'tree-oak',
  'tree-maple',
  'tree-pine',
  'tree-birch',
  'tree-cedar',
  'shrub-boxwood',
  'flower-bed',
  'pathway-pavers',
  'lawn-turf',
  'site-bench',
  'pergola',
  'pavilion',
  'firepit',
  'boulder',
]);

export function siteBlocksForTool(
  blocks: BlockDefinition[],
  tool: 'parkinglot' | 'landscape'
): BlockDefinition[] {
  if (tool === 'parkinglot') {
    return blocks.filter(
      (b) =>
        (b.libKind && PARKING_LIB_KINDS.has(b.libKind)) ||
        (b.category === 'Parking & Landscaping' &&
          (b.tags || []).includes('parking'))
    );
  }
  return blocks.filter(
    (b) =>
      (b.libKind && LANDSCAPE_LIB_KINDS.has(b.libKind)) ||
      b.kind === 'tree' ||
      (b.category === 'Parking & Landscaping' &&
        !(b.tags || []).includes('parking'))
  );
}

export interface ParkingLotGeneratorOpts {
  stallsPerRow: number;
  doubleLoaded: boolean;
  includeAda: boolean;
  includeEvAndLights: boolean;
  includeCars: boolean;
  origin?: Point;
}

export const DEFAULT_PARKING_GENERATOR: ParkingLotGeneratorOpts = {
  stallsPerRow: 4,
  doubleLoaded: true,
  includeAda: true,
  includeEvAndLights: true,
  includeCars: true,
};

function computeBuildingBounds(entities: ArchEntity[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const walls = entities.filter((e): e is WallEntity => e.type === 'wall');
  if (walls.length === 0) {
    return { minX: 0, minY: 0, maxX: 480, maxY: 360 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of walls) {
    minX = Math.min(minX, w.start.x, w.end.x);
    minY = Math.min(minY, w.start.y, w.end.y);
    maxX = Math.max(maxX, w.start.x, w.end.x);
    maxY = Math.max(maxY, w.start.y, w.end.y);
  }
  return { minX, minY, maxX, maxY };
}

function makeBlockInst(
  block: BlockDefinition,
  position: Point,
  rotation: number,
  layer: string,
  levelId: string,
  suffix: string
): BlockInstanceEntity {
  return {
    id: `site-${block.libKind || block.id}-${Date.now()}-${suffix}`,
    type: 'block',
    layer,
    levelId,
    blockId: block.id,
    name: block.name,
    position,
    rotation,
    scale: 1,
    width: block.width,
    depth: block.depth,
    height: block.height,
    color: block.color,
  };
}

/**
 * Generates a complete, code-dimensioned parking lot with striped stalls,
 * optional ADA accessible space, curbed landscape islands, drive aisle pads,
 * EV dual charging stations, LED light poles, and parked vehicles.
 */
export function generateParkingLotEntities(
  model: ArchModel,
  opts: ParkingLotGeneratorOpts = DEFAULT_PARKING_GENERATOR
): BlockInstanceEntity[] {
  const blocks = model.blocks ?? [];
  const byKind = new Map<string, BlockDefinition>();
  for (const b of blocks) {
    if (b.libKind) byKind.set(b.libKind, b);
  }

  const stallBlk = byKind.get('parking-stall-9x18');
  const adaBlk = byKind.get('parking-ada-12x18');
  const islandBlk = byKind.get('parking-island');
  const driveBlk = byKind.get('asphalt-drive');
  const evBlk = byKind.get('parking-ev-station');
  const lightBlk = byKind.get('site-light-pole');
  const carBlk = byKind.get('car-sedan');

  if (!stallBlk) return [];

  const levelId = 'level-1';
  const count = Math.max(2, Math.min(10, Math.round(opts.stallsPerRow)));
  const bounds = computeBuildingBounds(model.entities);

  // Place parking lot to the East (+X) of the building footprint (or at custom origin)
  const baseX = opts.origin ? opts.origin.x : bounds.maxX + 240;
  const baseY = opts.origin ? opts.origin.y : (bounds.minY + bounds.maxY) / 2;

  const created: BlockInstanceEntity[] = [];
  let idx = 0;

  // Build Row 1 (North row facing South into drive aisle)
  let curX = baseX;
  const northRowY = baseY - (opts.doubleLoaded ? 228 : 0);

  if (islandBlk) {
    created.push(
      makeBlockInst(
        islandBlk,
        { x: curX - 54, y: northRowY },
        0,
        'L-PLNT',
        levelId,
        `isl-w-${idx++}`
      )
    );
  }

  for (let i = 0; i < count; i++) {
    const useAda = opts.includeAda && i === 0 && adaBlk;
    const blk = useAda ? adaBlk! : stallBlk;
    const cx = curX + blk.width / 2;
    created.push(
      makeBlockInst(
        blk,
        { x: cx, y: northRowY },
        0,
        'L-SITE-PARK',
        levelId,
        `r1-${idx++}`
      )
    );

    if (opts.includeEvAndLights && i === 1 && evBlk) {
      created.push(
        makeBlockInst(
          evBlk,
          { x: cx, y: northRowY - 128 },
          0,
          'L-SITE-PARK',
          levelId,
          `ev-${idx++}`
        )
      );
    }

    if (opts.includeCars && carBlk && (i === 1 || i === count - 1)) {
      created.push(
        makeBlockInst(
          carBlk,
          { x: useAda ? curX + 54 : cx, y: northRowY + 6 },
          0,
          'L-SITE-PARK',
          levelId,
          `car1-${idx++}`
        )
      );
    }

    curX += blk.width;
  }

  if (islandBlk) {
    created.push(
      makeBlockInst(
        islandBlk,
        { x: curX + 54, y: northRowY },
        0,
        'L-PLNT',
        levelId,
        `isl-e-${idx++}`
      )
    );
  }

  const totalSpanWidth = curX - baseX;
  const centerX = baseX + totalSpanWidth / 2;

  // Drive aisle pads along the row
  if (driveBlk) {
    const aisleY = opts.doubleLoaded ? baseY : northRowY + 228;
    const padCount = Math.max(1, Math.ceil((totalSpanWidth + 216) / driveBlk.width));
    const startPadX = centerX - ((padCount - 1) * driveBlk.width) / 2;
    for (let p = 0; p < padCount; p++) {
      created.push(
        makeBlockInst(
          driveBlk,
          { x: startPadX + p * driveBlk.width, y: aisleY },
          0,
          'L-SITE-PARK',
          levelId,
          `aisle-${idx++}`
        )
      );
    }
  }

  // Optional South row facing North into the drive aisle
  if (opts.doubleLoaded) {
    let southX = baseX;
    const southRowY = baseY + 228;
    if (islandBlk) {
      created.push(
        makeBlockInst(
          islandBlk,
          { x: southX - 54, y: southRowY },
          180,
          'L-PLNT',
          levelId,
          `isl-sw-${idx++}`
        )
      );
    }
    for (let i = 0; i < count; i++) {
      const useAda = opts.includeAda && i === 0 && adaBlk;
      const sw = useAda ? adaBlk!.width : stallBlk.width;
      const cx = southX + sw / 2;
      created.push(
        makeBlockInst(
          stallBlk,
          { x: cx, y: southRowY },
          180,
          'L-SITE-PARK',
          levelId,
          `r2-${idx++}`
        )
      );
      if (opts.includeCars && carBlk && i === Math.floor(count / 2)) {
        created.push(
          makeBlockInst(
            carBlk,
            { x: cx, y: southRowY - 6 },
            180,
            'L-SITE-PARK',
            levelId,
            `car2-${idx++}`
          )
        );
      }
      southX += sw;
    }
    if (islandBlk) {
      created.push(
        makeBlockInst(
          islandBlk,
          { x: southX + 54, y: southRowY },
          180,
          'L-PLNT',
          levelId,
          `isl-se-${idx++}`
        )
      );
    }
  }

  // LED Parking Lot Light Poles at island ends
  if (opts.includeEvAndLights && lightBlk) {
    created.push(
      makeBlockInst(
        lightBlk,
        { x: baseX - 54, y: northRowY - 130 },
        0,
        'L-SITE-PARK',
        levelId,
        `lt-w-${idx++}`
      ),
      makeBlockInst(
        lightBlk,
        { x: curX + 54, y: northRowY - 130 },
        0,
        'L-SITE-PARK',
        levelId,
        `lt-e-${idx++}`
      )
    );
  }

  return created;
}

/**
 * Generates a curated perimeter landscape plan around the building footprint
 * with shade trees, ornamental maples, boxwood hedges, flower beds, paver walkway,
 * lawn turf, and an outdoor park bench.
 */
export function generatePerimeterLandscapeEntities(
  model: ArchModel
): BlockInstanceEntity[] {
  const blocks = model.blocks ?? [];
  const byKind = new Map<string, BlockDefinition>();
  for (const b of blocks) {
    if (b.libKind) byKind.set(b.libKind, b);
  }

  const oak = byKind.get('tree-oak');
  const maple = byKind.get('tree-maple');
  const pine = byKind.get('tree-pine');
  const hedge = byKind.get('shrub-boxwood');
  const flower = byKind.get('flower-bed');
  const pavers = byKind.get('pathway-pavers');
  const lawn = byKind.get('lawn-turf');
  const bench = byKind.get('site-bench');

  const bounds = computeBuildingBounds(model.entities);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const levelId = 'level-1';
  const out: BlockInstanceEntity[] = [];
  let idx = 0;

  if (pavers) {
    out.push(
      makeBlockInst(
        pavers,
        { x: cx, y: bounds.maxY + 96 },
        90,
        'L-PLNT',
        levelId,
        `walk-${idx++}`
      )
    );
  }
  if (lawn) {
    out.push(
      makeBlockInst(
        lawn,
        { x: bounds.minX - 180, y: cy },
        0,
        'L-PLNT',
        levelId,
        `lawn-${idx++}`
      )
    );
  }
  if (flower) {
    out.push(
      makeBlockInst(
        flower,
        { x: cx - 120, y: bounds.maxY + 42 },
        0,
        'L-PLNT',
        levelId,
        `flw-l-${idx++}`
      ),
      makeBlockInst(
        flower,
        { x: cx + 120, y: bounds.maxY + 42 },
        0,
        'L-PLNT',
        levelId,
        `flw-r-${idx++}`
      )
    );
  }
  if (hedge) {
    out.push(
      makeBlockInst(
        hedge,
        { x: cx - 96, y: bounds.minY - 36 },
        0,
        'L-PLNT',
        levelId,
        `hdg-1-${idx++}`
      ),
      makeBlockInst(
        hedge,
        { x: cx + 96, y: bounds.minY - 36 },
        0,
        'L-PLNT',
        levelId,
        `hdg-2-${idx++}`
      )
    );
  }
  if (oak) {
    out.push(
      makeBlockInst(
        oak,
        { x: bounds.minX - 150, y: bounds.maxY + 110 },
        0,
        'L-PLNT',
        levelId,
        `oak-${idx++}`
      )
    );
  }
  if (maple) {
    out.push(
      makeBlockInst(
        maple,
        { x: bounds.maxX + 130, y: bounds.maxY + 100 },
        0,
        'L-PLNT',
        levelId,
        `maple-${idx++}`
      )
    );
  }
  if (pine) {
    out.push(
      makeBlockInst(
        pine,
        { x: bounds.minX - 140, y: bounds.minY - 120 },
        0,
        'L-PLNT',
        levelId,
        `pine-${idx++}`
      )
    );
  }
  if (bench) {
    out.push(
      makeBlockInst(
        bench,
        { x: cx + 72, y: bounds.maxY + 110 },
        0,
        'L-PLNT',
        levelId,
        `bench-${idx++}`
      )
    );
  }

  return out;
}
