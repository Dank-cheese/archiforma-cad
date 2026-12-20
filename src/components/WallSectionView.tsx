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

interface VerticalSlotItem {
  id: string;
  preferredY: number;
  height: number;
}

function wrapSvgText(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] =
          last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
        return lines;
      }
      cur = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
    }
  }
  if (cur && lines.length < maxLines) {
    lines.push(cur);
  }
  return lines.length > 0 ? lines : [''];
}

function layoutVerticalSlots(
  items: VerticalSlotItem[],
  minY: number,
  maxY: number,
  gap = 8
): Map<string, number> {
  const sorted = [...items].sort((a, b) => a.preferredY - b.preferredY);
  const placed: Array<VerticalSlotItem & { y: number }> = [];

  for (const item of sorted) {
    const half = item.height / 2;
    let y = Math.max(minY + half, Math.min(maxY - half, item.preferredY));
    if (placed.length > 0) {
      const prev = placed[placed.length - 1];
      const minAllowed = prev.y + prev.height / 2 + gap + half;
      if (y < minAllowed) y = minAllowed;
    }
    placed.push({ ...item, y });
  }

  // Push upward if bottom item exceeds maxY
  for (let i = placed.length - 1; i >= 0; i--) {
    const half = placed[i].height / 2;
    const limit =
      i === placed.length - 1
        ? maxY - half
        : placed[i + 1].y - placed[i + 1].height / 2 - gap - half;
    if (placed[i].y > limit) {
      placed[i].y = Math.max(minY + half, limit);
    }
  }

  const out = new Map<string, number>();
  for (const p of placed) out.set(p.id, Math.round(p.y));
  return out;
}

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
  const svgRef = useRef<SVGSVGElement>(null);
  const [svgSize, setSvgSize] = useState({ width: 780, height: 540 });
  const [view, setView] = useState({ zoom: 1.65, panX: 380, panY: 460 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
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
        includeWorldText: false,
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

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 80 && r.height > 80) {
        setSvgSize((prev) =>
          Math.abs(prev.width - Math.round(r.width)) > 1 ||
          Math.abs(prev.height - Math.round(r.height)) > 1
            ? { width: Math.round(r.width), height: Math.round(r.height) }
            : prev
        );
      }
    };
    sync();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const leftRailW = showCallouts
    ? Math.min(206, Math.max(140, Math.floor(svgSize.width * 0.26)))
    : showDimensions
    ? 72
    : 16;
  const rightRailW = Math.min(214, Math.max(148, Math.floor(svgSize.width * 0.27)));

  const fit = () => {
    const svgEl = svgRef.current;
    const rect = svgEl?.getBoundingClientRect();
    const w = Math.max(360, rect?.width || svgSize.width || 780);
    const h = Math.max(300, rect?.height || svgSize.height || 540);
    const b = detail.geometryBounds;
    const centerLeft = leftRailW + 18;
    const centerRight = w - rightRailW - 18;
    const usableW = Math.max(180, centerRight - centerLeft);
    const usableH = Math.max(200, h - 76);
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanY = Math.max(1, b.maxY - b.minY);
    const z = Math.max(0.45, Math.min(6, Math.min(usableW / spanX, usableH / spanY)));
    const centerX = (centerLeft + centerRight) / 2;
    const centerY = (h - 34) / 2;
    setView({
      zoom: z,
      panX: centerX - ((b.minX + b.maxX) / 2) * z,
      panY: centerY - ((b.minY + b.maxY) / 2) * z,
    });
  };

  useEffect(() => {
    requestAnimationFrame(fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.wall.id, topCondition, svgSize.width > 0 && svgSize.height > 0]);

  const focusDetailAt = (worldX: number, worldY: number) => {
    const centerX = (leftRailW + (svgSize.width - rightRailW)) / 2;
    const centerY = (svgSize.height - 34) / 2;
    setView((v) => {
      const nextZoom = Math.max(v.zoom, 2.4);
      return {
        zoom: nextZoom,
        panX: centerX - worldX * nextZoom,
        panY: centerY - worldY * nextZoom,
      };
    });
  };

  // Fixed screen-space layout for all text annotations (completely independent of view.zoom / pan!)
  const staticLayout = useMemo(() => {
    const w = svgSize.width;
    const h = svgSize.height;
    const topPad = 24;
    const botPad = h - 48;
    const gb = detail.geometryBounds;
    const worldSpanY = Math.max(1, gb.maxY - gb.minY);
    const zToStaticY = (z: number) => {
      const worldY = -z;
      const frac = Math.max(0, Math.min(1, (worldY - gb.minY) / worldSpanY));
      return topPad + frac * Math.max(80, botPad - topPad);
    };

    const leftCardW = Math.max(124, leftRailW - 22);
    const leftChars = Math.max(20, Math.floor((leftCardW - 14) / 5.5));
    const leftCalloutsRaw = showCallouts
      ? detail.callouts
          .filter((c) => c.side === 'left')
          .map((c) => {
            const titleLines = wrapSvgText(c.title, Math.max(18, Math.floor((leftCardW - 14) / 6.1)), 2);
            const subLines = wrapSvgText(c.subtitle, leftChars, 2);
            const boxH = 10 + titleLines.length * 12 + subLines.length * 11;
            return { ...c, titleLines, subLines, boxH, preferredY: zToStaticY(c.z) };
          })
      : [];
    const leftSlotMap = layoutVerticalSlots(
      leftCalloutsRaw.map((c) => ({ id: c.id, preferredY: c.preferredY, height: c.boxH })),
      topPad,
      botPad,
      8
    );

    const rightCardW = Math.max(132, rightRailW - 22);
    const rightChars = Math.max(20, Math.floor((rightCardW - 14) / 5.5));

    type RightEntry =
      | {
          kind: 'datum';
          id: string;
          z: number;
          name: string;
          elevationText: string;
          datumRightX: number;
          boxH: number;
          preferredY: number;
        }
      | {
          kind: 'callout';
          id: string;
          z: number;
          targetX: number;
          titleLines: string[];
          subLines: string[];
          boxH: number;
          preferredY: number;
        };

    const rightEntries: RightEntry[] = [
      ...detail.datumLevels.map((dl) => ({
        kind: 'datum' as const,
        id: dl.id,
        z: dl.z,
        name: dl.name.toUpperCase(),
        elevationText: dl.elevationText,
        datumRightX: dl.datumRightX,
        boxH: 30,
        preferredY: zToStaticY(dl.z),
      })),
      ...(showCallouts
        ? detail.callouts
            .filter((c) => c.side === 'right')
            .map((c) => {
              const titleLines = wrapSvgText(
                c.title,
                Math.max(18, Math.floor((rightCardW - 14) / 6.1)),
                2
              );
              const subLines = wrapSvgText(c.subtitle, rightChars, 2);
              const boxH = 10 + titleLines.length * 12 + subLines.length * 11;
              return {
                kind: 'callout' as const,
                id: c.id,
                z: c.z,
                targetX: c.targetX,
                titleLines,
                subLines,
                boxH,
                preferredY: zToStaticY(c.z),
              };
            })
        : []),
    ];

    const rightSlotMap = layoutVerticalSlots(
      rightEntries.map((e) => ({ id: e.id, preferredY: e.preferredY, height: e.boxH })),
      topPad,
      botPad,
      7
    );

    const dimEntries = showDimensions
      ? detail.dimensionSpans.map((d) => ({
          ...d,
          midZ: (d.z0 + d.z1) / 2,
          preferredY: zToStaticY((d.z0 + d.z1) / 2),
          boxH: 20,
        }))
      : [];
    const dimSlotMap = layoutVerticalSlots(
      dimEntries.map((d) => ({ id: d.id, preferredY: d.preferredY, height: d.boxH })),
      topPad,
      botPad,
      6
    );

    return {
      w,
      h,
      leftCardX: 12,
      leftCardW,
      rightCardX: w - rightCardW - 12,
      rightCardW,
      dimChipX: showCallouts ? 12 + leftCardW + 10 : 14,
      leftCallouts: leftCalloutsRaw.map((c) => ({ ...c, y: leftSlotMap.get(c.id) ?? c.preferredY })),
      rightEntries: rightEntries.map((e) => ({ ...e, y: rightSlotMap.get(e.id) ?? e.preferredY })),
      dimEntries: dimEntries.map((d) => ({ ...d, y: dimSlotMap.get(d.id) ?? d.preferredY })),
    };
  }, [detail, svgSize.width, svgSize.height, leftRailW, rightRailW, showCallouts, showDimensions]);

  const barCls = darkMode
    ? 'border-stone-800 bg-stone-900 text-stone-100'
    : 'border-stone-200 bg-stone-50 text-stone-800';
  const inputCls = `px-2 py-1 rounded border text-xs ${
    darkMode
      ? 'bg-stone-950 border-stone-700 text-stone-100'
      : 'bg-white border-stone-300 text-stone-900'
  }`;

  const cardFill = darkMode ? 'rgba(28, 25, 23, 0.90)' : 'rgba(255, 255, 255, 0.92)';
  const cardStroke = darkMode ? '#44403c' : '#d6d3d1';
  const titleInk = darkMode ? '#f5f5f4' : '#1c1917';
  const subInk = darkMode ? '#a8a29e' : '#57534e';
  const datumInk = darkMode ? '#93c5fd' : '#1e3a8a';
  const datumBorder = darkMode ? '#3b82f6' : '#1e3a8a';
  const leaderStroke = darkMode ? '#a8a29e' : '#57534e';

  const toScreen = (wx: number, wy: number) => ({
    x: wx * view.zoom + view.panX,
    y: wy * view.zoom + view.panY,
  });
  const isOnScreen = (sx: number, sy: number) =>
    sx >= -20 && sx <= svgSize.width + 20 && sy >= -20 && sy <= svgSize.height + 20;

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
          ref={svgRef}
          data-testid="wall-section-svg"
          className="flex-1 h-full select-none cursor-grab active:cursor-grabbing"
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
            if ((e.target as Element)?.closest('[data-annotation-card="true"]')) return;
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
          onPointerLeave={() => {
            panRef.current = null;
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Layer 1: Zoomable & Pannable Architectural Section Geometry */}
          <g
            data-testid="wall-section-geometry"
            transform={`translate(${view.panX} ${view.panY}) scale(${view.zoom})`}
          >
            <PrimsWorld prims={detail.prims} zoom={view.zoom} />
          </g>

          {/* Layer 2: Dynamic Leader Lines (connect stationary labels to live zoomed geometry points) */}
          <g data-testid="wall-section-leaders" pointerEvents="none">
            {staticLayout.leftCallouts.map((c) => {
              const target = toScreen(c.targetX, -c.z);
              if (!isOnScreen(target.x, target.y)) return null;
              const startX = staticLayout.leftCardX + staticLayout.leftCardW;
              const startY = c.y;
              const elbowX = startX + 12;
              const active = hoveredId === c.id;
              return (
                <g key={`ldr-${c.id}`}>
                  <polyline
                    points={`${startX},${startY} ${elbowX},${startY} ${target.x},${target.y}`}
                    fill="none"
                    stroke={active ? '#d97706' : leaderStroke}
                    strokeWidth={active ? 1.6 : 1}
                    strokeOpacity={active ? 0.95 : 0.65}
                  />
                  <circle
                    cx={target.x}
                    cy={target.y}
                    r={active ? 4 : 3}
                    fill="#d97706"
                    stroke={darkMode ? '#0c0a09' : '#ffffff'}
                    strokeWidth={1}
                  />
                </g>
              );
            })}

            {staticLayout.rightEntries.map((entry) => {
              const isDatum = entry.kind === 'datum';
              const target = toScreen(
                isDatum ? entry.datumRightX : entry.targetX,
                -entry.z
              );
              if (!isOnScreen(target.x, target.y)) return null;
              const startX = staticLayout.rightCardX;
              const startY = entry.y;
              const elbowX = startX - 12;
              const active = hoveredId === entry.id;
              return (
                <g key={`ldr-${entry.id}`}>
                  <polyline
                    points={`${startX},${startY} ${elbowX},${startY} ${target.x},${target.y}`}
                    fill="none"
                    stroke={active ? '#d97706' : isDatum ? datumBorder : leaderStroke}
                    strokeWidth={active ? 1.6 : 1}
                    strokeDasharray={isDatum ? '4 2.5' : undefined}
                    strokeOpacity={active ? 0.95 : isDatum ? 0.72 : 0.65}
                  />
                  <circle
                    cx={target.x}
                    cy={target.y}
                    r={active ? 4 : isDatum ? 3.2 : 3}
                    fill={isDatum ? (darkMode ? '#1e3a8a' : '#ffffff') : '#d97706'}
                    stroke={isDatum ? datumBorder : darkMode ? '#0c0a09' : '#ffffff'}
                    strokeWidth={isDatum ? 1.4 : 1}
                  />
                </g>
              );
            })}

            {staticLayout.dimEntries.map((d) => {
              const target = toScreen(d.dimX, -d.midZ);
              if (!isOnScreen(target.x, target.y)) return null;
              const startX = staticLayout.dimChipX + 44;
              const startY = d.y;
              return (
                <g key={`ldr-${d.id}`}>
                  <line
                    x1={startX}
                    y1={startY}
                    x2={target.x}
                    y2={target.y}
                    stroke={leaderStroke}
                    strokeWidth={0.9}
                    strokeDasharray="2.5 2"
                    strokeOpacity={0.5}
                  />
                  <circle cx={target.x} cy={target.y} r={2.2} fill={leaderStroke} opacity={0.7} />
                </g>
              );
            })}
          </g>

          {/* Layer 3: Stationary Screen-Space Text Annotations (never zoom or drift out of place) */}
          <g data-testid="wall-section-annotations">
            {/* Left Callout Cards */}
            {staticLayout.leftCallouts.map((c) => {
              const target = toScreen(c.targetX, -c.z);
              const visible = isOnScreen(target.x, target.y);
              const active = hoveredId === c.id;
              const topY = c.y - c.boxH / 2;
              return (
                <g
                  key={c.id}
                  data-annotation-card="true"
                  opacity={visible || active ? 1 : 0.48}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(c.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => focusDetailAt(c.targetX, -c.z)}
                >
                  <rect
                    x={staticLayout.leftCardX}
                    y={topY}
                    width={staticLayout.leftCardW}
                    height={c.boxH}
                    rx={4}
                    fill={cardFill}
                    stroke={active ? '#d97706' : cardStroke}
                    strokeWidth={active ? 1.4 : 0.9}
                  />
                  {c.titleLines.map((line, li) => (
                    <text
                      key={`t-${li}`}
                      x={staticLayout.leftCardX + 7}
                      y={topY + 11 + li * 12}
                      fontSize={9.5}
                      fontFamily="Helvetica, Arial, sans-serif"
                      fontWeight="bold"
                      fill={titleInk}
                    >
                      {line}
                    </text>
                  ))}
                  {c.subLines.map((line, li) => (
                    <text
                      key={`s-${li}`}
                      x={staticLayout.leftCardX + 7}
                      y={topY + 11 + c.titleLines.length * 12 + li * 11}
                      fontSize={8.5}
                      fontFamily="Helvetica, Arial, sans-serif"
                      fill={subInk}
                    >
                      {line}
                    </text>
                  ))}
                </g>
              );
            })}

            {/* Vertical Dimension Height Pills (Stationary) */}
            {staticLayout.dimEntries.map((d) => {
              const target = toScreen(d.dimX, -d.midZ);
              const visible = isOnScreen(target.x, target.y);
              const topY = d.y - d.boxH / 2;
              return (
                <g
                  key={d.id}
                  data-annotation-card="true"
                  opacity={visible ? 1 : 0.45}
                  className="cursor-pointer"
                  onClick={() => focusDetailAt(d.dimX, -d.midZ)}
                >
                  <rect
                    x={staticLayout.dimChipX}
                    y={topY}
                    width={44}
                    height={d.boxH}
                    rx={3}
                    fill={cardFill}
                    stroke={cardStroke}
                    strokeWidth={0.9}
                  />
                  <text
                    x={staticLayout.dimChipX + 22}
                    y={d.y + 3.5}
                    fontSize={9.5}
                    fontFamily="Helvetica, Arial, sans-serif"
                    fontWeight="bold"
                    textAnchor="middle"
                    fill={titleInk}
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}

            {/* Right Column: Level Datum Badges + Right Callout Cards (Zero Overlap) */}
            {staticLayout.rightEntries.map((entry) => {
              const isDatum = entry.kind === 'datum';
              const target = toScreen(
                isDatum ? entry.datumRightX : entry.targetX,
                -entry.z
              );
              const visible = isOnScreen(target.x, target.y);
              const active = hoveredId === entry.id;
              const topY = entry.y - entry.boxH / 2;

              if (entry.kind === 'datum') {
                return (
                  <g
                    key={entry.id}
                    data-annotation-card="true"
                    opacity={visible || active ? 1 : 0.5}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredId(entry.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => focusDetailAt(entry.datumRightX * 0.3, -entry.z)}
                  >
                    <rect
                      x={staticLayout.rightCardX}
                      y={topY}
                      width={staticLayout.rightCardW}
                      height={entry.boxH}
                      rx={4}
                      fill={cardFill}
                      stroke={active ? '#d97706' : datumBorder}
                      strokeWidth={active ? 1.4 : 1}
                    />
                    <circle
                      cx={staticLayout.rightCardX + 12}
                      cy={entry.y}
                      r={5}
                      fill="none"
                      stroke={datumBorder}
                      strokeWidth={1.3}
                    />
                    <line
                      x1={staticLayout.rightCardX + 7}
                      y1={entry.y}
                      x2={staticLayout.rightCardX + 17}
                      y2={entry.y}
                      stroke={datumBorder}
                      strokeWidth={1.1}
                    />
                    <text
                      x={staticLayout.rightCardX + 23}
                      y={topY + 12}
                      fontSize={9.5}
                      fontFamily="Helvetica, Arial, sans-serif"
                      fontWeight="bold"
                      fill={datumInk}
                    >
                      {entry.name}
                    </text>
                    <text
                      x={staticLayout.rightCardX + 23}
                      y={topY + 23.5}
                      fontSize={8.5}
                      fontFamily="monospace"
                      fill={datumInk}
                    >
                      {entry.elevationText}
                    </text>
                  </g>
                );
              }

              return (
                <g
                  key={entry.id}
                  data-annotation-card="true"
                  opacity={visible || active ? 1 : 0.48}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(entry.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => focusDetailAt(entry.targetX, -entry.z)}
                >
                  <rect
                    x={staticLayout.rightCardX}
                    y={topY}
                    width={staticLayout.rightCardW}
                    height={entry.boxH}
                    rx={4}
                    fill={cardFill}
                    stroke={active ? '#d97706' : cardStroke}
                    strokeWidth={active ? 1.4 : 0.9}
                  />
                  {entry.titleLines.map((line, li) => (
                    <text
                      key={`t-${li}`}
                      x={staticLayout.rightCardX + 7}
                      y={topY + 11 + li * 12}
                      fontSize={9.5}
                      fontFamily="Helvetica, Arial, sans-serif"
                      fontWeight="bold"
                      fill={titleInk}
                    >
                      {line}
                    </text>
                  ))}
                  {entry.subLines.map((line, li) => (
                    <text
                      key={`s-${li}`}
                      x={staticLayout.rightCardX + 7}
                      y={topY + 11 + entry.titleLines.length * 12 + li * 11}
                      fontSize={8.5}
                      fontFamily="Helvetica, Arial, sans-serif"
                      fill={subInk}
                    >
                      {line}
                    </text>
                  ))}
                </g>
              );
            })}

            {/* Fixed Bottom Section Title Banner */}
            <g data-annotation-card="true">
              <rect
                x={Math.max(12, staticLayout.w / 2 - 210)}
                y={staticLayout.h - 32}
                width={Math.min(staticLayout.w - 24, 420)}
                height={22}
                rx={4}
                fill={cardFill}
                stroke={cardStroke}
                strokeWidth={0.9}
              />
              <text
                x={staticLayout.w / 2}
                y={staticLayout.h - 17.5}
                fontSize={11}
                fontFamily="Helvetica, Arial, sans-serif"
                fontWeight="bold"
                textAnchor="middle"
                fill={titleInk}
              >
                {detail.titleText}
              </text>
            </g>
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
