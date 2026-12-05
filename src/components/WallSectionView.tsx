import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Layers,
  Link2,
  Maximize2,
  Plus,
  Scissors,
} from 'lucide-react';
import type { ArchModel, WallEntity } from '../types/model';
import { dist, formatLength } from '../engine/geometry';
import { computeDetailedWallSection } from '../engine/wallSection';
import { PrimsWorld, SCREEN_PX_PER_MM } from './PrimsWorld';

export const WallSectionView: React.FC<{
  model: ArchModel;
  selectedWallId?: string;
  onSelectWallId: (wallId: string) => void;
  onAddUpperFloorSlab: (levelId: string) => void;
  onConnectRoofToParapet: (parapetHeightInches: number) => void;
  onOpenWallTypeEditor?: (wallTypeId: string) => void;
  onBackToPlan: () => void;
  darkMode: boolean;
}> = ({
  model,
  selectedWallId,
  onSelectWallId,
  onAddUpperFloorSlab,
  onConnectRoofToParapet,
  onOpenWallTypeEditor,
  onBackToPlan,
  darkMode,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ zoom: 2.1, panX: 460, panY: 560 });
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const [topCondition, setTopCondition] = useState<'auto' | 'parapet' | 'eave'>('auto');
  const [showCallouts, setShowCallouts] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [showInsulation, setShowInsulation] = useState(true);
  const [showOpeningCut, setShowOpeningCut] = useState(true);
  const [parapetInches, setParapetInches] = useState(36);

  const walls = useMemo(
    () => model.entities.filter((e): e is WallEntity => e.type === 'wall'),
    [model.entities]
  );
  const units = model.settings.units;

  const zoomKey = Math.round(Math.log(Math.max(0.1, view.zoom)) * 8);
  const mmPerIn = Math.exp(zoomKey / 8) / SCREEN_PX_PER_MM;

  const detail = useMemo(
    () =>
      computeDetailedWallSection(model, {
        wallId: selectedWallId,
        mmPerIn,
        showCallouts,
        showDimensions,
        showInsulation,
        showOpeningCut,
        topCondition,
      }),
    [
      model,
      selectedWallId,
      mmPerIn,
      showCallouts,
      showDimensions,
      showInsulation,
      showOpeningCut,
      topCondition,
    ]
  );

  const fit = () => {
    const el = wrapRef.current;
    if (!el) return;
    const b = detail.bounds;
    const w = Math.max(400, (el.clientWidth || 1000) - 280);
    const h = Math.max(320, (el.clientHeight || 650) - 90);
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanY = Math.max(1, b.maxY - b.minY);
    const z = Math.max(0.5, Math.min(8, Math.min((w - 80) / spanX, (h - 60) / spanY)));
    setView({
      zoom: z,
      panX: w / 2 - ((b.minX + b.maxX) / 2) * z,
      panY: h / 2 + 24 - ((b.minY + b.maxY) / 2) * z,
    });
  };

  useEffect(() => {
    requestAnimationFrame(fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.wall.id, topCondition]);

  const barCls = darkMode
    ? 'border-stone-800 bg-stone-900 text-stone-100'
    : 'border-stone-200 bg-stone-50 text-stone-800';
  const inputCls = `px-2 py-1 rounded border text-xs ${
    darkMode
      ? 'bg-stone-950 border-stone-700 text-stone-100'
      : 'bg-white border-stone-300 text-stone-900'
  }`;

  return (
    <div
      ref={wrapRef}
      data-testid="wall-section-view"
      className={`flex-1 h-full relative flex flex-col ${
        darkMode ? 'bg-stone-950 text-stone-100' : 'bg-white text-stone-900'
      }`}
    >
      {/* Top Toolbar */}
      <div className={`flex items-center gap-2 px-3 py-1.5 border-b text-xs flex-wrap ${barCls}`}>
        <button
          type="button"
          onClick={onBackToPlan}
          data-testid="wall-section-back-btn"
          className={`px-2 py-1 rounded border font-semibold flex items-center gap-1 cursor-pointer ${
            darkMode
              ? 'border-stone-700 hover:bg-stone-800 text-stone-200'
              : 'border-stone-300 hover:bg-stone-100 text-stone-700'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>2D Plan</span>
        </button>

        <div className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
          <Scissors className="w-4 h-4" />
          <span>Detailed Wall Section</span>
        </div>

        {/* Wall Picker */}
        <label className="flex items-center gap-1">
          <span className="text-stone-500">Wall:</span>
          <select
            aria-label="Select wall for detailed wall section"
            data-testid="wall-section-wall-select"
            value={detail.wall.id}
            onChange={(e) => onSelectWallId(e.target.value)}
            className={inputCls}
          >
            {walls.map((w, idx) => {
              const wt = (model.wallTypes || []).find((t) => t.id === w.wallTypeId);
              const len = formatLength(dist(w.start, w.end), units);
              return (
                <option key={w.id} value={w.id}>
                  Wall #{idx + 1} ({w.id}) · {wt?.name ?? 'Exterior 2x6'} · {len}
                </option>
              );
            })}
          </select>
        </label>

        {/* Top Condition Picker */}
        <label className="flex items-center gap-1">
          <span className="text-stone-500">Top Detail:</span>
          <select
            aria-label="Top of wall roof or parapet detail"
            data-testid="wall-section-top-select"
            value={topCondition}
            onChange={(e) => setTopCondition(e.target.value as 'auto' | 'parapet' | 'eave')}
            className={inputCls}
          >
            <option value="auto">
              Auto ({detail.hasParapet ? 'Parapet & Coping' : 'Sloped Eave & Rafter'})
            </option>
            <option value="parapet">Parapet Wall &amp; Metal Coping Cap</option>
            <option value="eave">Sloped Roof Eave, Rafter &amp; Gutter</option>
          </select>
        </label>

        {/* Checkboxes for Detail Overlays */}
        <div className="flex items-center gap-2.5 px-2 py-0.5 rounded border border-stone-300/70 dark:border-stone-800">
          <label className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={showCallouts}
              onChange={(e) => setShowCallouts(e.target.checked)}
              className="accent-amber-600"
            />
            <span>Callouts</span>
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={showDimensions}
              onChange={(e) => setShowDimensions(e.target.checked)}
              className="accent-amber-600"
            />
            <span>Dimensions</span>
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={showInsulation}
              onChange={(e) => setShowInsulation(e.target.checked)}
              className="accent-amber-600"
            />
            <span>Insulation</span>
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={showOpeningCut}
              onChange={(e) => setShowOpeningCut(e.target.checked)}
              className="accent-amber-600"
            />
            <span>Window Cut</span>
          </label>
        </div>

        {/* Direct BIM Actions */}
        <button
          type="button"
          data-testid="wall-section-add-floor2-btn"
          onClick={() => onAddUpperFloorSlab('level-2')}
          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
          title="Create a 2nd Floor Slab from the Floor 1 walls and connect it in section"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ 2nd Floor Slab</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="wall-section-connect-parapet-btn"
            onClick={() => {
              onConnectRoofToParapet(parapetInches);
              setTopCondition('parapet');
            }}
            className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
            title="Extend Floor 1 walls up through 2nd Floor & Roof with a Parapet and connect the Roof to Top of Parapet"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Connect Roof to Top of Parapet</span>
          </button>
          <select
            aria-label="Parapet height"
            value={parapetInches}
            onChange={(e) => setParapetInches(Number(e.target.value) || 36)}
            className={`${inputCls} w-20 font-mono`}
            title="Parapet Height above Roof"
          >
            <option value={24}>2&apos;-0&quot;</option>
            <option value={30}>2&apos;-6&quot;</option>
            <option value={36}>3&apos;-0&quot;</option>
            <option value={42}>3&apos;-6&quot;</option>
            <option value={48}>4&apos;-0&quot;</option>
          </select>
        </div>

        <button
          type="button"
          onClick={fit}
          className="px-2 py-1 rounded font-semibold border cursor-pointer flex items-center gap-1 border-stone-300 dark:border-stone-700 ml-auto"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Fit</span>
        </button>
      </div>

      {/* Main Content: SVG Drawing + Assembly & Elevation Inspector Sidebar */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <svg
          data-testid="wall-section-svg"
          className="flex-1 h-full select-none"
          aria-label="Detailed wall section drawing"
          onWheel={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const mx = e.clientX - r.left;
            const my = e.clientY - r.top;
            const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
            setView((v) => {
              const z = Math.max(0.25, Math.min(20, v.zoom * f));
              return {
                zoom: z,
                panX: mx - ((mx - v.panX) / v.zoom) * z,
                panY: my - ((my - v.panY) / v.zoom) * z,
              };
            });
          }}
          onPointerDown={(e) => {
            panRef.current = { x: e.clientX, y: e.clientY, px: view.panX, py: view.panY };
          }}
          onPointerMove={(e) => {
            const d = panRef.current;
            if (d) {
              setView((v) => ({
                ...v,
                panX: d.px + e.clientX - d.x,
                panY: d.py + e.clientY - d.y,
              }));
            }
          }}
          onPointerUp={() => {
            panRef.current = null;
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <g transform={`translate(${view.panX} ${view.panY}) scale(${view.zoom})`}>
            <PrimsWorld prims={detail.prims} zoom={view.zoom} />
          </g>
        </svg>

        {/* Right Assembly & Elevation Schedule Card */}
        <aside
          data-testid="wall-section-inspector"
          className={`w-72 border-l p-3 overflow-y-auto space-y-3 text-xs shrink-0 hidden lg:block ${
            darkMode
              ? 'bg-stone-900/95 border-stone-800 text-stone-200'
              : 'bg-stone-50/90 border-stone-200 text-stone-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Wall Assembly Layers
            </span>
            {onOpenWallTypeEditor && (
              <button
                type="button"
                onClick={() => onOpenWallTypeEditor(detail.wallType.id)}
                className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold cursor-pointer"
              >
                Edit Assembly…
              </button>
            )}
          </div>

          <div
            className={`p-2.5 rounded-lg border space-y-1.5 ${
              darkMode ? 'bg-stone-950 border-stone-800' : 'bg-white border-stone-200'
            }`}
          >
            <div className="font-semibold text-xs">{detail.wallType.name}</div>
            <div className="text-[10px] text-stone-500">Exterior → Interior Assembly</div>
            <div className="space-y-1 pt-1">
              {detail.layers.map((lyr, i) => (
                <div
                  key={lyr.id || i}
                  className="flex items-center justify-between gap-2 text-[11px] py-0.5 border-b border-stone-500/10 last:border-b-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-stone-500/40"
                      style={{ backgroundColor: lyr.color }}
                    />
                    <span className="truncate">{lyr.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-stone-500 shrink-0">
                    {formatLength(lyr.thickness, units)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Elevations & Parapet Schedule */}
          <div
            className={`p-2.5 rounded-lg border space-y-1.5 ${
              darkMode ? 'bg-stone-950 border-stone-800' : 'bg-white border-stone-200'
            }`}
          >
            <div className="font-bold uppercase tracking-wider text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <Building2 className="w-3 h-3" />
              Section Datum Elevations
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-stone-500">Top of Parapet</span>
              <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                {detail.hasParapet
                  ? formatLength(detail.topOfParapetElevation, units)
                  : 'N/A (Sloped Eave)'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-stone-500">Roof Plate Level</span>
              <span className="font-mono">{formatLength(detail.roofElevation, units)}</span>
            </div>
            {detail.secondFloorElevation !== null && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-stone-500">2nd Floor Slab</span>
                <span className="font-mono">
                  {formatLength(detail.secondFloorElevation, units)}{' '}
                  {detail.hasSecondFloorSlab ? '✓' : '(Framing)'}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-stone-500">1st Floor Slab</span>
              <span className="font-mono">{formatLength(detail.baseElevation, units)}</span>
            </div>
          </div>

          {/* Construction Callout Keynotes */}
          <div
            className={`p-2.5 rounded-lg border space-y-1.5 ${
              darkMode ? 'bg-stone-950 border-stone-800' : 'bg-white border-stone-200'
            }`}
          >
            <div className="font-bold uppercase tracking-wider text-[10px] text-amber-600 dark:text-amber-400">
              Section Keynotes ({detail.callouts.length})
            </div>
            <div className="space-y-1.5">
              {detail.callouts.map((co, idx) => (
                <div key={co.id} className="text-[11px] leading-snug">
                  <div className="font-semibold">
                    {idx + 1}. {co.title}
                  </div>
                  <div className="text-[10px] text-stone-500 dark:text-stone-400">
                    {co.subtitle}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
