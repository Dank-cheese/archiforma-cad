import React from 'react';
import { RotateCw, Link2, Unlink2, Minus, Plus } from 'lucide-react';
import type {
  ArchEntity,
  LevelDefinition,
  Point,
  RoofEntity,
  RoofMaterial,
  RoofStyle,
  UnitSystem,
  WallEntity,
} from '../types/model';
import { ROOF_MATERIALS } from '../engine/facade';
import {
  computeRoofGeometry,
  defaultEdgeSlopes,
  formatSlope,
  normalizeFootprint,
  offsetPolygon,
  pointInPolygon,
  roofSpecFromEntity,
} from '../engine/roof';
import { formatLength } from '../engine/geometry';
import { RoofStyleIcon, ROOF_STYLES } from './ToolOptionsBar';

export const ROOF_PITCH_PRESETS: Array<{ label: string; rise: number; deg: number }> = [
  { label: '2:12', rise: 2, deg: (Math.atan(2 / 12) * 180) / Math.PI },
  { label: '4:12', rise: 4, deg: (Math.atan(4 / 12) * 180) / Math.PI },
  { label: '6:12', rise: 6, deg: (Math.atan(6 / 12) * 180) / Math.PI },
  { label: '8:12', rise: 8, deg: (Math.atan(8 / 12) * 180) / Math.PI },
  { label: '12:12', rise: 12, deg: 45 },
];

/** Converts a legacy roof to the v2 parametric footprint model if needed. */
export function ensureRoofV2(r: RoofEntity): RoofEntity {
  if (r.roofVersion === 2) return r;
  const norm = normalizeFootprint(r.polygon);
  const poly = offsetPolygon(norm.polygon, -(r.overhang || 0));
  const style: RoofStyle = r.roofStyle || 'gable';
  return {
    ...r,
    roofVersion: 2,
    polygon: poly,
    edgeSlopes: defaultEdgeSlopes(poly, style, r.ridgeAxis),
    baseOffset: r.baseOffset ?? 0,
    fasciaDepth: r.fasciaDepth ?? 8,
    gutter: r.gutter ?? style !== 'flat',
    material: r.material || (style === 'flat' ? 'membrane' : 'asphalt-shingle'),
  };
}

/** Compass orientation label for a roof footprint edge (outward normal in +X east / +Y south plan space). */
export function roofEdgeCompass(
  p: Point,
  q: Point,
  poly: Point[]
): { full: string; short: string; outward: Point } {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const L = Math.hypot(dx, dy) || 1;
  const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  const candA = { x: dy / L, y: -dx / L };
  const probe = { x: mid.x + candA.x * 2, y: mid.y + candA.y * 2 };
  const out = pointInPolygon(probe, poly) ? { x: -candA.x, y: -candA.y } : candA;

  // Screen/plan coordinates: +X = East, -X = West, -Y = North, +Y = South
  const angle = (Math.atan2(out.y, out.x) * 180) / Math.PI; // 0=E, 90=S, -90=N, ±180=W
  if (angle >= -22.5 && angle < 22.5) return { full: 'East', short: 'E', outward: out };
  if (angle >= 22.5 && angle < 67.5) return { full: 'SE', short: 'SE', outward: out };
  if (angle >= 67.5 && angle < 112.5) return { full: 'South', short: 'S', outward: out };
  if (angle >= 112.5 && angle < 157.5) return { full: 'SW', short: 'SW', outward: out };
  if (angle >= -67.5 && angle < -22.5) return { full: 'NE', short: 'NE', outward: out };
  if (angle >= -112.5 && angle < -67.5) return { full: 'North', short: 'N', outward: out };
  if (angle >= -157.5 && angle < -112.5) return { full: 'NW', short: 'NW', outward: out };
  return { full: 'West', short: 'W', outward: out };
}

/** Rotates which footprint edges define slope clockwise by one step (cycles shed direction & swaps gable ridge). */
export function rotateRoofSlopes90(roof: RoofEntity, levelElev = 0): RoofEntity {
  const v2 = ensureRoofV2(roof);
  const geom = computeRoofGeometry(roofSpecFromEntity(v2, levelElev));
  const curFlags =
    v2.edgeSlopes && v2.edgeSlopes.length === v2.polygon.length ? v2.edgeSlopes : geom.flags;
  const n = curFlags.length;
  const nextFlags =
    n > 1 ? [curFlags[n - 1], ...curFlags.slice(0, n - 1)] : curFlags.slice();
  const nextAxis: 'x' | 'y' = v2.ridgeAxis === 'y' ? 'x' : 'y';
  return {
    ...v2,
    edgeSlopes: nextFlags,
    ridgeAxis: nextAxis,
  };
}

/** Finds walls whose midpoint lies inside the roof outline on the same or lower level. */
export function findWallsUnderRoof(
  roof: RoofEntity,
  allEntities: ArchEntity[],
  levels: LevelDefinition[]
): WallEntity[] {
  const levelElev = (id?: string) => levels.find((l) => l.id === (id || 'level-1'))?.elevation ?? 0;
  const roofElev = levelElev(roof.levelId);
  const geom = computeRoofGeometry(roofSpecFromEntity(ensureRoofV2(roof), roofElev));
  // Expand slightly so exterior perimeter walls right on the footprint boundary are always included
  const checkPoly = offsetPolygon(geom.outline, 18);
  return allEntities.filter((e): e is WallEntity => {
    if (e.type !== 'wall') return false;
    const wElev = levelElev(e.levelId);
    if (wElev > roofElev + 1) return false;
    const mid = { x: (e.start.x + e.end.x) / 2, y: (e.start.y + e.end.y) / 2 };
    return pointInPolygon(mid, checkPoly);
  });
}

interface RoofModifyBarProps {
  roof: RoofEntity;
  allEntities: ArchEntity[];
  levels: LevelDefinition[];
  units: UnitSystem;
  darkMode: boolean;
  onUpdateRoof: (next: RoofEntity, label: string) => void;
  onAttachWallsToRoof: (roofId: string, attach: boolean) => void;
}

export const RoofModifyBar: React.FC<RoofModifyBarProps> = ({
  roof,
  allEntities,
  levels,
  units,
  darkMode,
  onUpdateRoof,
  onAttachWallsToRoof,
}) => {
  const v2 = ensureRoofV2(roof);
  const levelElev = levels.find((l) => l.id === (v2.levelId || 'level-1'))?.elevation ?? 0;
  const geom = computeRoofGeometry(roofSpecFromEntity(v2, levelElev));
  const flags =
    v2.edgeSlopes && v2.edgeSlopes.length === v2.polygon.length ? v2.edgeSlopes : geom.flags;

  const wallsUnder = findWallsUnderRoof(v2, allEntities, levels);
  const attachedCount = wallsUnder.filter((w) => w.attachedRoofId === v2.id).length;
  const allAttached = wallsUnder.length > 0 && attachedCount === wallsUnder.length;

  const risePer12 = Math.max(0, Math.min(16, Math.tan(((v2.slope || 0) * Math.PI) / 180) * 12));

  const up = (patch: Partial<RoofEntity>, label: string) =>
    onUpdateRoof({ ...v2, ...patch }, label);

  const shellCls = darkMode
    ? 'bg-stone-900 border-stone-700 text-stone-100'
    : 'bg-white border-stone-300 text-stone-800';
  const chipOff = darkMode
    ? 'bg-stone-800 border-stone-700 text-stone-300 hover:bg-stone-700'
    : 'bg-stone-100 border-stone-300 text-stone-700 hover:bg-stone-200';

  return (
    <div
      data-testid="revit-roof-modify-bar"
      className={`absolute top-2.5 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-20px)] rounded-lg border shadow-lg px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] ${shellCls}`}
    >
      {/* Badge */}
      <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px] tracking-wide uppercase shrink-0">
        Roof
      </span>

      {/* Style selector */}
      <div className="inline-flex items-center gap-0.5" role="radiogroup" aria-label="Roof style">
        {ROOF_STYLES.map((s) => {
          const active = v2.roofStyle === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`roof-bar-style-${s.id}`}
              title={`${s.label} roof`}
              onClick={() =>
                up(
                  {
                    roofStyle: s.id,
                    edgeSlopes: defaultEdgeSlopes(v2.polygon, s.id, v2.ridgeAxis),
                    slope: s.id === 'flat' ? 0 : v2.slope || 18.43,
                    material:
                      s.id === 'flat'
                        ? 'membrane'
                        : v2.material === 'membrane'
                        ? 'asphalt-shingle'
                        : v2.material,
                  },
                  `Roof Type: ${s.label}`
                )
              }
              className={`px-1.5 py-1 rounded border flex items-center gap-1 font-semibold cursor-pointer ${
                active
                  ? 'bg-amber-600 border-amber-600 text-white'
                  : chipOff
              }`}
            >
              <RoofStyleIcon style={s.id} />
              <span className="hidden sm:inline">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Live Slope Slider + Pitch readout */}
      {v2.roofStyle !== 'flat' && (
        <>
          <span className="w-px h-5 bg-stone-300 dark:bg-stone-700" />
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-stone-500 dark:text-stone-400 font-semibold">
              Pitch
            </span>
            <input
              type="range"
              aria-label="Roof pitch slider"
              data-testid="roof-bar-pitch-slider"
              min={1}
              max={14}
              step={0.5}
              value={Math.max(1, Math.min(14, Math.round(risePer12 * 2) / 2))}
              onChange={(e) => {
                const rise = Number(e.target.value);
                const deg = Math.round(((Math.atan(rise / 12) * 180) / Math.PI) * 100) / 100;
                up({ slope: deg }, `Roof Pitch ${rise}:12`);
              }}
              className="w-20 accent-amber-600 cursor-pointer"
            />
            <span
              data-testid="roof-bar-pitch-readout"
              className="font-mono font-bold text-amber-600 dark:text-amber-400 w-10 text-right"
            >
              {formatSlope(v2.slope)}
            </span>
          </div>

          {/* Rotate Slope / Ridge 90° */}
          <button
            type="button"
            data-testid="roof-bar-rotate-slope"
            title="Rotate roof slope / ridge direction 90°"
            onClick={() => onUpdateRoof(rotateRoofSlopes90(v2, levelElev), 'Rotate Roof Slope 90°')}
            className={`px-2 py-1 rounded border font-semibold inline-flex items-center gap-1 cursor-pointer ${chipOff}`}
          >
            <RotateCw className="w-3 h-3 text-amber-600" />
            <span>Rotate 90°</span>
          </button>
        </>
      )}

      {/* Revit Compass Edge "Defines Slope" Toggles */}
      {v2.roofStyle !== 'flat' && v2.roofStyle !== 'mansard' && v2.polygon.length <= 8 && (
        <>
          <span className="w-px h-5 bg-stone-300 dark:bg-stone-700" />
          <div className="flex items-center gap-1" aria-label="Defines slope edges">
            <span className="text-[10px] text-stone-500 dark:text-stone-400 font-semibold">
              Slope Edges
            </span>
            {v2.polygon.map((p, i) => {
              const q = v2.polygon[(i + 1) % v2.polygon.length];
              const compass = roofEdgeCompass(p, q, v2.polygon);
              const sloped = !!flags[i];
              return (
                <button
                  key={i}
                  type="button"
                  data-testid={`roof-bar-edge-${i}`}
                  aria-pressed={sloped}
                  title={`${compass.full} edge (${formatLength(Math.hypot(q.x - p.x, q.y - p.y), units)}): ${sloped ? 'Defines Slope (click for Gable)' : 'Gable End (click to Define Slope)'}`}
                  onClick={() => {
                    const next = flags.slice();
                    next[i] = !sloped;
                    up(
                      { edgeSlopes: next },
                      `${compass.full} Edge ${!sloped ? 'Defines Slope' : 'Gable End'}`
                    );
                  }}
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold cursor-pointer ${
                    sloped
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : chipOff
                  }`}
                >
                  {sloped ? '⊿ ' : ''}
                  {compass.short}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Overhang quick stepper */}
      <span className="w-px h-5 bg-stone-300 dark:bg-stone-700" />
      <div className="flex items-center gap-1" title="Adjust eave overhang">
        <span className="text-[10px] text-stone-500 dark:text-stone-400 font-semibold">Eave</span>
        <button
          type="button"
          aria-label="Decrease overhang"
          onClick={() => up({ overhang: Math.max(0, (v2.overhang || 0) - 6) }, 'Roof Overhang')}
          className={`p-0.5 rounded border cursor-pointer ${chipOff}`}
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="font-mono w-10 text-center">{formatLength(v2.overhang || 0, units)}</span>
        <button
          type="button"
          aria-label="Increase overhang"
          onClick={() => up({ overhang: Math.min(96, (v2.overhang || 0) + 6) }, 'Roof Overhang')}
          className={`p-0.5 rounded border cursor-pointer ${chipOff}`}
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      {/* Material quick selector */}
      <select
        aria-label="Roof material"
        data-testid="roof-bar-material"
        value={(v2.material || 'asphalt-shingle') as RoofMaterial}
        onChange={(e) => up({ material: e.target.value as RoofMaterial }, 'Roof Material')}
        className={`px-1.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
          darkMode
            ? 'bg-stone-950 border-stone-700 text-stone-100'
            : 'bg-stone-50 border-stone-300 text-stone-900'
        }`}
      >
        {ROOF_MATERIALS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>

      {/* Attach / Detach Walls (Revit Attach Top/Base) */}
      {wallsUnder.length > 0 && (
        <button
          type="button"
          data-testid="roof-bar-attach-walls"
          title={
            allAttached
              ? 'Detach all walls from this roof'
              : 'Attach all walls under this roof up to the roof underside (Revit Attach Top/Base)'
          }
          onClick={() => onAttachWallsToRoof(v2.id, !allAttached)}
          className={`px-2 py-1 rounded border font-semibold inline-flex items-center gap-1 cursor-pointer ${
            allAttached
              ? 'bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800'
              : 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
          }`}
        >
          {allAttached ? <Unlink2 className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
          <span>
            {allAttached
              ? `Walls Attached (${attachedCount})`
              : `Attach Walls (${wallsUnder.length})`}
          </span>
        </button>
      )}
    </div>
  );
};
