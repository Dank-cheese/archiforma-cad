import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTwoFingerTwistSteps,
  computeTwoFingerViewTransform,
  createTwoFingerGestureStart,
  isTwoFingerQuickTap,
  touchDistance,
  touchMidpoint,
} from './touchGestures';

test('computeTwoFingerViewTransform performs pure two-finger pan when finger spacing is constant', () => {
  const start = createTwoFingerGestureStart(
    { x: 100, y: 100 },
    { x: 200, y: 100 },
    { panX: 50, panY: 60, zoom: 2 },
    1000
  );

  // Move both fingers +40px right, +25px down without changing distance
  const res = computeTwoFingerViewTransform(start, [
    { x: 140, y: 125 },
    { x: 240, y: 125 },
  ]);

  assert.equal(res.scaleRatio, 1);
  assert.equal(res.transform.zoom, 2);
  assert.equal(res.transform.panX, 90);
  assert.equal(res.transform.panY, 85);
});

test('computeTwoFingerViewTransform performs pinch-to-zoom anchored at the two-finger midpoint', () => {
  const initialTransform = { panX: 100, panY: 100, zoom: 2 };
  const s0 = { x: 150, y: 200 };
  const s1 = { x: 250, y: 200 };
  const start = createTwoFingerGestureStart(s0, s1, initialTransform, 1000);

  // Midpoint is (200, 200); double the finger distance from 100px to 200px around (200, 200)
  const c0 = { x: 100, y: 200 };
  const c1 = { x: 300, y: 200 };
  const res = computeTwoFingerViewTransform(start, [c0, c1]);

  assert.equal(res.scaleRatio, 2);
  assert.equal(res.transform.zoom, 4);

  // Verify the world point under the midpoint (200, 200) stays fixed
  const mid = touchMidpoint(s0, s1);
  const worldBeforeX = (mid.x - initialTransform.panX) / initialTransform.zoom;
  const worldAfterX = (mid.x - res.transform.panX) / res.transform.zoom;
  assert.equal(worldBeforeX, worldAfterX);
});

test('isTwoFingerQuickTap and computeTwoFingerTwistSteps detect quick tap and twist steps', () => {
  const start = createTwoFingerGestureStart(
    { x: 100, y: 100 },
    { x: 200, y: 100 },
    { panX: 0, panY: 0, zoom: 1 },
    1000
  );
  assert.equal(touchDistance(start.touches[0], start.touches[1]), 100);
  assert.equal(isTwoFingerQuickTap(start, 1180), true);
  assert.equal(isTwoFingerQuickTap(start, 1500), false);
  assert.equal(isTwoFingerQuickTap({ ...start, maxMovePx: 30 }, 1150), false);

  assert.equal(computeTwoFingerTwistSteps(50, 45), 1);
  assert.equal(computeTwoFingerTwistSteps(-95, 45), -2);
});
