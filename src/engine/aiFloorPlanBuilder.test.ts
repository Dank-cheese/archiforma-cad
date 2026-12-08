import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from './geometry';
import { buildModelFromAiFloorPlan, type AiFloorPlanSpec } from './aiFloorPlanBuilder';

const SAMPLE_SPEC: AiFloorPlanSpec = {
  projectName: 'Modern Courtyard Studio',
  summary: 'Compact 2-room studio with living/kitchen zone and private bedroom suite.',
  roofStyle: 'gable',
  roofSlope: 22,
  exteriorFinish: 'lap-siding',
  rooms: [
    {
      name: 'Living Room',
      xFt: 0,
      yFt: 0,
      widthFt: 16,
      depthFt: 14,
      floorMaterial: 'wood',
      kind: 'living',
    },
    {
      name: 'Primary Bedroom',
      xFt: 16,
      yFt: 0,
      widthFt: 14,
      depthFt: 14,
      floorMaterial: 'wood',
      kind: 'bedroom',
    },
    {
      name: 'Bathroom',
      xFt: 16,
      yFt: 14,
      widthFt: 8,
      depthFt: 8,
      floorMaterial: 'tile',
      kind: 'bathroom',
    },
  ],
  doors: [
    { roomIndex: 0, side: 'south', offsetRatio: 0.5, widthIn: 36, kind: 'single' },
    { roomIndex: 0, side: 'east', offsetRatio: 0.5, widthIn: 32, kind: 'single' },
    { roomIndex: 2, side: 'north', offsetRatio: 0.5, widthIn: 30, kind: 'single' },
  ],
  windows: [
    { roomIndex: 0, side: 'west', offsetRatio: 0.5, widthIn: 60, heightIn: 48 },
    { roomIndex: 1, side: 'north', offsetRatio: 0.5, widthIn: 48, heightIn: 48 },
    // Intentionally place a window on an interior shared wall — should be skipped safely
    { roomIndex: 0, side: 'east', offsetRatio: 0.3, widthIn: 36, heightIn: 36 },
  ],
  furniture: [
    { roomIndex: 0, kind: 'sofa', relX: 0.5, relY: 0.5, rotationDeg: 0 },
    { roomIndex: 1, kind: 'bed', relX: 0.5, relY: 0.5, rotationDeg: 90 },
    { roomIndex: 2, kind: 'toilet', relX: 0.3, relY: 0.3, rotationDeg: 0 },
  ],
};

test('buildModelFromAiFloorPlan deduplicates shared walls, hosts openings, and creates slab/roof/furniture', () => {
  const base = createSampleProject();
  const { nextModel, stats } = buildModelFromAiFloorPlan(base, SAMPLE_SPEC, {
    mode: 'replace',
    levelId: 'level-1',
  });

  assert.equal(nextModel.projectName, 'Modern Courtyard Studio');
  assert.equal(stats.rooms, 3);
  assert.ok(stats.walls >= 7 && stats.walls <= 12, `expected clean deduplicated walls, got ${stats.walls}`);
  assert.equal(stats.doors, 3, 'all 3 doors should be hosted on matching walls');
  assert.equal(stats.windows, 2, 'only the 2 exterior windows should be hosted (interior shared wall window skipped)');
  assert.equal(stats.furniture, 3, 'all 3 furniture fixtures should be placed');
  assert.equal(stats.totalSqFt, 16 * 14 + 14 * 14 + 8 * 8);

  const walls = nextModel.entities.filter((e) => e.type === 'wall');
  const wallIds = new Set(walls.map((w) => w.id));
  const doors = nextModel.entities.filter((e) => e.type === 'door');
  const windows = nextModel.entities.filter((e) => e.type === 'window');
  const slabs = nextModel.entities.filter((e) => e.type === 'floor');
  const roofs = nextModel.entities.filter((e) => e.type === 'roof');

  assert.ok(slabs.length >= 1, 'should include a floor slab');
  assert.ok(roofs.length >= 1, 'should include a roof entity');
  for (const d of doors) {
    if (d.type === 'door') {
      assert.ok(wallIds.has(d.wallId), 'every door must reference an existing wall');
    }
  }
  for (const w of windows) {
    if (w.type === 'window') {
      assert.ok(wallIds.has(w.wallId), 'every window must reference an existing wall');
    }
  }
});

test('buildModelFromAiFloorPlan append mode preserves existing entities and offsets new structure cleanly', () => {
  const base = createSampleProject();
  const initialCount = base.entities.length;
  const { nextModel } = buildModelFromAiFloorPlan(base, SAMPLE_SPEC, {
    mode: 'append',
    levelId: 'level-1',
  });

  assert.ok(nextModel.entities.length > initialCount, 'append mode should keep existing entities and add new ones');
  assert.equal(nextModel.projectName, base.projectName, 'append mode should preserve existing project name');
});

test('buildModelFromAiFloorPlan builds detailed Workshop + Office with CMU brick/metal studs, 6" partition, corrugated metal roof, 16ft garage door, cabinets, and parking lot', () => {
  const base = createSampleProject();
  const workshopSpec: AiFloorPlanSpec = {
    projectName: 'CMU Workshop & Office',
    summary: '30x24 workshop bay with 16ft overhead door and abundant wall cabinets separated from a lot-facing office by a 6" partition.',
    roofStyle: 'gable',
    roofSlope: 14,
    roofMaterial: 'corrugated-metal',
    wallHeightIn: 144,
    exteriorFinish: 'brick',
    exteriorWallAssembly: {
      name: 'CMU Brick w/ Metal Studs',
      preset: 'cmu-brick-metal-stud',
      thicknessIn: 16.5,
      structuralMaterial: 'cmu',
    },
    interiorWallAssembly: {
      name: 'Generic 6" Partition Wall',
      thicknessIn: 6,
      framing: 'metal-stud',
    },
    lotSide: 'south',
    includeParkingLot: true,
    rooms: [
      { name: 'Workshop', xFt: 0, yFt: 0, widthFt: 30, depthFt: 24, floorMaterial: 'concrete', kind: 'workshop' },
      { name: 'Office', xFt: 30, yFt: 0, widthFt: 14, depthFt: 24, floorMaterial: 'wood', kind: 'office' },
    ],
    doors: [
      { roomIndex: 0, side: 'south', offsetRatio: 0.5, widthIn: 192, heightIn: 96, kind: 'garage' },
      { roomIndex: 1, side: 'south', offsetRatio: 0.25, widthIn: 36, kind: 'single' },
      { roomIndex: 0, side: 'east', offsetRatio: 0.5, widthIn: 36, kind: 'single' },
    ],
    windows: [
      { roomIndex: 1, side: 'south', offsetRatio: 0.55, widthIn: 48, heightIn: 48 },
      { roomIndex: 1, side: 'south', offsetRatio: 0.82, widthIn: 48, heightIn: 48 },
    ],
    furniture: [
      { roomIndex: 0, kind: 'storage-cabinet', relX: 0.2, relY: 0.1, rotationDeg: 0, wallSide: 'north' },
      { roomIndex: 0, kind: 'storage-cabinet', relX: 0.45, relY: 0.1, rotationDeg: 0, wallSide: 'north' },
      { roomIndex: 0, kind: 'workbench', relX: 0.75, relY: 0.1, rotationDeg: 0, wallSide: 'north' },
      { roomIndex: 0, kind: 'storage-cabinet', relX: 0.1, relY: 0.35, rotationDeg: 270, wallSide: 'west' },
      { roomIndex: 0, kind: 'shelving-rack', relX: 0.1, relY: 0.7, rotationDeg: 270, wallSide: 'west' },
      { roomIndex: 1, kind: 'office-desk', relX: 0.55, relY: 0.5, rotationDeg: 180 },
      { roomIndex: 1, kind: 'storage-cabinet', relX: 0.5, relY: 0.1, rotationDeg: 0, wallSide: 'north' },
    ],
  };

  const { nextModel, stats } = buildModelFromAiFloorPlan(base, workshopSpec, {
    mode: 'replace',
    levelId: 'level-1',
  });

  assert.equal(stats.rooms, 2);
  assert.equal(stats.garageDoors, 1);
  assert.equal(stats.windows, 2);
  assert.equal(stats.roofMaterialLabel, 'Corrugated Metal Sheets');
  assert.equal(stats.hasParkingLot, true);
  assert.ok(stats.storageUnits >= 5, `expected >= 5 storage units, got ${stats.storageUnits}`);

  const walls = nextModel.entities.filter((e) => e.type === 'wall');
  const extWalls = walls.filter((w) => w.type === 'wall' && w.wallTypeId === 'wt-ai-cmu-brick-mstud');
  const intWalls = walls.filter((w) => w.type === 'wall' && w.wallTypeId === 'wt-ai-int-60-metal-stud');
  assert.ok(extWalls.length >= 6, 'exterior perimeter walls should use CMU brick + metal stud assembly');
  assert.equal(intWalls.length, 1, 'separating wall between workshop and office should use 6" partition');
  if (intWalls[0]?.type === 'wall') {
    assert.equal(intWalls[0].thickness, 6);
    assert.equal(intWalls[0].height, 144);
  }

  const cmuType = nextModel.wallTypes?.find((wt) => wt.id === 'wt-ai-cmu-brick-mstud');
  assert.ok(cmuType, 'custom CMU brick + metal stud WallType should be registered on model');
  assert.ok(cmuType!.layers.some((l) => /CMU/i.test(l.name)), 'CMU layer present');
  assert.ok(cmuType!.layers.some((l) => /Metal Stud/i.test(l.name)), 'Metal Stud layer present');

  const garageDoor = nextModel.entities.find((e) => e.type === 'door' && e.kind === 'garage');
  assert.ok(garageDoor && garageDoor.type === 'door');
  assert.equal(garageDoor.width, 192);
  assert.equal(garageDoor.doorTypeId, 'dt-garage-16x7');

  const roof = nextModel.entities.find((e) => e.type === 'roof');
  assert.ok(roof && roof.type === 'roof');
  assert.equal(roof.material, 'corrugated-metal');
  assert.equal(roof.baseOffset, 144);
});

test('buildModelFromAiFloorPlan hosts two separate 9ft (108") garage doors cleanly on one workshop wall', () => {
  const base = createSampleProject();
  const dualDoorSpec: AiFloorPlanSpec = {
    projectName: 'Dual-Bay Workshop & Office',
    summary: 'Workshop with two 9ft overhead doors and adjacent office.',
    roofStyle: 'shed',
    roofSlope: 10,
    roofMaterial: 'corrugated-metal',
    wallHeightIn: 144,
    exteriorFinish: 'brick',
    rooms: [
      { name: 'Workshop', xFt: 0, yFt: 0, widthFt: 28, depthFt: 24, floorMaterial: 'concrete', kind: 'workshop' },
      { name: 'Office', xFt: 28, yFt: 0, widthFt: 12, depthFt: 24, floorMaterial: 'wood', kind: 'office' },
    ],
    doors: [
      { roomIndex: 0, side: 'south', offsetRatio: 0.28, widthIn: 108, heightIn: 96, kind: 'garage' },
      { roomIndex: 0, side: 'south', offsetRatio: 0.72, widthIn: 108, heightIn: 96, kind: 'garage' },
      { roomIndex: 1, side: 'south', offsetRatio: 0.3, widthIn: 36, kind: 'single' },
    ],
    windows: [{ roomIndex: 1, side: 'south', offsetRatio: 0.75, widthIn: 48, heightIn: 48 }],
    furniture: [],
  };

  const { nextModel, stats } = buildModelFromAiFloorPlan(base, dualDoorSpec, {
    mode: 'replace',
    levelId: 'level-1',
  });

  assert.equal(stats.garageDoors, 2, 'both 9ft garage doors should be placed without colliding');
  const gDoors = nextModel.entities.filter((e) => e.type === 'door' && e.kind === 'garage');
  assert.equal(gDoors.length, 2);
  for (const d of gDoors) {
    if (d.type === 'door') {
      assert.equal(d.width, 108);
      assert.equal(d.doorTypeId, 'dt-rollup-9x7');
    }
  }
});

test('replace mode removes orphaned sample framing on level-2 while attaching sloped-roof walls cleanly', () => {
  const base = createSampleProject();
  const spec: AiFloorPlanSpec = {
    projectName: 'Clean Replaced Workshop',
    summary: 'Replaces Level 1 and clears orphaned Level 2 framing.',
    roofStyle: 'shed',
    roofSlope: 14,
    roofMaterial: 'corrugated-metal',
    wallHeightIn: 132,
    exteriorFinish: 'brick',
    includeParkingLot: true,
    lotSide: 'south',
    rooms: [
      { name: 'Workshop', xFt: 0, yFt: 0, widthFt: 30, depthFt: 24, floorMaterial: 'concrete', kind: 'workshop' },
      { name: 'Office', xFt: 30, yFt: 0, widthFt: 14, depthFt: 24, floorMaterial: 'wood', kind: 'office' },
    ],
    doors: [{ roomIndex: 0, side: 'south', offsetRatio: 0.5, widthIn: 192, heightIn: 96, kind: 'garage' }],
    windows: [{ roomIndex: 1, side: 'south', offsetRatio: 0.5, widthIn: 48, heightIn: 48 }],
    furniture: [],
  };

  const { nextModel } = buildModelFromAiFloorPlan(base, spec, {
    mode: 'replace',
    levelId: 'level-1',
  });

  // Zero leftover sample entities (including level-2 sample beams/rebar/connections)
  const leftover = nextModel.entities.filter((e) => !e.id.startsWith('ai-'));
  assert.equal(leftover.length, 0, `expected 0 leftover sample entities, got ${leftover.map((e) => e.id).join(', ')}`);

  const roof = nextModel.entities.find((e) => e.type === 'roof');
  assert.ok(roof && roof.type === 'roof');
  assert.ok(Array.isArray(roof.edgeSlopes) && roof.edgeSlopes.length === 4);

  const walls = nextModel.entities.filter((e) => e.type === 'wall');
  assert.ok(walls.length >= 6);
  for (const w of walls) {
    if (w.type === 'wall') {
      assert.equal(w.attachedRoofId, roof.id, 'sloped roof walls must attach to roof underside');
      if (w.exteriorFinish) {
        assert.ok(w.exteriorSide === 'left' || w.exteriorSide === 'right', 'exterior walls have explicit outward side');
      }
    }
  }

  // Floor slab is on-grade (foundation: false) so 3D site & contact shadows remain active
  const slab = nextModel.entities.find((e) => e.type === 'floor');
  assert.ok(slab && slab.type === 'floor');
  assert.equal(slab.foundation, false);

  // Parking lot includes a connected driveway apron
  const apron = nextModel.entities.find((e) => e.id.endsWith('-site-apron'));
  assert.ok(apron, 'parking lot should include a connecting asphalt driveway apron');
});


