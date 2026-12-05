import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Link2, Maximize2, Plus, Scissors } from 'lucide-react';
import type { ArchModel, WallEntity } from '../types/model';
import { buildRoofPlanPrimitives, primitiveBounds } from '../engine/planPrimitives';
import { PrimsWorld, SCREEN_PX_PER_MM } from './PrimsWorld';

/** ROOF PLAN: every roof seen from above — shaded faces, ridges/hips/valleys, slope arrows, and accessible Floor 1 walls. */
export const RoofPlanView: React.FC<{
  model: ArchModel;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onAddUpperFloorSlab?: (levelId: string) => void;
  onConnectRoofToParapet?: (parapetHeightInches: number) => void;
  onOpenWallSection?: (wallId?: string) => void;
  darkMode: boolean;
}> = ({
  model,
  selectedIds,
  onSelectIds,
  onAddUpperFloorSlab,
  onConnectRoofToParapet,
  onOpenWallSection,
  darkMode,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ zoom: 1.5, panX: 200, panY: 150 });
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const zoomKey = Math.round(Math.log(view.zoom) * 8);
  const prims = useMemo(() => buildRoofPlanPrimitives(model, Math.exp(zoomKey / 8) / SCREEN_PX_PER_MM), [model, zoomKey]);
  const bounds = useMemo(() => primitiveBounds(prims), [prims]);
  const fit = () => {
    const el = wrapRef.current;
    if (!el || !bounds) return;
    const w = el.clientWidth || 1000;
    const h = el.clientHeight || 600;
    const z = Math.max(0.2, Math.min(10, Math.min((w - 120) / Math.max(1, bounds.maxX - bounds.minX), (h - 120) / Math.max(1, bounds.maxY - bounds.minY))));
    setView({ zoom: z, panX: w / 2 - ((bounds.minX + bounds.maxX) / 2) * z, panY: h / 2 - ((bounds.minY + bounds.maxY) / 2) * z });
  };
  useEffect(() => {
    requestAnimationFrame(fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const hasRoofs = model.entities.some((e) => e.type === 'roof');
  const floor1Walls = useMemo(
    () =>
      model.entities.filter(
        (e): e is WallEntity => e.type === 'wall' && (e.levelId || 'level-1') === 'level-1'
      ),
    [model.entities]
  );
  const selectedWallId = useMemo(
    () =>
      selectedIds.find((id) => model.entities.some((e) => e.id === id && e.type === 'wall')),
    [model.entities, selectedIds]
  );

  return (
    <div ref={wrapRef} className={`flex-1 h-full relative flex flex-col ${darkMode ? 'bg-stone-950' : 'bg-white'}`}>
      <div className={`flex items-center gap-2 px-3 py-1.5 border-b text-xs flex-wrap ${darkMode ? 'border-stone-800 bg-stone-900 text-stone-200' : 'border-stone-200 bg-stone-50 text-stone-800'}`}>
        <span className="font-bold uppercase tracking-wide">Roof Plan</span>
        <button type="button" onClick={fit} className="px-2 py-1 rounded text-xs font-semibold border cursor-pointer flex items-center gap-1 border-stone-300 dark:border-stone-700">
          <Maximize2 className="w-3.5 h-3.5" /> Fit
        </button>

        {floor1Walls.length > 0 && (
          <button
            type="button"
            data-testid="roofplan-select-f1-walls-btn"
            onClick={() => onSelectIds(floor1Walls.map((w) => w.id))}
            className={`px-2 py-1 rounded text-xs font-semibold border cursor-pointer flex items-center gap-1 ${
              darkMode
                ? 'border-stone-700 bg-stone-950 hover:border-amber-500 text-stone-200'
                : 'border-stone-300 bg-white hover:border-amber-600 text-stone-800'
            }`}
            title="Select all Floor 1 walls directly from the Roof Plan"
          >
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
            <span>Access Floor 1 Walls ({floor1Walls.length})</span>
          </button>
        )}

        {onAddUpperFloorSlab && (
          <button
            type="button"
            data-testid="roofplan-add-slab-btn"
            onClick={() => onAddUpperFloorSlab('level-roof')}
            className="px-2 py-1 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer flex items-center gap-1"
            title="Add a floor/roof slab at the Roof level using the accessible Floor 1 walls"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Roof / Floor Slab</span>
          </button>
        )}

        {onConnectRoofToParapet && (
          <button
            type="button"
            data-testid="roofplan-connect-parapet-btn"
            onClick={() => onConnectRoofToParapet(36)}
            className="px-2 py-1 rounded text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer flex items-center gap-1"
            title="Extend Floor 1 walls with a parapet and connect the roof to the top of parapet"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Connect Roof to Top of Parapet</span>
          </button>
        )}

        {onOpenWallSection && (
          <button
            type="button"
            data-testid="roofplan-open-wall-section-btn"
            onClick={() => onOpenWallSection(selectedWallId)}
            className={`px-2 py-1 rounded text-xs font-semibold border cursor-pointer flex items-center gap-1 ${
              darkMode
                ? 'border-amber-500/60 bg-amber-950/40 text-amber-300 hover:bg-amber-900/50'
                : 'border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
            title="Open Detailed Wall Section showing footing, floor slabs, wall layers, and roof/parapet connection"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Detailed Wall Section</span>
          </button>
        )}

        <span className="ml-auto text-stone-500">
          {hasRoofs
            ? 'Click any roof or Floor 1 wall to select & edit in Properties · wheel = zoom'
            : 'Click Floor 1 walls or Connect Roof to Top of Parapet to generate roof.'}
        </span>
      </div>
      <svg
        className="flex-1 w-full select-none"
        aria-label="Roof plan"
        onWheel={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const mx = e.clientX - r.left;
          const my = e.clientY - r.top;
          const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
          setView((v) => {
            const z = Math.max(0.15, Math.min(20, v.zoom * f));
            return { zoom: z, panX: mx - ((mx - v.panX) / v.zoom) * z, panY: my - ((my - v.panY) / v.zoom) * z };
          });
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) panRef.current = { x: e.clientX, y: e.clientY, px: view.panX, py: view.panY };
        }}
        onPointerMove={(e) => {
          const d = panRef.current;
          if (d) setView((v) => ({ ...v, panX: d.px + e.clientX - d.x, panY: d.py + e.clientY - d.y }));
        }}
        onPointerUp={() => (panRef.current = null)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if ((e.target as Element).tagName === 'svg') onSelectIds([]);
        }}
      >
        <g transform={`translate(${view.panX} ${view.panY}) scale(${view.zoom})`}>
          <PrimsWorld
            prims={prims}
            zoom={view.zoom}
            colorOverride={(p) => (p.id && selectedIds.includes(p.id) && p.k !== 'text' && !(p.k === 'poly' && p.fill && !p.stroke) ? '#d97706' : undefined)}
            onPrimClick={(id, e) => {
              e.stopPropagation();
              const ent = model.entities.find((x) => x.id === id);
              if (ent) {
                onSelectIds(e.shiftKey ? Array.from(new Set([...selectedIds, id])) : [id]);
              }
            }}
          />
        </g>
      </svg>
    </div>
  );
};
