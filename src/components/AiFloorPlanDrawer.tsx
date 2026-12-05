import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Move,
  Wand2,
  Loader2,
  Box,
  Columns2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import type { ArchModel, ViewMode } from '../types/model';
import {
  buildModelFromAiFloorPlan,
  type AiFloorPlanSpec,
  type BuiltAiFloorPlan,
} from '../engine/aiFloorPlanBuilder';

interface AiFloorPlanDrawerProps {
  open: boolean;
  onClose: () => void;
  model: ArchModel;
  onApplyModel: (nextModel: ArchModel, summaryLabel: string) => void;
  onSwitchView: (mode: ViewMode) => void;
  darkMode: boolean;
}

const PRESET_PROMPTS = [
  {
    label: '3-Bed Modern Ranch',
    style: 'Modern',
    sqFt: 1850,
    prompt:
      'Single-story 3-bedroom, 2-bath modern ranch with an open-concept living room, dining area, and island kitchen, primary suite on the east wing, two secondary bedrooms on the west wing, and a central entry hallway.',
  },
  {
    label: '2-Bed Timber Cabin',
    style: 'Cabin',
    sqFt: 1200,
    prompt:
      'Cozy 2-bedroom mountain cabin with a great room and stone fireplace, open kitchen and dining area, full bath, and covered front entry.',
  },
  {
    label: 'Studio ADU + Office',
    style: 'Minimalist',
    sqFt: 720,
    prompt:
      'Compact architectural backyard ADU with an open living/kitchen space, dedicated bedroom nook, bright home office, and full bathroom.',
  },
  {
    label: '4-Bed Home + Garage',
    style: 'Craftsman',
    sqFt: 2400,
    prompt:
      '4-bedroom family residence with attached 2-car garage on the west side, spacious living room, dining room, kitchen, primary suite with bath, three bedrooms, and shared hallway bath.',
  },
] as const;

const ARCH_STYLES = ['Modern', 'Craftsman', 'Cabin', 'Farmhouse', 'Minimalist', 'Mid-Century'] as const;

export const AiFloorPlanDrawer: React.FC<AiFloorPlanDrawerProps> = ({
  open,
  onClose,
  model,
  onApplyModel,
  onSwitchView,
  darkMode,
}) => {
  const [prompt, setPrompt] = useState(
    'Design a 3-bedroom, 2-bath modern home with an open living room, kitchen, dining area, and bright windows.'
  );
  const [style, setStyle] = useState<string>('Modern');
  const [targetSqFt, setTargetSqFt] = useState<number>(1600);
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>('replace');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    spec: AiFloorPlanSpec;
    stats: BuiltAiFloorPlan['stats'];
  } | null>(null);

  // Draggable floating tab position (null = anchored cleanly to top-right)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = rect.left;
    const origY = rect.top;

    const onMove = (ev: PointerEvent) => {
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - 120);
      setPos({
        x: Math.max(8, Math.min(maxX, origX + (ev.clientX - startX))),
        y: Math.max(8, Math.min(maxY, origY + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!open) return null;

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Describe the rooms and layout you want to generate.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/floorplan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          style,
          targetSqFt,
          units: model.settings.units,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Server error (${res.status})`);
      }
      const spec = data.plan as AiFloorPlanSpec;
      const built = buildModelFromAiFloorPlan(model, spec, {
        mode: applyMode,
        levelId: model.activeLevelId || 'level-1',
      });
      onApplyModel(built.nextModel, `AI Floor Plan: ${spec.projectName || 'Generated Plan'}`);
      setLastResult({ spec, stats: built.stats });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate floor plan. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const positionStyle: React.CSSProperties = pos
    ? { left: pos.x, top: pos.y }
    : { right: 16, top: 58 };

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-label="AI Floor Plan Architect"
      data-testid="ai-floorplan-drawer"
      style={positionStyle}
      className={`fixed z-50 w-[390px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-80px)] flex flex-col rounded-xl border shadow-2xl overflow-hidden ${
        darkMode
          ? 'bg-stone-900 border-stone-700 text-stone-100'
          : 'bg-white border-stone-300 text-stone-900'
      }`}
    >
      {/* Header with top-right Move drag handle and Close */}
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 border-b shrink-0 ${
          darkMode
            ? 'bg-stone-950 border-stone-800'
            : 'bg-stone-50 border-stone-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-tight truncate">
              AI Floor Plan Designer
            </h2>
            <p className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
              Describe rooms &amp; layout to build a live 2D/3D BIM plan
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {pos && (
            <button
              type="button"
              onClick={() => setPos(null)}
              title="Re-dock to top-right corner"
              aria-label="Re-dock AI Floor Plan panel"
              className={`p-1.5 rounded-md cursor-pointer ${
                darkMode
                  ? 'hover:bg-stone-800 text-stone-400 hover:text-stone-100'
                  : 'hover:bg-stone-200 text-stone-500 hover:text-stone-800'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onPointerDown={startDrag}
            data-testid="ai-floorplan-move-handle"
            title="Drag to move floating tab"
            aria-label="Drag to move AI Floor Plan tab"
            className={`p-1.5 rounded-md cursor-grab active:cursor-grabbing ${
              darkMode
                ? 'hover:bg-stone-800 text-stone-300'
                : 'hover:bg-stone-200 text-stone-600'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Floor Plan Designer"
            data-testid="ai-floorplan-close"
            className={`p-1.5 rounded-md cursor-pointer ${
              darkMode
                ? 'hover:bg-stone-800 text-stone-300'
                : 'hover:bg-stone-200 text-stone-600'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <form onSubmit={handleGenerate} className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        {/* Quick Architectural Presets */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Quick Architectural Briefs
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESET_PROMPTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPrompt(preset.prompt);
                  setStyle(preset.style);
                  setTargetSqFt(preset.sqFt);
                  setError(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-stone-950 border-stone-800 hover:border-amber-500 text-stone-200'
                    : 'bg-stone-50 border-stone-200 hover:border-amber-500 text-stone-800'
                }`}
              >
                <div className="font-semibold text-[11px] truncate">{preset.label}</div>
                <div className="text-[10px] text-stone-500">
                  {preset.style} · ~{preset.sqFt.toLocaleString()} sq ft
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Prompt Textarea */}
        <div className="space-y-1">
          <label
            htmlFor="ai-floorplan-prompt"
            className="text-[11px] font-semibold block"
          >
            Floor Plan Instructions
          </label>
          <textarea
            id="ai-floorplan-prompt"
            data-testid="ai-floorplan-prompt"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., 3-bedroom single-story house with an open kitchen/living area, home office, 2 bathrooms, and attached garage..."
            className={`w-full rounded-lg border p-2.5 text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-amber-500/50 ${
              darkMode
                ? 'bg-stone-950 border-stone-700 text-stone-100 placeholder:text-stone-500'
                : 'bg-white border-stone-300 text-stone-900 placeholder:text-stone-400'
            }`}
          />
        </div>

        {/* Style + Area Controls */}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold block">Architectural Style</span>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              aria-label="Architectural Style"
              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                darkMode
                  ? 'bg-stone-950 border-stone-700 text-stone-100'
                  : 'bg-white border-stone-300 text-stone-900'
              }`}
            >
              {ARCH_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold flex justify-between">
              <span>Target Area</span>
              <span className="font-mono text-amber-600 dark:text-amber-400">
                {targetSqFt.toLocaleString()} ft²
              </span>
            </span>
            <input
              type="range"
              min={500}
              max={3600}
              step={100}
              value={targetSqFt}
              onChange={(e) => setTargetSqFt(Number(e.target.value))}
              aria-label="Target Floor Area in Square Feet"
              className="w-full accent-amber-600 mt-1.5"
            />
          </label>
        </div>

        {/* Apply Mode */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-semibold">Placement</span>
          <div
            className={`inline-flex rounded-lg border p-0.5 ${
              darkMode
                ? 'bg-stone-950 border-stone-800'
                : 'bg-stone-100 border-stone-200'
            }`}
          >
            {(
              [
                ['replace', 'Replace Active Level'],
                ['append', 'Add Alongside'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setApplyMode(m)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  applyMode === m
                    ? 'bg-amber-600 text-white'
                    : darkMode
                    ? 'text-stone-300 hover:text-white'
                    : 'text-stone-700 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Submit CTA */}
        <button
          type="submit"
          disabled={loading}
          data-testid="ai-floorplan-generate-btn"
          className="w-full py-2.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:cursor-wait"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Designing Floor Plan &amp; 3D BIM…</span>
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              <span>Generate Floor Plan</span>
            </>
          )}
        </button>

        {/* Error Box */}
        {error && (
          <div
            role="alert"
            className={`p-2.5 rounded-lg border flex items-start gap-2 text-[11px] ${
              darkMode
                ? 'bg-rose-950 border-rose-800 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Result Summary Card */}
        {lastResult && !loading && (
          <div
            data-testid="ai-floorplan-result"
            className={`p-3 rounded-lg border space-y-2.5 ${
              darkMode
                ? 'bg-stone-950 border-emerald-800/70'
                : 'bg-emerald-50/80 border-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-bold text-xs truncate">
                  {lastResult.spec.projectName}
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-snug mt-0.5">
                  {lastResult.spec.summary}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
              <div
                className={`p-1.5 rounded border ${
                  darkMode
                    ? 'bg-stone-900 border-stone-800'
                    : 'bg-white border-emerald-200'
                }`}
              >
                <div className="font-bold text-xs">{lastResult.stats.rooms}</div>
                <div className="text-stone-500">Rooms</div>
              </div>
              <div
                className={`p-1.5 rounded border ${
                  darkMode
                    ? 'bg-stone-900 border-stone-800'
                    : 'bg-white border-emerald-200'
                }`}
              >
                <div className="font-bold text-xs">
                  {lastResult.stats.totalSqFt.toLocaleString()}
                </div>
                <div className="text-stone-500">Sq Ft</div>
              </div>
              <div
                className={`p-1.5 rounded border ${
                  darkMode
                    ? 'bg-stone-900 border-stone-800'
                    : 'bg-white border-emerald-200'
                }`}
              >
                <div className="font-bold text-xs">
                  {lastResult.stats.footprintWidthFt}×{lastResult.stats.footprintDepthFt}′
                </div>
                <div className="text-stone-500">Footprint</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onSwitchView('3d')}
                className={`flex-1 py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  darkMode
                    ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                    : 'bg-white border-stone-300 hover:bg-stone-100'
                }`}
              >
                <Box className="w-3.5 h-3.5 text-amber-600" />
                <span>Inspect 3D</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchView('split')}
                className={`flex-1 py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  darkMode
                    ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                    : 'bg-white border-stone-300 hover:bg-stone-100'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5 text-amber-600" />
                <span>Split 2D/3D</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </aside>
  );
};
