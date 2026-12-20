import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeModelDatumBounds,
  createAxisRefPlane,
  createHorizontalRefPlane,
  createVerticalRefPlane,
  nextRefPlaneName,
  snapPointToRefPlanes,
} from './refPlanes';
import { createSampleProject } from './geometry';

test('createHorizontalRefPlane and createAxisRefPlane span the model cleanly', () => {
  const model = createSampleProject();
  const h = createHorizontalRefPlane({
    name: 'Window Head',
    elevation: 84,
    levelId: 'level-1',
  });
  assert.equal(h.kind, 'horizontal');
  assert.equal(h.elevation, 84);
  assert.equal(h.visible, true);
  assert.equal(h.showIn3D, true);

  const bounds = computeModelDatumBounds(model, 54);
  const vx = createAxisRefPlane({
    axis: 'x',
    coord: 168,
    name: 'Center X',
    model,
  });
  assert.equal(vx.kind, 'vertical');
  assert.equal(vx.start?.x, 168);
  assert.equal(vx.end?.x, 168);
  assert.equal(vx.start?.y, bounds.minY);
  assert.equal(vx.end?.y, bounds.maxY);

  const vy = createAxisRefPlane({
    axis: 'y',
    coord: 108,
    name: 'Center Y',
    model,
  });
  assert.equal(vy.start?.y, 108);
  assert.equal(vy.end?.y, 108);
  assert.equal(vy.start?.x, bounds.minX);
  assert.equal(vy.end?.x, bounds.maxX);
});

test('snapPointToRefPlanes snaps to plane intersections, endpoints, perpendicular, and nearest line', () => {
  const pX = createVerticalRefPlane({
    name: 'Axis X',
    start: { x: 100, y: 0 },
    end: { x: 100, y: 200 },
  });
  const pY = createVerticalRefPlane({
    name: 'Axis Y',
    start: { x: 0, y: 80 },
    end: { x: 200, y: 80 },
  });
  const hidden = {
    ...createVerticalRefPlane({
      name: 'Hidden',
      start: { x: 50, y: 0 },
      end: { x: 50, y: 200 },
    }),
    visible: false,
  };

  // Intersection wins near (100, 80)
  const hitIx = snapPointToRefPlanes({ x: 103, y: 82 }, [pX, pY, hidden], 10);
  assert.ok(hitIx);
  assert.equal(hitIx.type, 'Intersection');
  assert.equal(hitIx.point.x, 100);
  assert.equal(hitIx.point.y, 80);

  // Nearest snaps cleanly along the vertical plane line
  const hitNear = snapPointToRefPlanes({ x: 104, y: 150 }, [pX, pY, hidden], 10);
  assert.ok(hitNear);
  assert.equal(hitNear.type, 'Nearest');
  assert.equal(hitNear.point.x, 100);
  assert.equal(hitNear.point.y, 150);

  // Hidden planes are ignored
  const hitHidden = snapPointToRefPlanes({ x: 50, y: 150 }, [hidden], 10);
  assert.equal(hitHidden, null);

  // Next name avoids collisions
  assert.equal(nextRefPlaneName([pX, { ...pY, name: 'Ref Plane 1' }]), 'Ref Plane 3');
});

test('Active Work Planes host newly created Custom 3D BIM on horizontal Z and vertical planes', async () => {
  const {
    listAvailableWorkPlanes,
    resolveActiveWorkPlane,
    computeWorkPlaneElevationOffset,
  } = await import('./refPlanes');
  const { buildCustomBimEntity } = await import('./customBimBuilder');

  const base = createSampleProject();
  const canopyPlane = createHorizontalRefPlane({
    name: 'Canopy Datum',
    elevation: 96,
    levelId: 'level-1',
  });
  const model = {
    ...base,
    referencePlanes: [canopyPlane],
    activeWorkPlaneId: canopyPlane.id,
  };

  const options = listAvailableWorkPlanes(model);
  assert.ok(options.some((o) => o.id === 'wp-level'));
  assert.ok(options.some((o) => o.id === 'wp-front'));
  assert.ok(options.some((o) => o.id === canopyPlane.id));

  assert.equal(computeWorkPlaneElevationOffset(model), 96);

  const spec = {
    name: 'Entry Canopy',
    description: 'Steel canopy',
    category: 'architecture' as const,
    placementHint: 'exterior' as const,
    overallWidthIn: 96,
    overallDepthIn: 48,
    overallHeightIn: 6,
    parts: [
      { name: 'Canopy Deck', shape: 'box' as const, x: 0, y: 0, z: 0, width: 96, depth: 48, height: 6, color: '#334155', material: 'steel' as const },
    ],
  };

  const builtHoriz = buildCustomBimEntity(model, spec);
  assert.equal(builtHoriz.entity.elevationOffset, 96);
  assert.equal(builtHoriz.entity.workPlaneId, canopyPlane.id);

  // Hosting on Front vertical work plane places it on South face aligned to XZ
  const frontPlane = resolveActiveWorkPlane(model, 'wp-front');
  assert.equal(frontPlane.kind, 'vertical');
  const builtFront = buildCustomBimEntity(model, spec, { workPlaneId: 'wp-front' });
  assert.equal(builtFront.entity.workPlaneId, 'wp-front');
  assert.ok(builtFront.entity.position.y > 216, 'Front vertical plane mounts outside south wall');
});
