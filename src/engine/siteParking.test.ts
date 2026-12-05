import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from './geometry';
import {
  DEFAULT_PARKING_GENERATOR,
  generateParkingLotEntities,
  generatePerimeterLandscapeEntities,
  isSiteParkingTool,
  siteBlocksForTool,
  siteLayerForTool,
} from './siteParking';

test('isSiteParkingTool and siteLayerForTool identify parking and landscape tools', () => {
  assert.equal(isSiteParkingTool('parkinglot'), true);
  assert.equal(isSiteParkingTool('landscape'), true);
  assert.equal(isSiteParkingTool('wall'), false);
  assert.equal(siteLayerForTool('parkinglot'), 'L-SITE-PARK');
  assert.equal(siteLayerForTool('landscape'), 'L-PLNT');
});

test('siteBlocksForTool returns dedicated parking and landscaping library components', () => {
  const model = createSampleProject();
  const blocks = model.blocks ?? [];
  const parkingBlocks = siteBlocksForTool(blocks, 'parkinglot');
  const landscapeBlocks = siteBlocksForTool(blocks, 'landscape');

  assert.ok(parkingBlocks.length >= 8, 'Expected at least 8 parking blocks');
  assert.ok(
    parkingBlocks.some((b) => b.libKind === 'parking-stall-9x18'),
    'Expected standard 9x18 parking stall'
  );
  assert.ok(
    parkingBlocks.some((b) => b.libKind === 'parking-ada-12x18'),
    'Expected ADA accessible parking stall'
  );
  assert.ok(
    parkingBlocks.some((b) => b.libKind === 'parking-ev-station'),
    'Expected EV charging station'
  );

  assert.ok(landscapeBlocks.length >= 10, 'Expected at least 10 landscaping blocks');
  assert.ok(
    landscapeBlocks.some((b) => b.libKind === 'tree-oak'),
    'Expected Oak Shade Tree'
  );
  assert.ok(
    landscapeBlocks.some((b) => b.libKind === 'flower-bed'),
    'Expected Curbed Garden Planter & Flower Bed'
  );
  assert.ok(
    landscapeBlocks.some((b) => b.libKind === 'pathway-pavers'),
    'Expected Flagstone / Paver Walkway'
  );
});

test('generateParkingLotEntities builds a complete multi-stall parking lot with islands, drive aisle, ADA, and lights', () => {
  const model = createSampleProject();
  const entities = generateParkingLotEntities(model, {
    ...DEFAULT_PARKING_GENERATOR,
    stallsPerRow: 4,
    doubleLoaded: true,
    includeAda: true,
    includeEvAndLights: true,
    includeCars: true,
  });

  assert.ok(entities.length >= 12, 'Expected full parking lot assembly');
  assert.ok(entities.some((e) => e.layer === 'L-SITE-PARK'));
  assert.ok(entities.some((e) => e.layer === 'L-PLNT'));
  assert.ok(entities.some((e) => e.name.includes('ADA')));
  assert.ok(entities.some((e) => e.name.includes('EV Dual Charging')));
  assert.ok(entities.some((e) => e.name.includes('Light Pole')));
});

test('generatePerimeterLandscapeEntities places trees, hedges, flower beds, walkway, lawn, and bench', () => {
  const model = createSampleProject();
  const entities = generatePerimeterLandscapeEntities(model);

  assert.ok(entities.length >= 8);
  assert.ok(entities.every((e) => e.layer === 'L-PLNT'));
  assert.ok(entities.some((e) => e.name.includes('Oak Shade Tree')));
  assert.ok(entities.some((e) => e.name.includes('Walkway')));
  assert.ok(entities.some((e) => e.name.includes('Flower Bed')));
});
