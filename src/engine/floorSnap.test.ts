import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorEntity, WallEntity } from '../types/model';
import {
  getWallExteriorFinishSegments,
  snapFloorEdgeToWallExteriorFinish,
  snapFloorPolygonToWallExteriorFinish,
  snapPointToWallExteriorFinish,
} from './floorSnap';
import { applyGripMove, getEntityGrips } from './geometry';

function makeBoxWalls(thickness = 8): WallEntity[] {
  // 240" x 180" rectangular room (centerlines at x=0..240, y=0..180)
  // Exterior finish lines should be outward by thickness/2 = 4":
  // North: y = -4, East: x = 244, South: y = 184, West: x = -4
  return [
    {
      id: 'w-n',
      type: 'wall',
      layer: 'A-WALL',
      levelId: 'level-1',
      start: { x: 0, y: 0 },
      end: { x: 240, y: 0 },
      thickness,
      height: 108,
      baseOffset: 0,
      justification: 'center',
    },
    {
      id: 'w-e',
      type: 'wall',
      layer: 'A-WALL',
      levelId: 'level-1',
      start: { x: 240, y: 0 },
      end: { x: 240, y: 180 },
      thickness,
      height: 108,
      baseOffset: 0,
      justification: 'center',
    },
    {
      id: 'w-s',
      type: 'wall',
      layer: 'A-WALL',
      levelId: 'level-1',
      start: { x: 240, y: 180 },
      end: { x: 0, y: 180 },
      thickness,
      height: 108,
      baseOffset: 0,
      justification: 'center',
    },
    {
      id: 'w-w',
      type: 'wall',
      layer: 'A-WALL',
      levelId: 'level-1',
      start: { x: 0, y: 180 },
      end: { x: 0, y: 0 },
      thickness,
      height: 108,
      baseOffset: 0,
      justification: 'center',
    },
  ];
}

function makeFloor(polygon: Array<{ x: number; y: number }>): FloorEntity {
  return {
    id: 'floor-1',
    type: 'floor',
    layer: 'A-FLOR',
    levelId: 'level-1',
    polygon,
    thickness: 6,
    material: 'concrete',
  };
}

describe('floorSnap — Wall Exterior Finish Line Snapping', () => {
  it('computes exact mitered exterior finish segments outward from wall centerlines', () => {
    const walls = makeBoxWalls(8); // half thickness = 4"
    const segs = getWallExteriorFinishSegments(walls);
    assert.equal(segs.length, 4);

    const north = segs.find((s) => s.wallId === 'w-n')!;
    assert.ok(north, 'north wall exterior segment exists');
    assert.ok(Math.abs(north.start.y - -4) < 0.05, `north y=${north.start.y} should be -4`);
    assert.ok(Math.abs(north.end.y - -4) < 0.05);
    // Mitered exterior corners at x=-4 and x=244
    const xs = [north.start.x, north.end.x].sort((a, b) => a - b);
    assert.ok(Math.abs(xs[0] - -4) < 0.05, `north min x=${xs[0]} should be -4`);
    assert.ok(Math.abs(xs[1] - 244) < 0.05, `north max x=${xs[1]} should be 244`);

    const south = segs.find((s) => s.wallId === 'w-s')!;
    assert.ok(Math.abs(south.start.y - 184) < 0.05);
    assert.ok(Math.abs(south.end.y - 184) < 0.05);
  });

  it('snaps a floor vertex drag near a corner onto the exterior finish corner rather than centerline', () => {
    const walls = makeBoxWalls(10); // half thickness = 5" => NW exterior finish corner at (-5, -5)
    // Cursor is near the wall corner at (-1, -2) — closer to centerline (0,0) than to (-5,-5)?
    // Wait: distance to (-5,-5) is sqrt(16+9)=5 <= tolerance 12!
    const hit = snapPointToWallExteriorFinish({ x: -2, y: -3 }, walls, 12);
    assert.ok(hit, 'expected a wall exterior finish snap');
    assert.equal(hit.kind, 'exterior-corner');
    assert.ok(Math.abs(hit.point.x - -5) < 0.05, `expected x=-5, got ${hit.point.x}`);
    assert.ok(Math.abs(hit.point.y - -5) < 0.05, `expected y=-5, got ${hit.point.y}`);
  });

  it('snaps a floor vertex drag along a wall onto the exterior finish face line', () => {
    const walls = makeBoxWalls(12); // half thickness = 6" => East exterior finish at x=246
    const hit = snapPointToWallExteriorFinish({ x: 242, y: 90 }, walls, 10);
    assert.ok(hit, 'expected exterior face snap');
    assert.equal(hit.kind, 'exterior-face');
    assert.ok(Math.abs(hit.point.x - 246) < 0.05, `expected x=246, got ${hit.point.x}`);
    assert.ok(Math.abs(hit.point.y - 90) < 0.05);
  });

  it('exposes both corner vertex grips and edge midpoint grips for floor slabs', () => {
    const floor = makeFloor([
      { x: 0, y: 0 },
      { x: 240, y: 0 },
      { x: 240, y: 180 },
      { x: 0, y: 180 },
    ]);
    const grips = getEntityGrips(floor, [floor]);
    assert.equal(grips.filter((g) => g.gripIndex.startsWith('vertex-')).length, 4);
    assert.equal(grips.filter((g) => g.gripIndex.startsWith('edge-')).length, 4);

    // Dragging edge-1 (East edge x=240) to x=246 moves both east corners to x=246
    const moved = applyGripMove(floor, 'edge-1', { x: 246, y: 90 }, [floor]) as FloorEntity;
    assert.ok(Math.abs(moved.polygon[1].x - 246) < 0.05);
    assert.ok(Math.abs(moved.polygon[2].x - 246) < 0.05);
    assert.equal(moved.polygon[0].x, 0);
    assert.equal(moved.polygon[3].x, 0);
  });

  it('snaps a dragged floor slab edge flush onto a parallel wall exterior finish line', () => {
    const walls = makeBoxWalls(16); // CMU brick wall: half thickness = 8" => East finish at x=248
    const floor = makeFloor([
      { x: 0, y: 0 },
      { x: 240, y: 0 },
      { x: 240, y: 180 },
      { x: 0, y: 180 },
    ]);

    // Drag East edge (edgeIndex=1) to x=245 (within 10" of exterior finish x=248)
    const res = snapFloorEdgeToWallExteriorFinish(floor, 1, { x: 245, y: 90 }, walls, 10);
    assert.ok(res.snap, 'expected edge snap to wall exterior finish');
    assert.equal(res.snap.kind, 'exterior-edge-align');
    assert.ok(Math.abs(res.polygon[1].x - 248) < 0.05, `expected x=248, got ${res.polygon[1].x}`);
    assert.ok(Math.abs(res.polygon[2].x - 248) < 0.05, `expected x=248, got ${res.polygon[2].x}`);
  });

  it('one-click snaps an entire centerline floor slab to all surrounding wall exterior finish lines', () => {
    const walls = makeBoxWalls(10); // exterior finish box: [-5..245] x [-5..185]
    const floor = makeFloor([
      { x: 0, y: 0 },
      { x: 240, y: 0 },
      { x: 240, y: 180 },
      { x: 0, y: 180 },
    ]);

    const res = snapFloorPolygonToWallExteriorFinish(floor, walls, 16);
    assert.equal(res.snappedEdges, 4);
    assert.ok(Math.abs(res.polygon[0].x - -5) < 0.05);
    assert.ok(Math.abs(res.polygon[0].y - -5) < 0.05);
    assert.ok(Math.abs(res.polygon[1].x - 245) < 0.05);
    assert.ok(Math.abs(res.polygon[1].y - -5) < 0.05);
    assert.ok(Math.abs(res.polygon[2].x - 245) < 0.05);
    assert.ok(Math.abs(res.polygon[2].y - 185) < 0.05);
    assert.ok(Math.abs(res.polygon[3].x - -5) < 0.05);
    assert.ok(Math.abs(res.polygon[3].y - 185) < 0.05);
  });
});
