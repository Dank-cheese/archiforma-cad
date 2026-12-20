import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from './geometry';
import {
  addFloorSlabFromAccessibleWalls,
  computeDetailedWallSection,
  connectRoofToTopOfParapet,
  getAccessibleWallsForLevel,
  isWallAccessibleOnLevel,
} from './wallSection';
import type { FloorEntity, RoofEntity, WallEntity } from '../types/model';

test('Floor 1 walls are accessible on 2nd Floor (level-2) and Roof (level-roof) plans', () => {
  const model = createSampleProject();
  const f1Walls = model.entities.filter(
    (e): e is WallEntity => e.type === 'wall' && (e.levelId || 'level-1') === 'level-1'
  );
  assert.ok(f1Walls.length >= 4);

  for (const w of f1Walls) {
    assert.equal(isWallAccessibleOnLevel(model, w, 'level-1'), true);
    assert.equal(isWallAccessibleOnLevel(model, w, 'level-2'), true);
    assert.equal(isWallAccessibleOnLevel(model, w, 'level-roof'), true);
  }

  const accessibleOnL2 = getAccessibleWallsForLevel(model, 'level-2');
  const accessibleOnRoof = getAccessibleWallsForLevel(model, 'level-roof');
  assert.equal(accessibleOnL2.length, f1Walls.length);
  assert.equal(accessibleOnRoof.length, f1Walls.length);
});

test('addFloorSlabFromAccessibleWalls adds a floor slab on Level 2 or Roof from Floor 1 walls', () => {
  const model = createSampleProject();
  const resL2 = addFloorSlabFromAccessibleWalls(model, 'level-2');
  assert.ok(resL2.slab);
  assert.equal(resL2.slab?.levelId, 'level-2');
  assert.ok((resL2.slab?.polygon.length ?? 0) >= 4);

  const floorsOnL2 = resL2.entities.filter(
    (e): e is FloorEntity => e.type === 'floor' && e.levelId === 'level-2'
  );
  assert.ok(floorsOnL2.length >= 1);
});

test('connectRoofToTopOfParapet connects Floor 1 walls and roof to the top of parapet', () => {
  const model = createSampleProject();
  const res = connectRoofToTopOfParapet(model, { parapetHeight: 36 });
  assert.ok(res.updatedWallCount >= 4);
  assert.equal(res.parapetHeight, 36);
  assert.equal(res.topOfParapetElevation, 216 + 36);

  const updatedWalls = res.entities.filter((e): e is WallEntity => e.type === 'wall');
  for (const w of updatedWalls) {
    assert.equal(w.topLevelId, 'level-roof');
    assert.equal(w.parapetHeight, 36);
    assert.equal(w.attachedRoofId, res.roofId);
  }

  const roof = res.entities.find((e): e is RoofEntity => e.type === 'roof' && e.id === res.roofId);
  assert.ok(roof);
  assert.equal(roof?.parapetHeight, 36);
});

test('computeDetailedWallSection builds detailed wall section primitives and callouts for parapet and eave', () => {
  const model = createSampleProject();
  const connected = connectRoofToTopOfParapet(model, { parapetHeight: 30 });
  const modelWithParapet = { ...model, entities: connected.entities };

  const secParapet = computeDetailedWallSection(modelWithParapet, { topCondition: 'auto' });
  assert.equal(secParapet.hasParapet, true);
  assert.equal(secParapet.parapetHeight, 30);
  assert.equal(secParapet.topOfParapetElevation, 246);
  assert.ok(secParapet.prims.length > 25);
  assert.ok(secParapet.callouts.some((c) => c.id === 'co-parapet-top'));

  const secEave = computeDetailedWallSection(model, { topCondition: 'eave' });
  assert.equal(secEave.hasParapet, false);
  assert.ok(secEave.callouts.some((c) => c.id === 'co-eave'));

  const secGeomOnly = computeDetailedWallSection(modelWithParapet, {
    topCondition: 'auto',
    includeWorldText: false,
  });
  assert.equal(
    secGeomOnly.prims.filter((p) => p.k === 'text').length,
    0,
    'includeWorldText: false should omit all world-space text primitives'
  );
  assert.ok(secGeomOnly.datumLevels.length >= 3);
  assert.ok(secGeomOnly.dimensionSpans.length >= 2);
  assert.ok(secGeomOnly.callouts.every((c) => typeof c.targetX === 'number'));
  assert.ok(secGeomOnly.titleText.includes('DETAILED WALL SECTION'));
});
