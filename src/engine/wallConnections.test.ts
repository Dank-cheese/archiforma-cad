import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from './geometry';
import {
  connectWallsToLevelAndRoof,
  effectiveWallHeight,
  wallProfile,
  wallSpansLevel,
  wallTopElevation,
} from './facade';
import type { RoofEntity, WallEntity } from '../types/model';

test('effectiveWallHeight and wallTopElevation follow topLevelId and topOffset dynamically', () => {
  const model = createSampleProject();
  const wall = model.entities.find((e): e is WallEntity => e.type === 'wall')!;

  // Unconnected uses wall.height
  assert.equal(effectiveWallHeight(model, { ...wall, topLevelId: undefined, height: 108 }), 108);

  // Connected to Level 2 (elev 108")
  const toL2: WallEntity = { ...wall, levelId: 'level-1', topLevelId: 'level-2', topOffset: 0 };
  assert.equal(wallTopElevation(model, toL2), 108);
  assert.equal(effectiveWallHeight(model, toL2), 108);

  // Connected to Roof (elev 216") with +6" parapet/top offset
  const toRoof: WallEntity = { ...wall, levelId: 'level-1', topLevelId: 'level-roof', topOffset: 6 };
  assert.equal(wallTopElevation(model, toRoof), 222);
  assert.equal(effectiveWallHeight(model, toRoof), 222);

  // When Level 2 elevation changes to 120", walls connected to level-2 stretch automatically
  const tallerModel = {
    ...model,
    levels: (model.levels || []).map((l) => (l.id === 'level-2' ? { ...l, elevation: 120 } : l)),
  };
  assert.equal(effectiveWallHeight(tallerModel, toL2), 120);
  const prof = wallProfile(tallerModel, toL2);
  assert.equal(prof.top[0].z, 120);
});

test('wallSpansLevel makes Floor 1 walls connected to Roof visible on Floor 1, Floor 2, and Roof plans', () => {
  const model = createSampleProject();
  const wall = model.entities.find((e): e is WallEntity => e.type === 'wall')!;

  const f1Only: WallEntity = { ...wall, levelId: 'level-1', topLevelId: undefined, height: 108 };
  assert.equal(wallSpansLevel(model, f1Only, 'level-1'), true);
  assert.equal(wallSpansLevel(model, f1Only, 'level-2'), false);
  assert.equal(wallSpansLevel(model, f1Only, 'level-roof'), false);

  const f1ToF2: WallEntity = { ...wall, levelId: 'level-1', topLevelId: 'level-2', height: 108 };
  assert.equal(wallSpansLevel(model, f1ToF2, 'level-1'), true);
  assert.equal(wallSpansLevel(model, f1ToF2, 'level-2'), true);
  assert.equal(wallSpansLevel(model, f1ToF2, 'level-roof'), false);

  const f1ToRoof: WallEntity = { ...wall, levelId: 'level-1', topLevelId: 'level-roof', height: 216 };
  assert.equal(wallSpansLevel(model, f1ToRoof, 'level-1'), true);
  assert.equal(wallSpansLevel(model, f1ToRoof, 'level-2'), true);
  assert.equal(wallSpansLevel(model, f1ToRoof, 'level-roof'), true);
});

test('connectWallsToLevelAndRoof connects Floor 1 walls to Floor 2 and Roof and attaches to roof above', () => {
  const model = createSampleProject();
  const roof: RoofEntity = {
    id: 'roof-test',
    type: 'roof',
    layer: 'A-ROOF',
    levelId: 'level-roof',
    roofVersion: 2,
    polygon: [
      { x: 0, y: 0 },
      { x: 336, y: 0 },
      { x: 336, y: 216 },
      { x: 0, y: 216 },
    ],
    roofStyle: 'gable',
    slope: 26.565,
    thickness: 8,
    overhang: 18,
    baseOffset: 0,
  };
  const withRoof = { ...model, entities: [...model.entities, roof] };

  const resRoof = connectWallsToLevelAndRoof(withRoof, 'level-roof', {
    sourceLevelId: 'level-1',
    attachToRoof: true,
  });
  assert.ok(resRoof.updatedCount >= 6);
  assert.equal(resRoof.attachedRoofCount, resRoof.updatedCount);

  const updatedWalls = resRoof.entities.filter(
    (e): e is WallEntity => e.type === 'wall' && (e.levelId || 'level-1') === 'level-1'
  );
  for (const w of updatedWalls) {
    assert.equal(w.topLevelId, 'level-roof');
    assert.equal(w.height, 216);
    assert.equal(w.attachedRoofId, 'roof-test');
  }
});
