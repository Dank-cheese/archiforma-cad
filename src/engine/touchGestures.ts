import { Point } from '../types/model';

export interface ViewTransform2D {
  panX: number;
  panY: number;
  zoom: number;
}

export interface TwoFingerGestureStart {
  touches: [Point, Point];
  transform: ViewTransform2D;
  timestampMs: number;
  maxMovePx: number;
  initialAngleDeg: number;
  accumulatedRotationSteps: number;
}

export function touchMidpoint(a: Point, b: Point): Point {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

export function touchDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function touchAngleDeg(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

export function normalizeAngleDeltaDeg(delta: number): number {
  let d = ((delta + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}

export function createTwoFingerGestureStart(
  t0: Point,
  t1: Point,
  transform: ViewTransform2D,
  timestampMs: number = Date.now()
): TwoFingerGestureStart {
  return {
    touches: [
      { x: t0.x, y: t0.y },
      { x: t1.x, y: t1.y },
    ],
    transform: { ...transform },
    timestampMs,
    maxMovePx: 0,
    initialAngleDeg: touchAngleDeg(t0, t1),
    accumulatedRotationSteps: 0,
  };
}

/**
 * Computes simultaneous two-finger pinch-to-zoom and two-finger pan
 * anchored cleanly around the initial two-finger midpoint in world coordinates.
 */
export function computeTwoFingerViewTransform(
  start: Pick<TwoFingerGestureStart, 'touches' | 'transform'>,
  currentTouches: [Point, Point],
  minZoom: number = 0.08,
  maxZoom: number = 40
): {
  transform: ViewTransform2D;
  scaleRatio: number;
  panDelta: Point;
  angleDeltaDeg: number;
} {
  const [s0, s1] = start.touches;
  const [c0, c1] = currentTouches;

  const startMid = touchMidpoint(s0, s1);
  const currentMid = touchMidpoint(c0, c1);

  const startDist = Math.max(12, touchDistance(s0, s1));
  const currentDist = Math.max(12, touchDistance(c0, c1));
  const scaleRatio = currentDist / startDist;

  const nextZoom = Math.min(
    maxZoom,
    Math.max(minZoom, start.transform.zoom * scaleRatio)
  );

  // World point under the initial two-finger midpoint remains locked under the current midpoint
  const worldMidX = (startMid.x - start.transform.panX) / start.transform.zoom;
  const worldMidY = (startMid.y - start.transform.panY) / start.transform.zoom;

  const nextPanX = currentMid.x - worldMidX * nextZoom;
  const nextPanY = currentMid.y - worldMidY * nextZoom;

  const startAng = touchAngleDeg(s0, s1);
  const currAng = touchAngleDeg(c0, c1);
  const angleDeltaDeg = normalizeAngleDeltaDeg(currAng - startAng);

  return {
    transform: {
      panX: nextPanX,
      panY: nextPanY,
      zoom: nextZoom,
    },
    scaleRatio,
    panDelta: {
      x: currentMid.x - startMid.x,
      y: currentMid.y - startMid.y,
    },
    angleDeltaDeg,
  };
}

/**
 * Detects whether a completed two-finger touch interaction was a quick 2-finger tap
 * (commonly used on mobile CAD apps to trigger Undo).
 */
export function isTwoFingerQuickTap(
  start: Pick<TwoFingerGestureStart, 'timestampMs' | 'maxMovePx'>,
  endTimestampMs: number,
  maxDurationMs: number = 280,
  maxMoveThresholdPx: number = 14
): boolean {
  const duration = endTimestampMs - start.timestampMs;
  return (
    duration >= 0 &&
    duration <= maxDurationMs &&
    start.maxMovePx <= maxMoveThresholdPx
  );
}

/**
 * Computes discrete 90-degree rotation steps when twisting two fingers (e.g., while placing a block).
 */
export function computeTwoFingerTwistSteps(
  angleDeltaDeg: number,
  stepDegrees: number = 45
): number {
  if (!Number.isFinite(angleDeltaDeg) || stepDegrees <= 0) return 0;
  return Math.trunc(angleDeltaDeg / stepDegrees);
}
