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
