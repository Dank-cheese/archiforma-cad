import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Move,
  Wand2,
  Loader2,
  Box,
  Columns2,
  Layers,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Trash2,
  LayoutGrid,
  Map as MapIcon,
  SquareDashed,
  Plus,
} from 'lucide-react';
import type { ArchModel, CustomBimCategory, ViewMode } from '../types/model';
import {
  buildModelFromAiFloorPlan,
  type AiFloorPlanSpec,
  type BuiltAiFloorPlan,
} from '../engine/aiFloorPlanBuilder';
import {
  buildCustomBimEntity,
  type AiCustomBimSpec,
  type BuiltCustomBim,
} from '../engine/customBimBuilder';
import {
  listAvailableWorkPlanes,
  resolveActiveWorkPlane,
} from '../engine/refPlanes';
import {
  isKnownStaticOnlyHost,
  isStaticHostApiResponse,
  synthesizeLocalCustomBim,
  synthesizeLocalFloorPlan,
} from '../engine/localAiFallback';
import { formatLength } from '../engine/geometry';

const AI_API_BASE = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_AI_API_BASE_URL || ''
).replace(/\/$/, '');

type AiHelperTab = 'floorplan' | 'custom-bim';

interface AiFloorPlanDrawerProps {
  open: boolean;
  onClose: () => void;
  model: ArchModel;
  onApplyModel: (
    nextModel: ArchModel,
    summaryLabel: string,
    selectIds?: string[]
  ) => void;
  onSwitchView: (mode: ViewMode) => void;
  onOpenPlanesModal?: () => void;
  darkMode: boolean;
}

const MAX_PROMPT_CHARS = 12000;

const PRESET_PROMPTS = [
  {
    label: 'Workshop + Office (CMU)',
    style: 'Industrial',
    sqFt: 1200,
    prompt:
      'Design a workshop with an office. The office should have windows facing the lot, and the workshop should have 1 large 16\' garage door or 2 separate 9\'-wide garage doors. The walls should have plenty of cabinets for storage, and there should be a generic 6" wall separating the two rooms. The walls should be CMU brick with metal studs, and the roof should be corrugated metal sheets.',
  },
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
    label: '4-Bed Home + Garage',
    style: 'Craftsman',
    sqFt: 2400,
    prompt:
      '4-bedroom family residence with attached 2-car garage on the west side, spacious living room, dining room, kitchen, primary suite with bath, three bedrooms, and shared hallway bath.',
  },
] as const;

const CUSTOM_BIM_PRESETS: Array<{
  label: string;
  tag: string;
  category: CustomBimCategory | 'auto';
  placement: 'auto' | 'center' | 'exterior' | 'rooftop';
  prompt: string;
}> = [
  {
    label: 'Timber Shade Pergola',
    tag: 'Architecture · Exterior',
    category: 'architecture',
    placement: 'exterior',
    prompt:
      "Modern architectural cedar timber pergola (14' wide × 10' deep × 9' tall) with four dark bronze steel anchor post bases, sturdy 6x6 cedar posts, double perimeter carrier beams, evenly spaced slatted shade rafters, and decorative diagonal knee braces.",
  },
  {
    label: 'Rooftop HVAC Unit',
    tag: 'MEP · Rooftop',
    category: 'mep',
    placement: 'rooftop',
    prompt:
      "Commercial packaged rooftop HVAC unit (8' long × 5' deep × 4.5' tall) sitting on a steel roof curb, with galvanized sheet metal enclosure, dark louvered intake vents, two top cylindrical condenser fan shrouds with dark fan blades, and side electrical disconnect box.",
  },
  {
    label: 'Waterfall Reception Desk',
    tag: 'Furniture · Interior',
    category: 'furniture',
    placement: 'center',
    prompt:
      "Architectural commercial reception desk (9' wide × 3' deep × 3.5' tall) with warm walnut fluted vertical wood slats on the front facade, white stone waterfall countertop, recessed matte black toe kick, brushed brass inlay strip, and frosted glass transaction counter.",
  },
  {
    label: 'Steel & Glass Canopy',
    tag: 'Architecture · Entry',
    category: 'architecture',
    placement: 'exterior',
    prompt:
      "Cantilevered commercial entry canopy (12' wide × 5' deep × 9' tall) supported by dark charcoal structural steel columns and tapered outrigger beams, stainless steel overhead tension tie rods, and tinted laminated architectural glass roof panels.",
  },
];

const ARCH_STYLES = [
  'Industrial',
  'Commercial',
  'Modern',
  'Craftsman',
  'Cabin',
  'Farmhouse',
  'Minimalist',
  'Mid-Century',
] as const;

const BIM_CATEGORY_OPTIONS: Array<{ value: CustomBimCategory | 'auto'; label: string }> = [
  { value: 'auto', label: 'Auto (AI chooses)' },
  { value: 'architecture', label: 'Architecture' },
  { value: 'structure', label: 'Structure' },
  { value: 'mep', label: 'MEP / Mechanical' },
  { value: 'furniture', label: 'Furniture / Millwork' },
  { value: 'site', label: 'Site / Landscape' },
  { value: 'equipment', label: 'Equipment' },
];

const BIM_PLACEMENT_OPTIONS: Array<{
  value: 'auto' | 'center' | 'exterior' | 'rooftop';
  label: string;
}> = [
  { value: 'auto', label: 'Auto (AI chooses)' },
  { value: 'center', label: 'Interior / Center' },
  { value: 'exterior', label: 'Exterior / Adjacent' },
  { value: 'rooftop', label: 'Rooftop Elevation' },
];

function formatInchesShort(inches: number): string {
  const rounded = Math.round(inches);
  if (rounded >= 24 && rounded % 12 === 0) return `${rounded / 12}′`;
  if (rounded >= 24) {
    const ft = Math.floor(rounded / 12);
    const rem = rounded % 12;
    return `${ft}′-${rem}″`;
  }
  return `${rounded}″`;
}

export const AiFloorPlanDrawer: React.FC<AiFloorPlanDrawerProps> = ({
  open,
  onClose,
  model,
  onApplyModel,
  onSwitchView,
  onOpenPlanesModal,
  darkMode,
}) => {
  const [activeTab, setActiveTab] = useState<AiHelperTab>('floorplan');

  // Floor Plan mode state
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

  // Custom 3D BIM mode state
  const [bimPrompt, setBimPrompt] = useState(CUSTOM_BIM_PRESETS[0].prompt);
  const [bimCategory, setBimCategory] = useState<CustomBimCategory | 'auto'>('auto');
  const [bimPlacement, setBimPlacement] = useState<'auto' | 'center' | 'exterior' | 'rooftop'>('auto');
  const [bimWorkPlaneId, setBimWorkPlaneId] = useState<string>(
    model.activeWorkPlaneId || 'wp-level'
  );
  const [autoSwitch3D, setAutoSwitch3D] = useState(true);
  const [bimLoading, setBimLoading] = useState(false);
  const [bimError, setBimError] = useState<string | null>(null);
  const [lastBimResult, setLastBimResult] = useState<{
    spec: AiCustomBimSpec;
    stats: BuiltCustomBim['stats'];
    levelName: string;
  } | null>(null);

  useEffect(() => {
    setBimWorkPlaneId(model.activeWorkPlaneId || 'wp-level');
  }, [model.activeWorkPlaneId]);

  // Draggable floating tab position (null = anchored cleanly to top-right)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef(model);
  modelRef.current = model;

  const activeLevelName =
    model.levels?.find((l) => l.id === (model.activeLevelId || 'level-1'))?.name || 'Level 1';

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

  const handleGenerateFloorPlan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Describe the rooms, materials, openings, and layout you want to generate.');
      return;
    }
    if (trimmed.length > MAX_PROMPT_CHARS) {
      setError(`Brief exceeds ${MAX_PROMPT_CHARS.toLocaleString()} characters.`);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      let spec: AiFloorPlanSpec | null = null;
      let res: Response | null = null;
      if (!AI_API_BASE && isKnownStaticOnlyHost()) {
        spec = synthesizeLocalFloorPlan(trimmed, style, targetSqFt);
      } else {
        try {
          res = await fetch(`${AI_API_BASE}/api/ai/floorplan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: trimmed,
              style,
              targetSqFt,
              units: model.settings.units,
            }),
          });
        } catch {
          spec = synthesizeLocalFloorPlan(trimmed, style, targetSqFt);
        }
      }

      if (!spec && res) {
        const contentType = res.headers.get('content-type');
        if (isStaticHostApiResponse(res.status, contentType)) {
          spec = synthesizeLocalFloorPlan(trimmed, style, targetSqFt);
        } else {
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            throw new Error(data?.error || `Server error (${res.status})`);
          }
          if (!data?.plan) {
            spec = synthesizeLocalFloorPlan(trimmed, style, targetSqFt);
          } else {
            spec = data.plan as AiFloorPlanSpec;
          }
        }
      }

      if (!spec) {
        spec = synthesizeLocalFloorPlan(trimmed, style, targetSqFt);
      }

      const latestModel = modelRef.current;
      const targetLevelId = latestModel.activeLevelId || 'level-1';
      const built = buildModelFromAiFloorPlan(latestModel, spec, {
        mode: applyMode,
        levelId: targetLevelId,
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

  const handleGenerateCustomBim = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = bimPrompt.trim();
    if (!trimmed) {
      setBimError('Describe the custom 3D BIM object, dimensions, and materials you want to build.');
      return;
    }
    if (trimmed.length > MAX_PROMPT_CHARS) {
      setBimError(`Brief exceeds ${MAX_PROMPT_CHARS.toLocaleString()} characters.`);
      return;
    }

    setBimLoading(true);
    setBimError(null);
    try {
      let spec: AiCustomBimSpec | null = null;
      let res: Response | null = null;
      const categoryHint = bimCategory === 'auto' ? undefined : bimCategory;
      if (!AI_API_BASE && isKnownStaticOnlyHost()) {
        spec = synthesizeLocalCustomBim(trimmed, categoryHint);
      } else {
        try {
          res = await fetch(`${AI_API_BASE}/api/ai/custom-bim`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: trimmed,
              categoryHint,
              units: model.settings.units,
            }),
          });
        } catch {
          spec = synthesizeLocalCustomBim(trimmed, categoryHint);
        }
      }

      if (!spec && res) {
        const contentType = res.headers.get('content-type');
        if (isStaticHostApiResponse(res.status, contentType)) {
          spec = synthesizeLocalCustomBim(trimmed, categoryHint);
        } else {
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            throw new Error(data?.error || `Server error (${res.status})`);
          }
          if (!data?.bim) {
            spec = synthesizeLocalCustomBim(trimmed, categoryHint);
          } else {
            spec = data.bim as AiCustomBimSpec;
          }
        }
      }

      if (!spec) {
        spec = synthesizeLocalCustomBim(trimmed, categoryHint);
      }

      if (bimCategory !== 'auto') {
        spec.category = bimCategory;
      }
      if (bimPlacement !== 'auto') {
        spec.placementHint = bimPlacement;
      }

      const latestModel = modelRef.current;
      const targetLevelId = latestModel.activeLevelId || 'level-1';
      const resolvedPlane = resolveActiveWorkPlane(latestModel, bimWorkPlaneId);
      const levelName = !resolvedPlane.isDefaultLevel
        ? resolvedPlane.name
        : latestModel.levels?.find((l) => l.id === targetLevelId)?.name || 'Level 1';
      const built = buildCustomBimEntity(latestModel, spec, {
        levelId: targetLevelId,
        workPlaneId: bimWorkPlaneId,
      });
      onApplyModel(
        built.nextModel,
        `AI Custom 3D BIM: ${built.entity.name || 'Custom BIM'}`,
        [built.entity.id]
      );
      setLastBimResult({ spec, stats: built.stats, levelName });
      if (autoSwitch3D) {
        onSwitchView('3d');
      }
    } catch (err) {
      setBimError(
        err instanceof Error ? err.message : 'Unable to generate custom 3D BIM object. Please try again.'
      );
    } finally {
      setBimLoading(false);
    }
  };

  const positionStyle: React.CSSProperties = pos
    ? { left: pos.x, top: pos.y }
    : { right: 16, top: 58 };

  const charCount = prompt.length;
  const bimCharCount = bimPrompt.length;

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-label="AI Helper"
      data-testid="ai-floorplan-drawer"
      style={positionStyle}
      className={`fixed z-50 w-[440px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-80px)] flex flex-col rounded-xl border shadow-2xl overflow-hidden ${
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
              AI Helper
            </h2>
            <p className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
              Generate floor plans or create custom 3D BIM components
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {pos && (
            <button
              type="button"
              onClick={() => setPos(null)}
              title="Re-dock to top-right corner"
              aria-label="Re-dock AI Helper panel"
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
            title="Drag to move floating panel"
            aria-label="Drag to move AI Helper panel"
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
            aria-label="Close AI Helper"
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

      {/* Mode Tabs: Floor Plan vs. Custom 3D BIM */}
      <div
        className={`grid grid-cols-2 gap-1 p-2 border-b shrink-0 ${
          darkMode
            ? 'bg-stone-950/70 border-stone-800'
            : 'bg-stone-100/80 border-stone-200'
        }`}
      >
        <button
          type="button"
          data-testid="ai-helper-tab-floorplan"
          onClick={() => setActiveTab('floorplan')}
          className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === 'floorplan'
              ? 'bg-amber-600 text-white shadow-xs'
              : darkMode
              ? 'text-stone-300 hover:bg-stone-800'
              : 'text-stone-700 hover:bg-white'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Floor Plan</span>
        </button>
        <button
          type="button"
          data-testid="ai-helper-tab-custom-bim"
          onClick={() => setActiveTab('custom-bim')}
          className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === 'custom-bim'
              ? 'bg-amber-600 text-white shadow-xs'
              : darkMode
              ? 'text-stone-300 hover:bg-stone-800'
              : 'text-stone-700 hover:bg-white'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>Custom 3D BIM</span>
        </button>
      </div>

      {/* TAB 1: FLOOR PLAN */}
      {activeTab === 'floorplan' && (
        <form
          onSubmit={handleGenerateFloorPlan}
          className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs"
        >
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

          {/* Prompt Textarea (supports long, detailed architectural specifications) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-floorplan-prompt"
                className="text-[11px] font-semibold block"
              >
                Architectural Brief &amp; Specifications
              </label>
              <div className="flex items-center gap-2 text-[10px] font-mono text-stone-500">
                <span
                  data-testid="ai-prompt-char-count"
                  className={charCount > MAX_PROMPT_CHARS * 0.9 ? 'text-amber-600 font-semibold' : ''}
                >
                  {charCount.toLocaleString()} / {MAX_PROMPT_CHARS.toLocaleString()}
                </span>
                {prompt.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPrompt('')}
                    title="Clear prompt"
                    className="inline-flex items-center gap-0.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <textarea
              id="ai-floorplan-prompt"
              data-testid="ai-floorplan-prompt"
              rows={6}
              maxLength={MAX_PROMPT_CHARS}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe rooms, wall construction (e.g. CMU brick with metal studs, generic 6&quot; interior partition), roof material (corrugated metal sheets), garage/entry door sizes (16' or two 9' doors), window orientations, and built-in cabinets..."
              className={`w-full min-h-[124px] max-h-[340px] rounded-lg border p-2.5 text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-amber-500/50 ${
                darkMode
                  ? 'bg-stone-950 border-stone-700 text-stone-100 placeholder:text-stone-500'
                  : 'bg-white border-stone-300 text-stone-900 placeholder:text-stone-400'
              }`}
            />
            <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
              Supports multi-paragraph specs: wall assemblies, partition thicknesses, roof materials, overhead doors, lot orientation &amp; wall cabinets.
            </p>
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
                min={400}
                max={6000}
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
                  ['replace', `Replace ${activeLevelName}`],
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
                <span>Designing Floor Plan, Assemblies &amp; 3D BIM…</span>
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

              {/* Generated Architectural Assembly & Opening Specs */}
              <div
                className={`rounded-md border p-2 space-y-1 text-[10px] ${
                  darkMode
                    ? 'bg-stone-900/90 border-stone-800 text-stone-300'
                    : 'bg-white/90 border-emerald-200/80 text-stone-700'
                }`}
              >
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Exterior Walls</span>
                  <span className="font-semibold text-right truncate">
                    {lastResult.stats.exteriorWallLabel}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Interior Partition</span>
                  <span className="font-semibold text-right truncate">
                    {lastResult.stats.interiorWallLabel}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Roof Assembly</span>
                  <span className="font-semibold text-right truncate">
                    {lastResult.stats.roofMaterialLabel} · {lastResult.stats.wallHeightFt}′ wall plate
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Openings &amp; Storage</span>
                  <span className="font-mono text-right">
                    {lastResult.stats.doors} doors
                    {lastResult.stats.garageDoors > 0 ? ` (${lastResult.stats.garageDoors} overhead)` : ''}
                    {' · '}
                    {lastResult.stats.windows} win
                    {lastResult.stats.storageUnits > 0 ? ` · ${lastResult.stats.storageUnits} cabinets` : ''}
                    {lastResult.stats.hasParkingLot ? ' · lot' : ''}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onSwitchView('3d')}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                      : 'bg-white border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <Box className="w-3.5 h-3.5 text-amber-600" />
                  <span>3D View</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchView('split')}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                      : 'bg-white border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5 text-amber-600" />
                  <span>Split</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchView('wallsection')}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                      : 'bg-white border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-amber-600" />
                  <span>Wall Sec</span>
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: CUSTOM 3D BIM */}
      {activeTab === 'custom-bim' && (
        <form
          onSubmit={handleGenerateCustomBim}
          className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs"
        >
          {/* Quick Custom 3D BIM Presets */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Custom 3D BIM Starters
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CUSTOM_BIM_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setBimPrompt(preset.prompt);
                    setBimCategory(preset.category);
                    setBimPlacement(preset.placement);
                    setBimError(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-stone-950 border-stone-800 hover:border-amber-500 text-stone-200'
                      : 'bg-stone-50 border-stone-200 hover:border-amber-500 text-stone-800'
                  }`}
                >
                  <div className="font-semibold text-[11px] truncate">{preset.label}</div>
                  <div className="text-[10px] text-stone-500 truncate">{preset.tag}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom 3D BIM Prompt */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-custom-bim-prompt"
                className="text-[11px] font-semibold block"
              >
                Describe Your Custom 3D BIM Object
              </label>
              <div className="flex items-center gap-2 text-[10px] font-mono text-stone-500">
                <span>
                  {bimCharCount.toLocaleString()} / {MAX_PROMPT_CHARS.toLocaleString()}
                </span>
                {bimPrompt.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBimPrompt('')}
                    title="Clear description"
                    className="inline-flex items-center gap-0.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <textarea
              id="ai-custom-bim-prompt"
              data-testid="ai-custom-bim-prompt"
              rows={5}
              maxLength={MAX_PROMPT_CHARS}
              value={bimPrompt}
              onChange={(e) => setBimPrompt(e.target.value)}
              placeholder="Describe any custom 3D BIM assembly — e.g. cantilevered steel entry canopy, stone outdoor fireplace, industrial gantry crane, commercial kitchen island, solar carport, custom spiral sculpture, or rooftop mechanical unit..."
              className={`w-full min-h-[112px] max-h-[300px] rounded-lg border p-2.5 text-xs leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-amber-500/50 ${
                darkMode
                  ? 'bg-stone-950 border-stone-700 text-stone-100 placeholder:text-stone-500'
                  : 'bg-white border-stone-300 text-stone-900 placeholder:text-stone-400'
              }`}
            />
            <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
              Generates a multi-part parametric 3D BIM component placed on <strong className="font-semibold">{activeLevelName}</strong>. Resize, rotate, move, or elevate it anytime in Properties.
            </p>
          </div>

          {/* Category + Placement Controls */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold block">BIM Category</span>
              <select
                value={bimCategory}
                onChange={(e) => setBimCategory(e.target.value as CustomBimCategory | 'auto')}
                aria-label="Custom 3D BIM Category"
                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                  darkMode
                    ? 'bg-stone-950 border-stone-700 text-stone-100'
                    : 'bg-white border-stone-300 text-stone-900'
                }`}
              >
                {BIM_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold block">Placement</span>
              <select
                value={bimPlacement}
                onChange={(e) =>
                  setBimPlacement(e.target.value as 'auto' | 'center' | 'exterior' | 'rooftop')
                }
                aria-label="Custom 3D BIM Placement"
                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                  darkMode
                    ? 'bg-stone-950 border-stone-700 text-stone-100'
                    : 'bg-white border-stone-300 text-stone-900'
                }`}
              >
                {BIM_PLACEMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Host Work Plane Selector (create BIM directly on a horizontal or vertical plane) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold flex items-center gap-1">
                <SquareDashed className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Host Work Plane
              </span>
              {onOpenPlanesModal && (
                <button
                  type="button"
                  data-testid="ai-bim-add-plane-btn"
                  onClick={onOpenPlanesModal}
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add Plane
                </button>
              )}
            </div>
            <select
              aria-label="Custom 3D BIM Host Work Plane"
              data-testid="ai-bim-workplane-select"
              value={bimWorkPlaneId}
              onChange={(e) => setBimWorkPlaneId(e.target.value)}
              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                darkMode
                  ? 'bg-stone-950 border-stone-700 text-stone-100'
                  : 'bg-white border-stone-300 text-stone-900'
              }`}
            >
              {listAvailableWorkPlanes(model).map((wp) => (
                <option key={wp.id} value={wp.id}>
                  {wp.name}
                  {wp.kind === 'horizontal' && wp.elevation !== undefined
                    ? ` (${formatLength(wp.elevation, model.settings.units)})`
                    : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Auto-switch to 3D View */}
          <label className="flex items-center gap-2 cursor-pointer select-none pt-0.5">
            <input
              type="checkbox"
              checked={autoSwitch3D}
              onChange={(e) => setAutoSwitch3D(e.target.checked)}
              className="rounded accent-amber-600 cursor-pointer"
            />
            <span className="text-[11px] font-medium text-stone-600 dark:text-stone-300">
              Switch to 3D View automatically when generated
            </span>
          </label>

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={bimLoading}
            data-testid="ai-custom-bim-generate-btn"
            className="w-full py-2.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:cursor-wait"
          >
            {bimLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sculpting Custom 3D BIM Assembly…</span>
              </>
            ) : (
              <>
                <Box className="w-4 h-4" />
                <span>Generate Custom 3D BIM</span>
              </>
            )}
          </button>

          {/* Error Box */}
          {bimError && (
            <div
              role="alert"
              className={`p-2.5 rounded-lg border flex items-start gap-2 text-[11px] ${
                darkMode
                  ? 'bg-rose-950 border-rose-800 text-rose-200'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{bimError}</span>
            </div>
          )}

          {/* Custom 3D BIM Result Card */}
          {lastBimResult && !bimLoading && (
            <div
              data-testid="ai-custom-bim-result"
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
                    {lastBimResult.stats.name}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-snug mt-0.5">
                    {lastBimResult.spec.description}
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
                  <div className="font-bold text-xs">{lastBimResult.stats.partCount}</div>
                  <div className="text-stone-500">3D Parts</div>
                </div>
                <div
                  className={`p-1.5 rounded border ${
                    darkMode
                      ? 'bg-stone-900 border-stone-800'
                      : 'bg-white border-emerald-200'
                  }`}
                >
                  <div className="font-bold text-xs truncate">
                    {formatInchesShort(lastBimResult.stats.widthIn)}×
                    {formatInchesShort(lastBimResult.stats.depthIn)}
                  </div>
                  <div className="text-stone-500">W × D</div>
                </div>
                <div
                  className={`p-1.5 rounded border ${
                    darkMode
                      ? 'bg-stone-900 border-stone-800'
                      : 'bg-white border-emerald-200'
                  }`}
                >
                  <div className="font-bold text-xs">
                    {formatInchesShort(lastBimResult.stats.heightIn)}
                  </div>
                  <div className="text-stone-500">Height</div>
                </div>
              </div>

              <div
                className={`rounded-md border px-2.5 py-1.5 flex items-center justify-between text-[10px] ${
                  darkMode
                    ? 'bg-stone-900/90 border-stone-800 text-stone-300'
                    : 'bg-white/90 border-emerald-200/80 text-stone-700'
                }`}
              >
                <span className="capitalize font-semibold">
                  {lastBimResult.stats.category} BIM
                </span>
                <span className="text-stone-500">Placed on {lastBimResult.levelName}</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onSwitchView('3d')}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                      : 'bg-white border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <Box className="w-3.5 h-3.5 text-amber-600" />
                  <span>3D View</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchView('split')}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                      : 'bg-white border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5 text-amber-600" />
                  <span>Split</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchView('2d')}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 hover:bg-stone-800'
                      : 'bg-white border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5 text-amber-600" />
                  <span>2D Plan</span>
                </button>
              </div>
            </div>
          )}
        </form>
      )}
    </aside>
  );
};

export const AiHelperDrawer = AiFloorPlanDrawer;

