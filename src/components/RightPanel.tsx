import { RoofFacadeProperties } from './RoofFacadeProperties';
import { StructuralProperties, type StructuralAction } from './StructuralProperties';
import { CameraProperties } from './CameraViews';
import type { StructureJoinSettings } from '../types/model';
import { OpeningProperties } from './OpeningProperties';
import { StairPropertiesPanel } from './StairUI';
import { createStairFromTemplate, ensureStairRunsAndLandings } from '../engine/stairs';
import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Layers as LayersIcon,
  Sliders,
  Camera,
  ChevronDown,
  ChevronRight,
  Trash2,
  Plus,
  PanelLeftClose,
  PanelRightClose,
  Search,
  Home,
  Building2,
  Link2,
} from 'lucide-react';
import { effectiveWallHeight } from '../engine/facade';
import { snapFloorPolygonToWallExteriorFinish } from '../engine/floorSnap';
import {
  formatMepRunTag,
  getSystemsForDiscipline,
  MEP_SYSTEM_META,
  mepRunTotalLength,
} from '../engine/mep';
import {
  getRevitCategoryLabel,
  groupLayersLikeRevit,
  REVIT_LAYER_GROUPS,
  type RevitLayerDiscipline,
  type RevitLayerGroupId,
} from '../engine/revitLayerGroups';
import {
  ArchEntity,
  ColumnType,
  DoorSwing,
  DoorType,
  FloorType,
  Layer,
  LayerId,
  LevelDefinition,
  MepSystemType,
  ProjectSettings,
  RoofEntity,
  RoofStyle,
  UnitSystem,
  ViewMode,
  WallJustification,
  WallType,
  WindowType,
} from '../types/model';
import {
  computeStairParameters,
  dist,
  formatArea,
  formatLength,
  getWallTypeTotalThickness,
  parseLengthInput,
  polygonArea,
} from '../engine/geometry';

interface RightPanelProps {
  selectedEntities: ArchEntity[];
  allEntities: ArchEntity[];
  layers: Layer[];
  activeLayer: LayerId;
  levels?: LevelDefinition[];
  activeLevelId?: string;
  viewMode?: ViewMode;
  onSelectLevelPlan?: (levelId: string) => void;
  onOpenRoofPlan?: () => void;
  onOpenLevelModal?: () => void;
  onOpenPlanesModal?: () => void;
  refPlanesCount?: number;
  onConnectFloor1Walls?: (target: 'level-2' | 'level-roof') => void;
  onAddUpperFloorSlab?: (levelId: string) => void;
  onConnectRoofToParapet?: (parapetHeightInches?: number) => void;
  onOpenWallSection?: (wallId?: string) => void;
  wallTypes?: WallType[];
  activeWallTypeId?: string;
  onChangeActiveWallType?: (wallTypeId: string) => void;
  onOpenWallTypeEditor?: (wallTypeId: string) => void;
  floorTypes?: FloorType[];
  onUpdateFloorType?: (updated: FloorType) => void;
  columnTypes?: ColumnType[];
  onUpdateColumnType?: (updated: ColumnType) => void;
  doorTypes?: DoorType[];
  onUpdateDoorType?: (updated: DoorType) => void;
  windowTypes?: WindowType[];
  onUpdateWindowType?: (updated: WindowType) => void;
  units: UnitSystem;
  settings: ProjectSettings;
  onUpdateEntity: (updated: ArchEntity, actionLabel: string) => void;
  onAttachWallsToRoof?: (roofId: string, attach: boolean) => void;
  onDeleteSelected: () => void;
  onSetActiveLayer: (id: LayerId) => void;
  onUpdateLayer: (updated: Layer) => void;
  onUpdateLayersBatch?: (updatedLayers: Layer[], label: string) => void;
  onAddLayer: (name: string, color: string) => void;
  onUpdateSettings: (partial: Partial<ProjectSettings>) => void;
  layersExpanded: boolean;
  onToggleLayersExpanded: () => void;
  onOpenBlockEditor?: (blockId: string) => void;
  onExplodeSelected?: () => void;
  onOpenUniversalEditType?: (entity: ArchEntity) => void;
  structureJoins?: StructureJoinSettings;
  onStructuralAction?: (action: StructuralAction, entityId: string) => void;
  /** CAMERA: open a camera view; the Views list (thumbnails, walkthrough) rendered above Layers */
  onOpenCamera?: (id: string) => void;
  viewsSlot?: React.ReactNode;
  darkMode: boolean;
  /** Mobile collapsing drawer state */
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  /** Desktop collapsible sidebar state */
  desktopCollapsed?: boolean;
  onToggleDesktopCollapse?: () => void;
  /** Dock side for desktop layout */
  side?: 'left' | 'right';
  /** Active tab for the left sidebar */
  activeSidebarTab?: 'properties' | 'layers' | 'views';
  onChangeSidebarTab?: (tab: 'properties' | 'layers' | 'views') => void;
}

const LengthInput: React.FC<{
  label: string;
  inches: number;
  units: UnitSystem;
  onChange: (newInches: number) => void;
  darkMode: boolean;
}> = ({ label, inches, units, onChange, darkMode }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const displayed = draft !== null ? draft : formatLength(inches, units);

  const commit = () => {
    if (draft !== null) {
      const parsed = parseLengthInput(draft, units);
      if (parsed !== null && parsed >= 0) {
        onChange(parsed);
      }
      setDraft(null);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <label className="text-xs text-stone-500 dark:text-stone-400">
        {label}
      </label>
      <input
        type="text"
        value={displayed}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            setDraft(null);
          }
        }}
        className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border focus:outline-none focus:border-amber-600 ${
          darkMode
            ? 'bg-stone-950 border-stone-700 text-stone-100'
            : 'bg-stone-50 border-stone-300 text-stone-900'
        }`}
      />
    </div>
  );
};

export const RightPanel: React.FC<RightPanelProps> = ({
  selectedEntities,
  allEntities,
  layers,
  activeLayer,
  levels = [],
  activeLevelId = 'level-1',
  viewMode = '2d',
  onSelectLevelPlan,
  onOpenRoofPlan,
  onOpenLevelModal,
  onOpenPlanesModal,
  refPlanesCount = 0,
  onConnectFloor1Walls,
  onAddUpperFloorSlab,
  onConnectRoofToParapet,
  onOpenWallSection,
  wallTypes = [],
  activeWallTypeId = 'wt-ext-2x6',
  onChangeActiveWallType,
  onOpenWallTypeEditor,
  floorTypes = [],
  onUpdateFloorType,
  columnTypes = [],
  onUpdateColumnType,
  doorTypes = [],
  onUpdateDoorType,
  windowTypes = [],
  onUpdateWindowType,
  units,
  settings,
  onUpdateEntity,
  onAttachWallsToRoof,
  onDeleteSelected,
  onSetActiveLayer,
  onUpdateLayer,
  onUpdateLayersBatch,
  onAddLayer,
  onUpdateSettings,
  layersExpanded,
  onToggleLayersExpanded,
  onOpenBlockEditor,
  onExplodeSelected,
  onOpenUniversalEditType,
  onOpenCamera,
  viewsSlot,
  structureJoins,
  onStructuralAction,
  darkMode,
  mobileOpen = false,
  onMobileClose,
  desktopCollapsed = false,
  onToggleDesktopCollapse,
  side = 'left',
  activeSidebarTab,
  onChangeSidebarTab,
}) => {
  const [internalTab, setInternalTab] = useState<'properties' | 'layers' | 'views'>('properties');
  const currentTab = activeSidebarTab ?? internalTab;
  const setCurrentTab = (tab: 'properties' | 'layers' | 'views') => {
    setInternalTab(tab);
    onChangeSidebarTab?.(tab);
  };

  const prevSelKeyRef = useRef<string>('');
  useEffect(() => {
    const selKey = selectedEntities.map((e) => e.id).join(',');
    if (selKey && selKey !== prevSelKeyRef.current) {
      setCurrentTab('properties');
    }
    prevSelKeyRef.current = selKey;
  }, [selectedEntities]);

  const [showAdvancedProps, setShowAdvancedProps] = useState(false);
  const [editTypeInlineOpen, setEditTypeInlineOpen] = useState(false);
  const [showAddLayer, setShowAddLayer] = useState(false);
  const [newLayerName, setNewLayerName] = useState('');
  const [newLayerColor, setNewLayerColor] = useState('#0f766e');
  const [newLayerGroup, setNewLayerGroup] = useState<RevitLayerGroupId>('architecture');
  const [layerSearch, setLayerSearch] = useState('');
  const [layerDiscipline, setLayerDiscipline] = useState<'all' | RevitLayerDiscipline>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Partial<Record<RevitLayerGroupId, boolean>>>({});

  const groupedLayers = React.useMemo(() => groupLayersLikeRevit(layers), [layers]);

  const applyGroupBatch = (
    groupLayers: Layer[],
    updater: (layer: Layer) => Layer,
    actionLabel: string
  ) => {
    const targetIds = new Set(groupLayers.map((l) => l.id));
    const nextLayers = layers.map((l) => (targetIds.has(l.id) ? updater(l) : l));
    if (onUpdateLayersBatch) {
      onUpdateLayersBatch(nextLayers, actionLabel);
    } else if (groupLayers.length === 1) {
      onUpdateLayer(updater(groupLayers[0]));
    }
  };

  const single = selectedEntities.length === 1 ? selectedEntities[0] : null;
  const propertiesExpanded = true;

  return (
    <aside
      aria-label="Properties, Layers and Views Panel"
      data-testid="properties-panel"
      className={`${
        mobileOpen
          ? 'fixed inset-x-0 top-12 bottom-[88px] z-40 w-full flex shadow-2xl'
          : 'hidden'
      } ${
        desktopCollapsed
          ? 'md:hidden'
          : 'md:static md:inset-auto md:z-20 md:flex md:w-72 md:shadow-none'
      } ${side === 'left' ? 'border-r' : 'border-l'} flex-col overflow-hidden select-none shrink-0 ${
        darkMode
          ? 'bg-stone-900 border-stone-800 text-stone-100'
          : 'bg-white border-stone-200 text-stone-900'
      }`}
    >
      {/* Mobile Collapsing Header */}
      <div className="flex md:hidden items-center justify-between gap-2 px-4 py-2.5 border-b border-stone-200 dark:border-stone-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sliders className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider truncate">
            Inspector
          </span>
          {selectedEntities.length > 0 && (
            <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
              · {selectedEntities.length} Selected
            </span>
          )}
        </div>
        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Collapse Properties Tab"
            data-testid="collapse-properties-mobile"
            className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
              darkMode
                ? 'bg-stone-800 border-stone-700 text-stone-100 hover:bg-stone-700'
                : 'bg-stone-100 border-stone-300 text-stone-800 hover:bg-stone-200'
            }`}
          >
            <span>Collapse</span>
            <ChevronDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* TABBED LEFT SIDEBAR HEADER (Properties | Layers | Views) */}
      <div
        className={`flex items-center justify-between gap-1 px-1.5 pt-1 border-b shrink-0 ${
          darkMode
            ? 'bg-stone-950/70 border-stone-800'
            : 'bg-stone-50 border-stone-200'
        }`}
      >
        <div
          role="tablist"
          aria-label="Left Sidebar Sections"
          className="flex items-center gap-0.5 min-w-0 flex-1"
        >
          {(
            [
              {
                id: 'properties',
                label: 'Properties',
                icon: Sliders,
                count: selectedEntities.length > 0 ? selectedEntities.length : null,
              },
              {
                id: 'layers',
                label: 'Layers',
                icon: LayersIcon,
                count: layers.length,
              },
              {
                id: 'views',
                label: 'Views',
                icon: Camera,
                count: null,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`sidebar-tab-${tab.id}`}
                onClick={() => setCurrentTab(tab.id)}
                className={`flex items-center gap-1 px-2 py-2 text-[11px] font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? darkMode
                      ? 'border-amber-500 text-amber-400 bg-stone-900'
                      : 'border-amber-600 text-amber-700 bg-white'
                    : darkMode
                    ? 'border-transparent text-stone-400 hover:text-stone-100'
                    : 'border-transparent text-stone-600 hover:text-stone-900'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span className="text-[10px] font-mono tabular-nums opacity-70">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {onToggleDesktopCollapse && (
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            aria-label="Collapse Properties Sidebar"
            title="Collapse Left Sidebar"
            className={`hidden md:inline-flex p-1 mb-1 rounded border transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-100 hover:border-stone-700'
                : 'bg-white border-stone-200 text-stone-600 hover:text-stone-900 hover:border-stone-300'
            }`}
          >
            {side === 'left' ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightClose className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {/* TAB 1: PROPERTIES */}
      {currentTab === 'properties' && (
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {selectedEntities.length > 0 && (
          <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-800">
            <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
              Selection ({selectedEntities.length})
            </span>
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Delete Selected (E / DE / Del)"
              className="text-xs text-red-600 hover:text-red-700 flex items-center gap-1 font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}

        {propertiesExpanded && (
          <div className="space-y-3">
        {/* Empty selection: show Drawing Settings + Default Wall Type */}
        {selectedEntities.length === 0 && (
          <div className="space-y-3 pt-1">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No object selected. Click any wall, door, floor, roof, stair, column, or line to edit Type &amp; Instance properties.
            </p>

            {wallTypes.length > 0 && (
              <div
                className={`p-2.5 rounded-lg border space-y-2 ${
                  darkMode
                    ? 'bg-stone-950/60 border-stone-800'
                    : 'bg-stone-50 border-stone-200/80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Default Wall Type (WA)
                  </span>
                  {onOpenWallTypeEditor && (
                    <button
                      type="button"
                      onClick={() => onOpenWallTypeEditor(activeWallTypeId)}
                      className="text-[11px] font-semibold text-amber-600 hover:underline cursor-pointer"
                    >
                      Edit Type…
                    </button>
                  )}
                </div>
                <select
                  value={activeWallTypeId}
                  onChange={(e) =>
                    onChangeActiveWallType && onChangeActiveWallType(e.target.value)
                  }
                  className={`w-full px-2 py-1 text-xs font-medium rounded border ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 text-stone-100'
                      : 'bg-white border-stone-300 text-stone-900'
                  }`}
                >
                  {wallTypes.map((wt) => (
                    <option key={wt.id} value={wt.id}>
                      {wt.name} ({formatLength(getWallTypeTotalThickness(wt), units)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              className={`p-3 rounded-lg border space-y-2.5 ${
                darkMode
                  ? 'bg-stone-950/50 border-stone-800'
                  : 'bg-stone-50 border-stone-200/80'
              }`}
            >
              <div className="text-[11px] font-semibold text-stone-400 uppercase">
                Drawing Defaults
              </div>

              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="active-layer-select"
                  className="text-xs text-stone-500 dark:text-stone-400"
                >
                  Current Layer
                </label>
                <select
                  id="active-layer-select"
                  value={activeLayer}
                  onChange={(e) => onSetActiveLayer(e.target.value)}
                  className={`w-36 px-2 py-1 text-xs rounded border focus:outline-none focus:border-amber-600 ${
                    darkMode
                      ? 'bg-stone-900 border-stone-700 text-stone-100'
                      : 'bg-white border-stone-300 text-stone-900'
                  }`}
                >
                  {groupedLayers.map(({ group, layers: gLayers }) => (
                    <optgroup key={group.id} label={group.label}>
                      {gLayers.map((l) => {
                        const cat = getRevitCategoryLabel(l);
                        return (
                          <option key={l.id} value={l.id}>
                            {cat === l.name ? l.name : `${cat} (${l.name})`}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                </select>
              </div>

              <LengthInput
                label="Grid Spacing"
                inches={settings.gridSize}
                units={units}
                onChange={(val) =>
                  onUpdateSettings({ gridSize: Math.max(1, val) })
                }
                darkMode={darkMode}
              />

              <LengthInput
                label="Snap Increment"
                inches={settings.snapSize}
                units={units}
                onChange={(val) =>
                  onUpdateSettings({ snapSize: Math.max(0.5, val) })
                }
                darkMode={darkMode}
              />

              {/* More... toggle for advanced settings */}
              <button
                type="button"
                onClick={() => setShowAdvancedProps((v) => !v)}
                className="text-xs text-amber-600 hover:text-amber-700 font-medium flex items-center gap-1 pt-1 cursor-pointer"
              >
                {showAdvancedProps ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Hide Advanced…</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>More…</span>
                  </>
                )}
              </button>

              {showAdvancedProps && (
                <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-stone-500 dark:text-stone-400">
                      Alias "DI" Action
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          revitStyleDI: !settings.revitStyleDI,
                        })
                      }
                      className={`px-2 py-1 text-[11px] font-mono rounded border cursor-pointer ${
                        darkMode
                          ? 'bg-stone-900 border-stone-700 text-stone-200'
                          : 'bg-white border-stone-300 text-stone-800'
                      }`}
                    >
                      {settings.revitStyleDI
                        ? 'Revit (Dimension)'
                        : 'AutoCAD (Measure)'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Multiple entities selected */}
        {selectedEntities.length > 1 && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-amber-600">
              {selectedEntities.length} Objects Selected
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Use Move (M), Copy (CO), Rotate (RO), or Delete (E) to modify the selection together.
            </p>
          </div>
        )}

        {/* Single entity selected */}
        {single && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-600">
                {single.type.toUpperCase()}
              </span>
              <span className="text-[11px] font-mono text-stone-400">
                #{single.id}
              </span>
            </div>

            {/* Universal Type Properties (Type vs Instance) */}
            <div
              className={`p-2.5 rounded-lg border space-y-1.5 ${
                darkMode
                  ? 'bg-stone-950/70 border-stone-800'
                  : 'bg-stone-50 border-stone-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Type Properties
                </span>
                {onOpenUniversalEditType && (
                  <button
                    type="button"
                    onClick={() => onOpenUniversalEditType(single)}
                    className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold cursor-pointer"
                    title="Edit Type Parameters (Duplicate, Rename, updates all instances)"
                  >
                    Edit Type…
                  </button>
                )}
              </div>
              <div className="text-xs font-semibold truncate text-stone-700 dark:text-stone-300">
                {(single as any).name ||
                  (single as any).wallTypeId ||
                  (single as any).windowTypeId ||
                  (single as any).doorTypeId ||
                  (single as any).customCategory ||
                  `${single.type} Standard`}
              </div>
            </div>

            {/* Layer Assignment */}
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="entity-layer-select"
                className="text-xs text-stone-500 dark:text-stone-400"
              >
                Layer
              </label>
              <select
                id="entity-layer-select"
                value={single.layer}
                onChange={(e) =>
                  onUpdateEntity(
                    { ...single, layer: e.target.value },
                    'Change Layer'
                  )
                }
                className={`w-36 px-2 py-1 text-xs rounded border focus:outline-none focus:border-amber-600 ${
                  darkMode
                    ? 'bg-stone-950 border-stone-700 text-stone-100'
                    : 'bg-stone-50 border-stone-300 text-stone-900'
                }`}
              >
                {groupedLayers.map(({ group, layers: gLayers }) => (
                  <optgroup key={group.id} label={group.label}>
                    {gLayers.map((l) => {
                      const cat = getRevitCategoryLabel(l);
                      return (
                        <option key={l.id} value={l.id}>
                          {cat === l.name ? l.name : `${cat} (${l.name})`}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Building Level Assignment (Instance Property) */}
            {levels.length > 0 && single.type !== 'grid' && (
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-stone-500 dark:text-stone-400">
                  Base Level
                </label>
                <select
                  value={single.levelId || 'level-1'}
                  onChange={(e) =>
                    onUpdateEntity(
                      { ...single, levelId: e.target.value },
                      'Change Element Level'
                    )
                  }
                  className={`w-32 px-2 py-1 text-xs rounded border focus:outline-none focus:border-amber-600 ${
                    darkMode
                      ? 'bg-stone-950 border-stone-700 text-stone-100'
                      : 'bg-stone-50 border-stone-300 text-stone-900'
                  }`}
                >
                  {levels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.name} ({formatLength(lvl.elevation, units)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* WALL PROPERTIES (Type vs Instance) */}
            {single.type === 'wall' && (
              <>
                {/* TYPE SELECTOR BOX */}
                {wallTypes.length > 0 && (
                  <div
                    className={`p-2.5 rounded-lg border space-y-2 ${
                      darkMode
                        ? 'bg-stone-950/70 border-stone-800'
                        : 'bg-stone-50 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Type Selector
                      </span>
                      {onOpenWallTypeEditor && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWallTypeEditor(
                              single.wallTypeId || wallTypes[0].id
                            )
                          }
                          className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold cursor-pointer"
                          title="Edit Wall Type Assembly (changes all walls of this type)"
                        >
                          Edit Type…
                        </button>
                      )}
                    </div>

                    <select
                      value={single.wallTypeId || wallTypes[0].id}
                      onChange={(e) => {
                        const wt = wallTypes.find((t) => t.id === e.target.value);
                        if (!wt) return;
                        const totalT = getWallTypeTotalThickness(wt);
                        onUpdateEntity(
                          {
                            ...single,
                            wallTypeId: wt.id,
                            thickness: totalT,
                          },
                          `Set Wall Type: ${wt.name}`
                        );
                      }}
                      className={`w-full px-2 py-1 text-xs font-medium rounded border ${
                        darkMode
                          ? 'bg-stone-900 border-stone-700 text-stone-100'
                          : 'bg-white border-stone-300 text-stone-900'
                      }`}
                    >
                      {wallTypes.map((wt) => (
                        <option key={wt.id} value={wt.id}>
                          {wt.name} ({formatLength(getWallTypeTotalThickness(wt), units)})
                        </option>
                      ))}
                    </select>

                    {/* Compound Assembly Layers Summary */}
                    {(() => {
                      const wt = wallTypes.find(
                        (t) => t.id === (single.wallTypeId || wallTypes[0]?.id)
                      );
                      if (!wt) return null;
                      return (
                        <div className="space-y-1 pt-1 border-t border-stone-500/20">
                          <div className="flex items-center justify-between text-[10px] text-stone-400">
                            <span>Assembly Layers ({wt.layers.length})</span>
                            <span className="font-mono">
                              Total: {formatLength(getWallTypeTotalThickness(wt), units)}
                            </span>
                          </div>
                          {wt.layers.map((lyr) => (
                            <div
                              key={lyr.id}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <div className="flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2.5 h-2.5 rounded-xs shrink-0 border border-stone-500/40"
                                  style={{ backgroundColor: lyr.color }}
                                />
                                <span className="truncate">{lyr.name}</span>
                              </div>
                              <span className="font-mono text-[10px] text-stone-400">
                                {lyr.thickness}"
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 pt-1">
                  Instance Properties
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Length
                  </span>
                  <span className="font-mono font-medium">
                    {formatLength(dist(single.start, single.end), units)}
                  </span>
                </div>

                <LengthInput
                  label="Thickness"
                  inches={single.thickness}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, thickness: Math.max(1, val) },
                      'Change Wall Thickness'
                    )
                  }
                  darkMode={darkMode}
                />

                <LengthInput
                  label="Unconnected Height"
                  inches={single.height}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, height: Math.max(12, val) },
                      'Change Wall Height'
                    )
                  }
                  darkMode={darkMode}
                />

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Location Line
                  </label>
                  <select
                    value={single.justification}
                    onChange={(e) =>
                      onUpdateEntity(
                        {
                          ...single,
                          justification: e.target.value as WallJustification,
                        },
                        'Change Wall Justification'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  >
                    <option value="center">Centerline</option>
                    <option value="interior">Interior</option>
                    <option value="exterior">Exterior</option>
                  </select>
                </div>

                <LengthInput
                  label="Base Offset"
                  inches={single.baseOffset}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, baseOffset: val },
                      'Change Wall Base Offset'
                    )
                  }
                  darkMode={darkMode}
                />

                {/* TOP CONSTRAINT: Connect wall to Floor 2, Roof, or custom level */}
                {levels.length > 0 && (() => {
                  const baseLvl = levels.find((l) => l.id === (single.levelId || 'level-1'));
                  const baseElev = (baseLvl?.elevation ?? 0) + (single.baseOffset || 0);
                  const upperLevels = [...levels]
                    .filter((l) => l.elevation > baseElev + 12)
                    .sort((a, b) => a.elevation - b.elevation);
                  const computedH = effectiveWallHeight({ levels }, single);
                  const roofs = allEntities.filter((e): e is RoofEntity => e.type === 'roof');
                  return (
                    <div
                      className={`p-2 rounded-lg border space-y-1.5 ${
                        darkMode
                          ? 'bg-stone-950/60 border-stone-800'
                          : 'bg-stone-50 border-stone-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs text-stone-500 dark:text-stone-400">
                          Top Constraint
                        </label>
                        <select
                          aria-label="Wall Top Constraint"
                          value={single.topLevelId || ''}
                          onChange={(e) => {
                            const nextTopId = e.target.value || undefined;
                            const nextTopLvl = levels.find((l) => l.id === nextTopId);
                            const nextH = nextTopLvl
                              ? Math.max(12, nextTopLvl.elevation + (single.topOffset || 0) - baseElev)
                              : single.height;
                            onUpdateEntity(
                              {
                                ...single,
                                topLevelId: nextTopId,
                                height: nextH,
                                ...(nextTopId === 'level-roof' && roofs.length > 0 && !single.attachedRoofId
                                  ? { attachedRoofId: roofs[0].id }
                                  : {}),
                              },
                              nextTopLvl
                                ? `Connect Wall to ${nextTopLvl.name}`
                                : 'Unconstrain Wall Top'
                            );
                          }}
                          className={`w-32 px-2 py-1 text-xs rounded border ${
                            darkMode
                              ? 'bg-stone-950 border-stone-700 text-stone-100'
                              : 'bg-white border-stone-300 text-stone-900'
                          }`}
                        >
                          <option value="">Unconnected</option>
                          {upperLevels.map((lv) => (
                            <option key={lv.id} value={lv.id}>
                              Up to {lv.name} ({formatLength(lv.elevation, units)})
                            </option>
                          ))}
                        </select>
                      </div>

                      {single.topLevelId && (
                        <>
                          <LengthInput
                            label="Top Offset"
                            inches={single.topOffset || 0}
                            units={units}
                            onChange={(val) => {
                              const topLvl = levels.find((l) => l.id === single.topLevelId);
                              const nextH = topLvl
                                ? Math.max(12, topLvl.elevation + val - baseElev)
                                : single.height;
                              onUpdateEntity(
                                { ...single, topOffset: val, height: nextH },
                                'Change Wall Top Offset'
                              );
                            }}
                            darkMode={darkMode}
                          />
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-stone-500 dark:text-stone-400">
                              Connected Height
                            </span>
                            <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                              {formatLength(computedH, units)}
                            </span>
                          </div>
                        </>
                      )}

                      <div className="grid grid-cols-2 gap-1 pt-0.5">
                        {upperLevels.find((l) => l.id === 'level-2') && (
                          <button
                            type="button"
                            onClick={() => {
                              const l2 = upperLevels.find((l) => l.id === 'level-2')!;
                              onUpdateEntity(
                                {
                                  ...single,
                                  topLevelId: 'level-2',
                                  topOffset: 0,
                                  height: Math.max(12, l2.elevation - baseElev),
                                  attachedRoofId: undefined,
                                },
                                'Connect Wall to Floor 2'
                              );
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                              single.topLevelId === 'level-2'
                                ? 'bg-amber-600 text-white border-amber-600'
                                : darkMode
                                ? 'bg-stone-900 border-stone-700 text-stone-200 hover:bg-stone-800'
                                : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            To 2nd Floor
                          </button>
                        )}
                        {upperLevels.find((l) => l.id === 'level-roof') && (
                          <button
                            type="button"
                            onClick={() => {
                              const lRoof = upperLevels.find((l) => l.id === 'level-roof')!;
                              onUpdateEntity(
                                {
                                  ...single,
                                  topLevelId: 'level-roof',
                                  topOffset: 0,
                                  height: Math.max(12, lRoof.elevation - baseElev),
                                  ...(roofs.length > 0 ? { attachedRoofId: roofs[0].id } : {}),
                                },
                                'Connect Wall to Roof'
                              );
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                              single.topLevelId === 'level-roof'
                                ? 'bg-amber-600 text-white border-amber-600'
                                : darkMode
                                ? 'bg-stone-900 border-stone-700 text-stone-200 hover:bg-stone-800'
                                : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            To Roof
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-1 pt-1">
                        {onConnectRoofToParapet && (
                          <button
                            type="button"
                            data-testid="prop-connect-parapet-btn"
                            onClick={() => onConnectRoofToParapet(36)}
                            className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                              darkMode
                                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200 hover:bg-emerald-900'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            Connect Roof to Top of Parapet (3'-0")
                          </button>
                        )}
                        {onOpenWallSection && (
                          <button
                            type="button"
                            data-testid="prop-open-wall-section-btn"
                            onClick={() => onOpenWallSection(single.id)}
                            className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                              darkMode
                                ? 'bg-sky-950/60 border-sky-700 text-sky-200 hover:bg-sky-900'
                                : 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
                            }`}
                          >
                            Create Detailed Wall Section (WSEC)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* DOORS / WINDOWS / WALL OPENINGS: type properties (all of this type) vs instance properties */}
            {(single.type === 'door' || single.type === 'window' || single.type === 'wallopening') && (
              <OpeningProperties
                entity={single}
                allEntities={allEntities}
                doorTypes={doorTypes}
                windowTypes={windowTypes}
                units={units}
                darkMode={darkMode}
                onUpdateEntity={onUpdateEntity}
                onUpdateDoorType={onUpdateDoorType}
                onUpdateWindowType={onUpdateWindowType}
              />
            )}

            {/* ROOM PROPERTIES */}
            {single.type === 'room' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="room-name-input"
                    className="text-xs text-stone-500 dark:text-stone-400"
                  >
                    Room Name
                  </label>
                  <input
                    id="room-name-input"
                    type="text"
                    value={single.name}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, name: e.target.value },
                        'Rename Room'
                      )
                    }
                    className={`w-32 px-2 py-1 text-xs rounded border focus:outline-none focus:border-amber-600 ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Computed Area
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatArea(polygonArea(single.polygon), units)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Floor Finish
                  </label>
                  <select
                    value={single.floorMaterial ?? 'wood'}
                    onChange={(e) =>
                      onUpdateEntity(
                        {
                          ...single,
                          floorMaterial: e.target.value as
                            | 'wood'
                            | 'tile'
                            | 'concrete'
                            | 'stone',
                        },
                        'Change Room Finish'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  >
                    <option value="wood">Oak Wood</option>
                    <option value="stone">Travertine</option>
                    <option value="tile">Ceramic Tile</option>
                    <option value="concrete">Concrete</option>
                  </select>
                </div>
              </>
            )}

            {/* LINE PROPERTIES */}
            {single.type === 'line' && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-stone-500 dark:text-stone-400">
                  Length
                </span>
                <span className="font-mono font-medium">
                  {formatLength(dist(single.start, single.end), units)}
                </span>
              </div>
            )}

            {/* CIRCLE / ARC PROPERTIES */}
            {(single.type === 'circle' || single.type === 'arc') && (
              <LengthInput
                label="Radius"
                inches={single.radius}
                units={units}
                onChange={(val) =>
                  onUpdateEntity(
                    { ...single, radius: Math.max(1, val) },
                    'Change Radius'
                  )
                }
                darkMode={darkMode}
              />
            )}

            {/* RECTANGLE PROPERTIES */}
            {single.type === 'rectangle' && (
              <>
                <LengthInput
                  label="Width"
                  inches={Math.abs(single.p2.x - single.p1.x)}
                  units={units}
                  onChange={(val) => {
                    const sign = single.p2.x >= single.p1.x ? 1 : -1;
                    onUpdateEntity(
                      {
                        ...single,
                        p2: {
                          x: single.p1.x + sign * Math.max(1, val),
                          y: single.p2.y,
                        },
                      },
                      'Change Rectangle Width'
                    );
                  }}
                  darkMode={darkMode}
                />
                <LengthInput
                  label="Depth"
                  inches={Math.abs(single.p2.y - single.p1.y)}
                  units={units}
                  onChange={(val) => {
                    const sign = single.p2.y >= single.p1.y ? 1 : -1;
                    onUpdateEntity(
                      {
                        ...single,
                        p2: {
                          x: single.p2.x,
                          y: single.p1.y + sign * Math.max(1, val),
                        },
                      },
                      'Change Rectangle Depth'
                    );
                  }}
                  darkMode={darkMode}
                />
              </>
            )}

            {/* TEXT PROPERTIES */}
            {single.type === 'text' && (
              <>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Text Content (MText)
                  </label>
                  <textarea
                    rows={2}
                    value={single.text}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, text: e.target.value },
                        'Edit Text'
                      )
                    }
                    className={`w-full px-2 py-1 text-xs font-sans rounded border focus:outline-none focus:border-amber-600 ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <LengthInput
                  label="Text Height"
                  inches={single.fontSize}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, fontSize: Math.max(2, val) },
                      'Change Text Size'
                    )
                  }
                  darkMode={darkMode}
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Rotation (°)
                  </label>
                  <input
                    type="number"
                    value={single.rotation}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, rotation: parseFloat(e.target.value) || 0 },
                        'Change Text Rotation'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Alignment
                  </label>
                  <div className="flex items-center gap-1">
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() =>
                          onUpdateEntity(
                            { ...single, alignment: align },
                            'Change Text Alignment'
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[11px] font-medium border capitalize cursor-pointer transition-colors ${
                          (single.alignment ?? 'left') === align
                            ? 'bg-amber-500/10 border-amber-600 text-amber-600 dark:text-amber-400 font-semibold'
                            : darkMode
                            ? 'border-stone-800 hover:bg-stone-800 text-stone-400'
                            : 'border-stone-200 hover:bg-stone-100 text-stone-600'
                        }`}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* LEADER PROPERTIES */}
            {single.type === 'leader' && (
              <>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Leader Note
                  </label>
                  <textarea
                    rows={2}
                    value={single.text}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, text: e.target.value },
                        'Edit Leader Note'
                      )
                    }
                    className={`w-full px-2 py-1 text-xs rounded border focus:outline-none focus:border-amber-600 ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <LengthInput
                  label="Text Height"
                  inches={single.fontSize}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, fontSize: Math.max(2, val) },
                      'Change Leader Font Size'
                    )
                  }
                  darkMode={darkMode}
                />
              </>
            )}

            {/* HATCH PROPERTIES */}
            {single.type === 'hatch' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Pattern
                  </label>
                  <select
                    value={single.pattern}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, pattern: e.target.value as any },
                        'Change Hatch Pattern'
                      )
                    }
                    className={`w-32 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  >
                    <option value="solid">Solid Fill</option>
                    <option value="diagonal">Diagonal Lines</option>
                    <option value="crosshatch">Crosshatch</option>
                    <option value="brick">Brick Masonry</option>
                    <option value="concrete">Concrete Aggregate</option>
                    <option value="insulation">Batt Insulation</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Pattern Scale
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="10"
                    value={single.scale}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, scale: Math.max(0.2, parseFloat(e.target.value) || 1) },
                        'Change Hatch Scale'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Pattern Angle (°)
                  </label>
                  <input
                    type="number"
                    step="15"
                    value={single.angle}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, angle: parseFloat(e.target.value) || 0 },
                        'Change Hatch Angle'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
              </>
            )}

            {/* TAG PROPERTIES */}
            {single.type === 'tag' && (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Category
                  </span>
                  <span className="font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {single.targetType} Tag
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Tag Number
                  </label>
                  <input
                    type="text"
                    value={single.tagNumber}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, tagNumber: e.target.value },
                        'Edit Tag Number'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-center font-bold rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Label
                  </label>
                  <input
                    type="text"
                    value={single.label}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, label: e.target.value },
                        'Edit Tag Label'
                      )
                    }
                    className={`w-32 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Tag Shape
                  </label>
                  <select
                    value={single.shape}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, shape: e.target.value as any },
                        'Change Tag Shape'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  >
                    <option value="pill">Pill / Oval</option>
                    <option value="hexagon">Hexagon</option>
                    <option value="rectangle">Rectangle</option>
                  </select>
                </div>
              </>
            )}

            {/* DIMENSION PROPERTIES */}
            {single.type === 'dimension' && (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Dimension Type
                  </span>
                  <span className="font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {single.dimType ?? 'aligned'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Measured
                  </span>
                  <span className="font-mono font-semibold">
                    {single.dimType === 'angular'
                      ? `${(single.sweepAngle ?? 45).toFixed(1)}°`
                      : single.dimType === 'linear'
                      ? formatLength(
                          single.linearOrientation === 'horizontal'
                            ? Math.abs(single.p2.x - single.p1.x)
                            : Math.abs(single.p2.y - single.p1.y),
                          units
                        )
                      : formatLength(dist(single.p1, single.p2), units)}
                  </span>
                </div>
                {single.dimType === 'linear' && (
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs text-stone-500 dark:text-stone-400">
                      Orientation
                    </label>
                    <select
                      value={single.linearOrientation ?? 'horizontal'}
                      onChange={(e) =>
                        onUpdateEntity(
                          { ...single, linearOrientation: e.target.value as any },
                          'Change Linear Dimension Orientation'
                        )
                      }
                      className={`w-28 px-2 py-1 text-xs rounded border ${
                        darkMode
                          ? 'bg-stone-950 border-stone-700 text-stone-100'
                          : 'bg-stone-50 border-stone-300 text-stone-900'
                      }`}
                    >
                      <option value="horizontal">Horizontal</option>
                      <option value="vertical">Vertical</option>
                    </select>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Text Override
                  </label>
                  <input
                    type="text"
                    placeholder="Auto"
                    value={single.textOverride ?? ''}
                    onChange={(e) =>
                      onUpdateEntity(
                        {
                          ...single,
                          textOverride: e.target.value || undefined,
                        },
                        'Change Dimension Override'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
              </>
            )}

            {/* BLOCK / COMPONENT PROPERTIES */}
            {single.type === 'block' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Name
                  </label>
                  <input
                    type="text"
                    value={single.name}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, name: e.target.value },
                        'Rename Component'
                      )
                    }
                    className={`w-32 px-2 py-1 text-xs font-medium rounded border focus:outline-none focus:border-amber-600 ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>

                <LengthInput
                  label="Width"
                  inches={single.width}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, width: Math.max(4, val) },
                      'Change Component Width'
                    )
                  }
                  darkMode={darkMode}
                />

                <LengthInput
                  label="Depth"
                  inches={single.depth}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, depth: Math.max(4, val) },
                      'Change Component Depth'
                    )
                  }
                  darkMode={darkMode}
                />

                <LengthInput
                  label="Height (3D)"
                  inches={single.height}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, height: Math.max(2, val) },
                      'Change Component Height'
                    )
                  }
                  darkMode={darkMode}
                />

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Material Color
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={single.color || '#0d9488'}
                      onChange={(e) =>
                        onUpdateEntity(
                          { ...single, color: e.target.value },
                          'Change Component Color'
                        )
                      }
                      aria-label="Component Material Color"
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="text-[11px] font-mono text-stone-400">
                      {single.color}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Rotation (°)
                  </label>
                  <input
                    type="number"
                    step="15"
                    value={single.rotation}
                    onChange={(e) =>
                      onUpdateEntity(
                        {
                          ...single,
                          rotation: parseFloat(e.target.value) || 0,
                        },
                        'Change Component Rotation'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Scale
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10"
                    value={single.scale}
                    onChange={(e) =>
                      onUpdateEntity(
                        {
                          ...single,
                          scale: Math.max(
                            0.1,
                            parseFloat(e.target.value) || 1
                          ),
                        },
                        'Change Component Scale'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>

                <div className="pt-2 border-t border-stone-200 dark:border-stone-800 grid grid-cols-2 gap-1.5">
                  {onOpenBlockEditor && (
                    <button
                      type="button"
                      onClick={() => onOpenBlockEditor(single.blockId)}
                      className={`px-2 py-1.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-stone-950 border-stone-700 hover:border-amber-500 text-amber-400'
                          : 'bg-stone-50 border-stone-300 hover:border-amber-600 text-amber-700'
                      }`}
                      title="Edit Block Definition (BE / BEDIT) — updates all instances"
                    >
                      Edit Block (BE)
                    </button>
                  )}
                  {onExplodeSelected && (
                    <button
                      type="button"
                      onClick={onExplodeSelected}
                      className={`px-2 py-1.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-stone-950 border-stone-700 hover:border-amber-500 text-stone-300'
                          : 'bg-stone-50 border-stone-300 hover:border-amber-600 text-stone-700'
                      }`}
                      title="Explode Block (X / EXPLODE) into individual 2D primitives"
                    >
                      Explode (X)
                    </button>
                  )}
                </div>
              </>
            )}

            {/* FLOOR SLAB PROPERTIES (SB) */}
            {single.type === 'floor' && (
              <>
                {floorTypes.length > 0 && (
                  <div
                    className={`p-2.5 rounded-lg border space-y-2 ${
                      darkMode
                        ? 'bg-stone-950/70 border-stone-800'
                        : 'bg-stone-50 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Floor Type
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditTypeInlineOpen((v) => !v)}
                        className="text-[10px] font-semibold text-amber-600 hover:underline cursor-pointer"
                      >
                        {editTypeInlineOpen ? 'Close Type' : 'Edit Type…'}
                      </button>
                    </div>
                    <select
                      value={single.floorTypeId || floorTypes[0].id}
                      onChange={(e) => {
                        const ft = floorTypes.find((t) => t.id === e.target.value);
                        if (!ft) return;
                        onUpdateEntity(
                          {
                            ...single,
                            floorTypeId: ft.id,
                            thickness: ft.thickness,
                            material: ft.material,
                          },
                          `Set Floor Type: ${ft.name}`
                        );
                      }}
                      className={`w-full px-2 py-1 text-xs font-medium rounded border ${
                        darkMode
                          ? 'bg-stone-900 border-stone-700 text-stone-100'
                          : 'bg-white border-stone-300 text-stone-900'
                      }`}
                    >
                      {floorTypes.map((ft) => (
                        <option key={ft.id} value={ft.id}>
                          {ft.name}
                        </option>
                      ))}
                    </select>

                    {editTypeInlineOpen && onUpdateFloorType && (() => {
                      const ft =
                        floorTypes.find(
                          (t) => t.id === (single.floorTypeId || floorTypes[0].id)
                        ) || floorTypes[0];
                      return (
                        <div className="pt-2 border-t border-stone-500/20 space-y-2">
                          <div className="text-[10px] text-amber-600 font-semibold">
                            Type Properties (Updates all {ft.name} floors)
                          </div>
                          <LengthInput
                            label="Type Thickness"
                            inches={ft.thickness}
                            units={units}
                            onChange={(val) =>
                              onUpdateFloorType({
                                ...ft,
                                thickness: Math.max(2, val),
                              })
                            }
                            darkMode={darkMode}
                          />
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Slab Area
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatArea(polygonArea(single.polygon), units)}
                  </span>
                </div>

                <LengthInput
                  label="Slab Thickness"
                  inches={single.thickness}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, thickness: Math.max(1, val) },
                      'Change Floor Thickness'
                    )
                  }
                  darkMode={darkMode}
                />

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Finish Material
                  </label>
                  <select
                    value={single.material}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, material: e.target.value as any },
                        'Change Floor Material'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  >
                    <option value="concrete">Concrete</option>
                    <option value="wood">Hardwood</option>
                    <option value="stone">Stone Paver</option>
                    <option value="tile">Ceramic Tile</option>
                  </select>
                </div>

                <div className="pt-1.5 border-t border-stone-500/20 space-y-1">
                  <button
                    type="button"
                    data-testid="snap-floor-exterior-finish-btn"
                    onClick={() => {
                      const levelWalls = allEntities.filter(
                        (e): e is import('../types/model').WallEntity =>
                          e.type === 'wall' &&
                          ((e.levelId || 'level-1') === (single.levelId || 'level-1') ||
                            (e.levelId || 'level-1') === 'level-1')
                      );
                      const snapped = snapFloorPolygonToWallExteriorFinish(
                        single,
                        levelWalls,
                        24
                      );
                      if (snapped.snappedEdges > 0 || snapped.snappedVertices > 0) {
                        onUpdateEntity(
                          { ...single, polygon: snapped.polygon },
                          'Snap Floor Slab to Wall Exterior Finish'
                        );
                      }
                    }}
                    className={`w-full py-1.5 px-2.5 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <span>Snap Edges to Wall Ext. Finish</span>
                  </button>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
                    Drag any blue corner or edge handle in 2D Plan to snap directly onto a wall&apos;s exterior finish line.
                  </p>
                </div>
              </>
            )}

            {/* ROOF PROPERTIES (RF) */}
            {(single.type === 'roof' ||
              single.type === 'skylight' ||
              single.type === 'dormer' ||
              single.type === 'sweep' ||
              single.type === 'balcony' ||
              single.type === 'railing' ||
              single.type === 'wall') && (
              <RoofFacadeProperties
                entity={single}
                allEntities={allEntities}
                levels={levels}
                units={units}
                darkMode={darkMode}
                onUpdateEntity={onUpdateEntity}
                onAttachWallsToRoof={onAttachWallsToRoof}
              />
            )}

            {/* CAMERA (CAM) */}
            {single.type === 'camera' && (
              <CameraProperties cam={single} units={units} darkMode={darkMode} onUpdate={(next, label) => onUpdateEntity(next, label)} onOpen={onOpenCamera} />
            )}

            {/* STRUCTURE (columns, footings, beams, rebar, joints, loads, sections; structural extras of walls / slabs / openings) */}
            {['column', 'footing', 'beam', 'beamsystem', 'rebar', 'areareinf', 'connection', 'sjoint', 'load', 'section', 'truss', 'wall', 'floor', 'door', 'window', 'wallopening'].includes(single.type) && (
              <StructuralProperties
                entity={single}
                model={{ entities: allEntities, levels, settings, structureJoins }}
                levels={levels}
                units={units}
                darkMode={darkMode}
                onUpdateEntity={onUpdateEntity}
                onAction={(a, id) => onStructuralAction?.(a, id)}
              />
            )}

            {/* MEP SYSTEMS RUN PROPERTIES (Plumbing Pipe / Electrical Conduit / HVAC Duct) */}
            {single.type === 'meprun' && (
              <div
                className={`p-2.5 rounded-lg border space-y-2 ${
                  darkMode
                    ? 'bg-stone-950/50 border-stone-800'
                    : 'bg-stone-50 border-stone-200/80'
                }`}
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  MEP {single.discipline.toUpperCase()} Run
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">Total Length</span>
                  <span className="font-mono font-medium">
                    {formatLength(mepRunTotalLength(single), units)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">System</label>
                  <select
                    aria-label="MEP System Type"
                    value={single.systemType}
                    onChange={(e) => {
                      const nextSys = e.target.value as MepSystemType;
                      const meta = MEP_SYSTEM_META[nextSys];
                      onUpdateEntity(
                        {
                          ...single,
                          systemType: nextSys,
                          layer: meta.layer,
                          label: formatMepRunTag(nextSys, single.shape, single.size, single.height),
                        },
                        'Change MEP System'
                      );
                    }}
                    className={`w-36 px-2 py-1 text-xs rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-white border-stone-300 text-stone-900'
                    }`}
                  >
                    {getSystemsForDiscipline(single.discipline).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                {single.discipline === 'hvac' && (
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs text-stone-500 dark:text-stone-400">Shape</label>
                    <select
                      aria-label="Duct Shape"
                      value={single.shape}
                      onChange={(e) => {
                        const nextShape = e.target.value as 'round' | 'rectangular';
                        const nextH = nextShape === 'rectangular' ? single.height ?? 10 : undefined;
                        onUpdateEntity(
                          {
                            ...single,
                            shape: nextShape,
                            height: nextH,
                            label: formatMepRunTag(single.systemType, nextShape, single.size, nextH),
                          },
                          'Change Duct Shape'
                        );
                      }}
                      className={`w-32 px-2 py-1 text-xs rounded border ${
                        darkMode
                          ? 'bg-stone-950 border-stone-700 text-stone-100'
                          : 'bg-white border-stone-300 text-stone-900'
                      }`}
                    >
                      <option value="rectangular">Rectangular</option>
                      <option value="round">Round</option>
                    </select>
                  </div>
                )}
                <LengthInput
                  label={single.shape === 'rectangular' ? 'Width' : 'Diameter'}
                  inches={single.size}
                  units={units}
                  onChange={(val) => {
                    const nextSize = Math.max(0.5, val);
                    onUpdateEntity(
                      {
                        ...single,
                        size: nextSize,
                        label: formatMepRunTag(single.systemType, single.shape, nextSize, single.height),
                      },
                      'Change MEP Size'
                    );
                  }}
                  darkMode={darkMode}
                />
                {single.shape === 'rectangular' && (
                  <LengthInput
                    label="Duct Height"
                    inches={single.height ?? 10}
                    units={units}
                    onChange={(val) => {
                      const nextH = Math.max(4, val);
                      onUpdateEntity(
                        {
                          ...single,
                          height: nextH,
                          label: formatMepRunTag(single.systemType, single.shape, single.size, nextH),
                        },
                        'Change Duct Height'
                      );
                    }}
                    darkMode={darkMode}
                  />
                )}
                <LengthInput
                  label="Elevation"
                  inches={single.elevationOffset}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, elevationOffset: val },
                      'Change MEP Elevation'
                    )
                  }
                  darkMode={darkMode}
                />
              </div>
            )}

            {/* STAIR PROPERTIES (ST) */}
            {single.type === 'stair' && (
              <>
                {levels.length > 0 && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs text-stone-500 dark:text-stone-400">
                        Base Level
                      </label>
                      <select
                        value={single.baseLevelId}
                        onChange={(e) => {
                          const baseLvl = levels.find((l) => l.id === e.target.value);
                          const topLvl = levels.find((l) => l.id === single.topLevelId);
                          const { runs, landings } = ensureStairRunsAndLandings(single, levels);
                          const rebuilt = createStairFromTemplate({
                            id: single.id,
                            origin: runs[0]?.start ?? single.start,
                            direction:
                              runs[0]
                                ? { x: runs[0].end.x - runs[0].start.x, y: runs[0].end.y - runs[0].start.y }
                                : { x: 1, y: 0 },
                            baseLevelId: e.target.value,
                            topLevelId: single.topLevelId,
                            baseElevation: baseLvl?.elevation ?? 0,
                            topElevation: topLvl?.elevation ?? 120,
                            baseOffset: single.baseOffset,
                            topOffset: single.topOffset,
                            width: single.width,
                            treadDepth: single.treadDepth,
                            maxRiserHeight: single.maxRiserHeight ?? 7.5,
                            shape: single.shape ?? (runs.length > 1 ? 'l-left' : 'straight'),
                            landingDepth: landings[0]?.depth ?? single.width,
                            landingWidth: landings[0]?.width,
                            wellGap: single.wellGap ?? 6,
                            cornerRadius: landings[0]?.cornerRadius,
                            intermediateStep: landings[0]?.intermediateStep,
                            constructionStyle: single.constructionStyle,
                            landingStructure: single.landingStructure,
                            landingThickness: single.landingThickness,
                            supportPosts: single.supportPosts,
                            railingStyle: single.railingStyle,
                            railingSide: single.railingSide,
                            cutFloorAbove: single.cutFloorAbove,
                            layer: single.layer,
                          });
                          onUpdateEntity(rebuilt, 'Change Stair Base Level');
                        }}
                        className={`w-32 px-2 py-1 text-xs rounded border ${
                          darkMode
                            ? 'bg-stone-950 border-stone-700 text-stone-100'
                            : 'bg-stone-50 border-stone-300 text-stone-900'
                        }`}
                      >
                        {levels.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs text-stone-500 dark:text-stone-400">
                        Top Level
                      </label>
                      <select
                        value={single.topLevelId}
                        onChange={(e) => {
                          const baseLvl = levels.find((l) => l.id === single.baseLevelId);
                          const topLvl = levels.find((l) => l.id === e.target.value);
                          const { runs, landings } = ensureStairRunsAndLandings(single, levels);
                          const rebuilt = createStairFromTemplate({
                            id: single.id,
                            origin: runs[0]?.start ?? single.start,
                            direction:
                              runs[0]
                                ? { x: runs[0].end.x - runs[0].start.x, y: runs[0].end.y - runs[0].start.y }
                                : { x: 1, y: 0 },
                            baseLevelId: single.baseLevelId,
                            topLevelId: e.target.value,
                            baseElevation: baseLvl?.elevation ?? 0,
                            topElevation: topLvl?.elevation ?? 120,
                            baseOffset: single.baseOffset,
                            topOffset: single.topOffset,
                            width: single.width,
                            treadDepth: single.treadDepth,
                            maxRiserHeight: single.maxRiserHeight ?? 7.5,
                            shape: single.shape ?? (runs.length > 1 ? 'l-left' : 'straight'),
                            landingDepth: landings[0]?.depth ?? single.width,
                            landingWidth: landings[0]?.width,
                            wellGap: single.wellGap ?? 6,
                            cornerRadius: landings[0]?.cornerRadius,
                            intermediateStep: landings[0]?.intermediateStep,
                            constructionStyle: single.constructionStyle,
                            landingStructure: single.landingStructure,
                            landingThickness: single.landingThickness,
                            supportPosts: single.supportPosts,
                            railingStyle: single.railingStyle,
                            railingSide: single.railingSide,
                            cutFloorAbove: single.cutFloorAbove,
                            layer: single.layer,
                          });
                          onUpdateEntity(rebuilt, 'Change Stair Top Level');
                        }}
                        className={`w-32 px-2 py-1 text-xs rounded border ${
                          darkMode
                            ? 'bg-stone-950 border-stone-700 text-stone-100'
                            : 'bg-stone-50 border-stone-300 text-stone-900'
                        }`}
                      >
                        {levels.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="p-2 rounded border border-amber-500/30 bg-amber-500/5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-stone-500 dark:text-stone-400">
                      Auto Risers:
                    </span>
                    <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                      {single.numRisers} Risers @ {single.riserHeight.toFixed(2)}&quot;
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 dark:text-stone-400">
                      Run Length:
                    </span>
                    <span className="font-mono">
                      {formatLength(dist(single.start, single.end), units)}
                    </span>
                  </div>
                </div>

                <LengthInput
                  label="Run Width"
                  inches={single.width}
                  units={units}
                  onChange={(val) => {
                    const nextW = Math.max(24, val);
                    const { runs, landings, baseElevation, topElevation } = ensureStairRunsAndLandings(single, levels);
                    const rebuilt = createStairFromTemplate({
                      id: single.id,
                      origin: runs[0]?.start ?? single.start,
                      direction:
                        runs[0]
                          ? { x: runs[0].end.x - runs[0].start.x, y: runs[0].end.y - runs[0].start.y }
                          : { x: 1, y: 0 },
                      baseLevelId: single.baseLevelId,
                      topLevelId: single.topLevelId,
                      baseElevation,
                      topElevation,
                      width: nextW,
                      treadDepth: single.treadDepth,
                      desiredRisers: single.numRisers,
                      shape: single.shape ?? (runs.length > 1 ? 'l-left' : 'straight'),
                      splitRiser: landings[0]?.afterRiser,
                      landingDepth: Math.max(nextW, landings[0]?.depth ?? nextW),
                      landingWidth: landings[0]?.width,
                      wellGap: single.wellGap ?? 6,
                      cornerRadius: landings[0]?.cornerRadius,
                      intermediateStep: landings[0]?.intermediateStep,
                      constructionStyle: single.constructionStyle,
                      landingStructure: single.landingStructure,
                      landingThickness: single.landingThickness,
                      supportPosts: single.supportPosts,
                      railingStyle: single.railingStyle,
                      railingSide: single.railingSide,
                      cutFloorAbove: single.cutFloorAbove,
                      layer: single.layer,
                    });
                    onUpdateEntity(rebuilt, 'Change Stair Width');
                  }}
                  darkMode={darkMode}
                />

                <LengthInput
                  label="Tread Depth"
                  inches={single.treadDepth}
                  units={units}
                  onChange={(val) => {
                    const nextTd = Math.max(9, val);
                    const { runs, landings, baseElevation, topElevation } = ensureStairRunsAndLandings(single, levels);
                    const rebuilt = createStairFromTemplate({
                      id: single.id,
                      origin: runs[0]?.start ?? single.start,
                      direction:
                        runs[0]
                          ? { x: runs[0].end.x - runs[0].start.x, y: runs[0].end.y - runs[0].start.y }
                          : { x: 1, y: 0 },
                      baseLevelId: single.baseLevelId,
                      topLevelId: single.topLevelId,
                      baseElevation,
                      topElevation,
                      width: single.width,
                      treadDepth: nextTd,
                      desiredRisers: single.numRisers,
                      shape: single.shape ?? (runs.length > 1 ? 'l-left' : 'straight'),
                      splitRiser: landings[0]?.afterRiser,
                      landingDepth: landings[0]?.depth ?? single.width,
                      landingWidth: landings[0]?.width,
                      wellGap: single.wellGap ?? 6,
                      cornerRadius: landings[0]?.cornerRadius,
                      intermediateStep: landings[0]?.intermediateStep,
                      constructionStyle: single.constructionStyle,
                      landingStructure: single.landingStructure,
                      landingThickness: single.landingThickness,
                      supportPosts: single.supportPosts,
                      railingStyle: single.railingStyle,
                      railingSide: single.railingSide,
                      cutFloorAbove: single.cutFloorAbove,
                      layer: single.layer,
                    });
                    onUpdateEntity(rebuilt, 'Change Stair Tread Depth');
                  }}
                  darkMode={darkMode}
                />

                <StairPropertiesPanel
                  stair={single}
                  levels={levels}
                  units={units}
                  onUpdateStair={(updated) => onUpdateEntity(updated, 'Update Stair & Landing')}
                />
              </>
            )}

            {/* COLUMN PROPERTIES (CL - Type vs Instance) */}
            {single.type === 'column' && (
              <>
                {columnTypes.length > 0 && (
                  <div
                    className={`p-2.5 rounded-lg border space-y-2 ${
                      darkMode
                        ? 'bg-stone-950/70 border-stone-800'
                        : 'bg-stone-50 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Column Type
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditTypeInlineOpen((v) => !v)}
                        className="text-[10px] font-semibold text-amber-600 hover:underline cursor-pointer"
                      >
                        {editTypeInlineOpen ? 'Close Type' : 'Edit Type…'}
                      </button>
                    </div>
                    <select
                      value={single.columnTypeId || columnTypes[0].id}
                      onChange={(e) => {
                        const ct = columnTypes.find((t) => t.id === e.target.value);
                        if (!ct) return;
                        onUpdateEntity(
                          {
                            ...single,
                            columnTypeId: ct.id,
                            shape: ct.shape,
                            width: ct.width,
                            depth: ct.depth,
                            color: ct.color,
                          },
                          `Set Column Type: ${ct.name}`
                        );
                      }}
                      className={`w-full px-2 py-1 text-xs font-medium rounded border ${
                        darkMode
                          ? 'bg-stone-900 border-stone-700 text-stone-100'
                          : 'bg-white border-stone-300 text-stone-900'
                      }`}
                    >
                      {columnTypes.map((ct) => (
                        <option key={ct.id} value={ct.id}>
                          {ct.name}
                        </option>
                      ))}
                    </select>

                    {editTypeInlineOpen && onUpdateColumnType && (() => {
                      const ct =
                        columnTypes.find(
                          (t) => t.id === (single.columnTypeId || columnTypes[0].id)
                        ) || columnTypes[0];
                      return (
                        <div className="pt-2 border-t border-stone-500/20 space-y-2">
                          <div className="text-[10px] text-amber-600 font-semibold">
                            Type Size (Updates all {ct.name} columns)
                          </div>
                          <LengthInput
                            label={ct.shape === 'round' ? 'Diameter' : 'Type Width'}
                            inches={ct.width}
                            units={units}
                            onChange={(val) =>
                              onUpdateColumnType({
                                ...ct,
                                width: Math.max(4, val),
                                depth:
                                  ct.shape === 'round' ? Math.max(4, val) : ct.depth,
                              })
                            }
                            darkMode={darkMode}
                          />
                          {ct.shape === 'rectangular' && (
                            <LengthInput
                              label="Type Depth"
                              inches={ct.depth}
                              units={units}
                              onChange={(val) =>
                                onUpdateColumnType({
                                  ...ct,
                                  depth: Math.max(4, val),
                                })
                              }
                              darkMode={darkMode}
                            />
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 pt-1">
                  Instance Properties
                </div>
                <LengthInput
                  label={single.shape === 'round' ? 'Diameter' : 'Width'}
                  inches={single.width}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      {
                        ...single,
                        width: Math.max(4, val),
                        depth: single.shape === 'round' ? Math.max(4, val) : single.depth,
                      },
                      'Change Column Width'
                    )
                  }
                  darkMode={darkMode}
                />
                {single.shape === 'rectangular' && (
                  <LengthInput
                    label="Depth"
                    inches={single.depth}
                    units={units}
                    onChange={(val) =>
                      onUpdateEntity(
                        { ...single, depth: Math.max(4, val) },
                        'Change Column Depth'
                      )
                    }
                    darkMode={darkMode}
                  />
                )}
                <LengthInput
                  label="Height (3D)"
                  inches={single.height}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, height: Math.max(12, val) },
                      'Change Column Height'
                    )
                  }
                  darkMode={darkMode}
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Rotation (°)
                  </label>
                  <input
                    type="number"
                    step="15"
                    value={single.rotation}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, rotation: parseFloat(e.target.value) || 0 },
                        'Rotate Column'
                      )
                    }
                    className={`w-28 px-2 py-1 text-xs font-mono text-right rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
              </>
            )}

            {/* GRID PROPERTIES (GR) */}
            {single.type === 'grid' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    Bubble Label
                  </label>
                  <input
                    type="text"
                    value={single.label}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, label: e.target.value.toUpperCase() },
                        'Rename Grid Line'
                      )
                    }
                    className={`w-24 px-2 py-1 text-xs font-mono font-bold text-center rounded border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Show Start Bubble
                  </span>
                  <input
                    type="checkbox"
                    checked={single.showBubbleStart !== false}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, showBubbleStart: e.target.checked },
                        'Toggle Grid Bubble'
                      )
                    }
                    className="w-4 h-4 accent-amber-600"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Show End Bubble
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(single.showBubbleEnd)}
                    onChange={(e) =>
                      onUpdateEntity(
                        { ...single, showBubbleEnd: e.target.checked },
                        'Toggle Grid End Bubble'
                      )
                    }
                    className="w-4 h-4 accent-amber-600"
                  />
                </div>
              </>
            )}

            {/* CUSTOM / REGISTERED ELEMENT PROPERTIES (e.g. TestBox & AI Custom 3D BIM) */}
            {single.type === 'custom' && (
              <>
                {single.customCategory === 'ai-3d-bim' && (
                  <div className="space-y-2 pb-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                          darkMode
                            ? 'bg-amber-900/40 text-amber-300 border border-amber-700/50'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {single.bimCategory || 'architecture'} BIM
                      </span>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400">
                        {Array.isArray(single.parts) ? `${single.parts.length} 3D parts` : '3D Solid'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-stone-600 dark:text-stone-300">
                        Name
                      </label>
                      <input
                        type="text"
                        value={single.name || ''}
                        onChange={(e) =>
                          onUpdateEntity(
                            { ...single, name: e.target.value },
                            'Rename Custom 3D BIM'
                          )
                        }
                        className={`w-36 px-2 py-1 text-xs font-medium rounded border focus:outline-none focus:border-amber-600 ${
                          darkMode
                            ? 'bg-stone-950 border-stone-700 text-stone-100'
                            : 'bg-stone-50 border-stone-300 text-stone-900'
                        }`}
                      />
                    </div>

                    {single.description && (
                      <p className="text-[11px] leading-snug text-stone-500 dark:text-stone-400">
                        {single.description}
                      </p>
                    )}
                  </div>
                )}

                {/* Instance Parameter: testParam (required by Acceptance Check 1!) */}
                {single.customCategory === 'test-box' && (
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Test Parameter
                    </label>
                    <input
                      type="text"
                      value={single.testParam || ''}
                      onChange={(e) =>
                        onUpdateEntity(
                          { ...single, testParam: e.target.value },
                          'Edit TestBox Parameter'
                        )
                      }
                      className={`w-32 px-2 py-1 text-xs font-medium rounded border focus:outline-none focus:border-amber-600 ${
                        darkMode
                          ? 'bg-stone-950 border-stone-700 text-stone-100'
                          : 'bg-stone-50 border-stone-300 text-stone-900'
                      }`}
                    />
                  </div>
                )}

                <LengthInput
                  label="Width"
                  inches={single.width || 36}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, width: Math.max(6, val) },
                      'Change Width'
                    )
                  }
                  darkMode={darkMode}
                />

                <LengthInput
                  label="Depth"
                  inches={single.depth || 36}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, depth: Math.max(6, val) },
                      'Change Depth'
                    )
                  }
                  darkMode={darkMode}
                />

                <LengthInput
                  label="Height (3D)"
                  inches={single.height || 48}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, height: Math.max(6, val) },
                      'Change Height'
                    )
                  }
                  darkMode={darkMode}
                />

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-300">
                    Rotation (°)
                  </label>
                  <input
                    type="number"
                    step={15}
                    value={Math.round(single.rotation || 0)}
                    onChange={(e) => {
                      const deg = Number(e.target.value);
                      if (Number.isFinite(deg)) {
                        onUpdateEntity(
                          { ...single, rotation: ((deg % 360) + 360) % 360 },
                          'Rotate Custom 3D BIM'
                        );
                      }
                    }}
                    className={`w-24 px-2 py-1 text-xs font-medium rounded border focus:outline-none focus:border-amber-600 ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                </div>

                <LengthInput
                  label="Elevation Offset"
                  inches={single.elevationOffset || 0}
                  units={units}
                  onChange={(val) =>
                    onUpdateEntity(
                      { ...single, elevationOffset: val },
                      'Change Elevation Offset'
                    )
                  }
                  darkMode={darkMode}
                />
              </>
            )}
          </div>
        )}
          </div>
        )}
      </div>
      )}

      {/* TAB 3: SAVED VIEWS */}
      {currentTab === 'views' && (
        <div
          data-testid="sidebar-pane-views"
          className="flex-1 overflow-y-auto min-h-0"
        >
          {viewsSlot}
        </div>
      )}

      {/* TAB 2: REVIT-STYLE GROUPED LAYERS + FLOOR & ROOF PLAN BROWSER */}
      {currentTab === 'layers' && (
      <div
        data-testid="sidebar-pane-layers"
        className="flex-1 flex flex-col min-h-0"
      >
        {/* Floor & Roof Plans Quick Access (1st Floor, 2nd Floor, Roof Plan) */}
        {(onSelectLevelPlan || onOpenRoofPlan) && (
          <div
            data-testid="layers-plans-browser"
            className={`px-2.5 py-2 border-b space-y-1.5 shrink-0 ${
              darkMode
                ? 'bg-stone-900/90 border-stone-800'
                : 'bg-amber-50/40 border-stone-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                Floor &amp; Roof Plans
              </span>
              <div className="flex items-center gap-2">
                {onOpenLevelModal && (
                  <button
                    type="button"
                    onClick={onOpenLevelModal}
                    className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Levels…
                  </button>
                )}
                {onOpenPlanesModal && (
                  <button
                    type="button"
                    onClick={onOpenPlanesModal}
                    className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Planes{refPlanesCount > 0 ? ` (${refPlanesCount})` : '…'}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              {[...levels]
                .sort((a, b) => a.elevation - b.elevation)
                .map((lvl) => {
                  const isPlanActive =
                    (viewMode === '2d' || viewMode === 'split') && activeLevelId === lvl.id;
                  const displayName =
                    lvl.id === 'level-1'
                      ? '1st Floor Plan'
                      : lvl.id === 'level-2'
                      ? '2nd Floor Plan'
                      : lvl.id === 'level-roof'
                      ? 'Roof Level (2D Edit)'
                      : `${lvl.name} Plan`;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      data-testid={`plan-level-${lvl.id}`}
                      onClick={() => onSelectLevelPlan?.(lvl.id)}
                      className={`w-full flex items-center justify-between px-2 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                        isPlanActive
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : darkMode
                          ? 'bg-stone-950/70 border-stone-800 text-stone-200 hover:border-amber-600/60'
                          : 'bg-white border-stone-200 text-stone-800 hover:border-amber-500'
                      }`}
                    >
                      <span className="truncate">{displayName}</span>
                      <span
                        className={`text-[10px] font-mono ${
                          isPlanActive ? 'text-amber-100' : 'text-stone-400'
                        }`}
                      >
                        {formatLength(lvl.elevation, units)}
                      </span>
                    </button>
                  );
                })}

              {onOpenRoofPlan && (
                <button
                  type="button"
                  data-testid="plan-roof-view"
                  onClick={onOpenRoofPlan}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                    viewMode === 'roofplan'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : darkMode
                      ? 'bg-stone-950/70 border-stone-800 text-stone-200 hover:border-amber-600/60'
                      : 'bg-white border-stone-200 text-stone-800 hover:border-amber-500'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Home className="w-3 h-3 shrink-0" />
                    Roof Plan View
                  </span>
                  <span
                    className={`text-[10px] font-mono ${
                      viewMode === 'roofplan' ? 'text-amber-100' : 'text-stone-400'
                    }`}
                  >
                    RP
                  </span>
                </button>
              )}
            </div>

            {onConnectFloor1Walls && (
              <div className="pt-1 border-t border-stone-500/15 space-y-1">
                <div className="text-[9px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1">
                  <Link2 className="w-2.5 h-2.5" />
                  Connect Floor 1 Walls
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    data-testid="connect-f1-to-f2"
                    onClick={() => onConnectFloor1Walls('level-2')}
                    className={`px-1.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-200 hover:border-amber-500 hover:text-amber-300'
                        : 'bg-white border-stone-300 text-stone-700 hover:border-amber-600 hover:text-amber-700'
                    }`}
                  >
                    F1 → Floor 2
                  </button>
                  <button
                    type="button"
                    data-testid="connect-f1-to-roof"
                    onClick={() => onConnectFloor1Walls('level-roof')}
                    className={`px-1.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-200 hover:border-amber-500 hover:text-amber-300'
                        : 'bg-white border-stone-300 text-stone-700 hover:border-amber-600 hover:text-amber-700'
                    }`}
                  >
                    F1 → F2 &amp; Roof
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  {onAddUpperFloorSlab && (
                    <button
                      type="button"
                      data-testid="layers-add-floor2-slab"
                      onClick={() =>
                        onAddUpperFloorSlab(
                          activeLevelId === 'level-1' ? 'level-2' : activeLevelId
                        )
                      }
                      className={`px-1.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-amber-950/50 border-amber-700 text-amber-200 hover:bg-amber-900'
                          : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      + Add 2nd Floor Slab
                    </button>
                  )}
                  {onConnectRoofToParapet && (
                    <button
                      type="button"
                      data-testid="layers-connect-parapet"
                      onClick={() => onConnectRoofToParapet(36)}
                      className={`px-1.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200 hover:bg-emerald-900'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      Roof → Parapet Top
                    </button>
                  )}
                </div>
                {onOpenWallSection && (
                  <button
                    type="button"
                    data-testid="layers-open-wall-section"
                    onClick={() => onOpenWallSection()}
                    className={`w-full px-1.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-sky-950/50 border-sky-700 text-sky-200 hover:bg-sky-900'
                        : 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
                    }`}
                  >
                    Create Detailed Wall Section (WSEC)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Revit Discipline Filter & Search Bar */}
        <div
          className={`px-2.5 py-2 border-b space-y-1.5 shrink-0 ${
            darkMode
              ? 'bg-stone-950/60 border-stone-800'
              : 'bg-stone-50 border-stone-200'
          }`}
        >
          <div
            role="tablist"
            aria-label="Revit Layer Discipline Filter"
            className={`grid grid-cols-4 gap-0.5 p-0.5 rounded-md border text-[10px] font-semibold ${
              darkMode
                ? 'bg-stone-900 border-stone-800'
                : 'bg-white border-stone-200'
            }`}
          >
            {(
              [
                ['all', 'All'],
                ['model', 'Model'],
                ['annotation', 'Annot.'],
                ['analytical', 'Analyt.'],
              ] as const
            ).map(([disc, label]) => (
              <button
                key={disc}
                type="button"
                role="tab"
                aria-selected={layerDiscipline === disc}
                data-testid={`layer-filter-${disc}`}
                onClick={() => setLayerDiscipline(disc)}
                className={`py-1 rounded text-center transition-colors cursor-pointer ${
                  layerDiscipline === disc
                    ? 'bg-amber-600 text-white shadow-xs'
                    : darkMode
                    ? 'text-stone-400 hover:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex items-center">
            <Search className="w-3 h-3 text-stone-400 absolute left-2 pointer-events-none" />
            <input
              type="search"
              value={layerSearch}
              onChange={(e) => setLayerSearch(e.target.value)}
              placeholder="Filter Revit categories or codes…"
              aria-label="Filter Revit layer categories"
              className={`w-full pl-6 pr-2 py-1 text-[11px] rounded border focus:outline-none focus:border-amber-600 ${
                darkMode
                  ? 'bg-stone-900 border-stone-700 text-stone-100 placeholder:text-stone-500'
                  : 'bg-white border-stone-300 text-stone-900 placeholder:text-stone-400'
              }`}
            />
          </div>
        </div>

        <div className="p-2.5 space-y-2 overflow-y-auto flex-1">
          {groupedLayers
            .filter(
              ({ group }) =>
                layerDiscipline === 'all' || group.discipline === layerDiscipline
            )
            .map(({ group, layers: groupLayers }) => {
              const q = layerSearch.trim().toLowerCase();
              const visibleItems = q
                ? groupLayers.filter((l) => {
                    const cat = getRevitCategoryLabel(l).toLowerCase();
                    return (
                      cat.includes(q) ||
                      l.name.toLowerCase().includes(q) ||
                      group.label.toLowerCase().includes(q)
                    );
                  })
                : groupLayers;

              if (visibleItems.length === 0) return null;

              const isCollapsed = !!collapsedGroups[group.id] && !q;
              const visibleCount = visibleItems.filter((l) => l.visible).length;
              const allVisible = visibleCount === visibleItems.length;
              const allLocked = visibleItems.every((l) => l.locked);
              const hasActiveLayer = visibleItems.some((l) => l.id === activeLayer);

              return (
                <section
                  key={group.id}
                  data-testid={`revit-layer-group-${group.id}`}
                  aria-label={group.label}
                  className={`rounded-lg border overflow-hidden ${
                    darkMode
                      ? 'bg-stone-950/50 border-stone-800'
                      : 'bg-stone-50/70 border-stone-200'
                  }`}
                >
                  {/* Revit Category Group Header */}
                  <div
                    className={`px-2 py-1.5 flex items-center justify-between gap-1.5 border-b ${
                      isCollapsed ? 'border-b-0' : ''
                    } ${
                      darkMode
                        ? 'bg-stone-900 border-stone-800'
                        : 'bg-stone-100/90 border-stone-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [group.id]: !prev[group.id],
                        }))
                      }
                      aria-expanded={!isCollapsed}
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                      )}
                      <span className="text-[11px] font-bold tracking-tight truncate">
                        {group.label}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1 py-0.2 rounded shrink-0 ${
                          hasActiveLayer
                            ? 'bg-amber-600/15 text-amber-700 dark:text-amber-400 font-semibold'
                            : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {visibleCount}/{visibleItems.length}
                      </span>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`revit-group-vis-${group.id}`}
                        onClick={() =>
                          applyGroupBatch(
                            visibleItems,
                            (l) => ({ ...l, visible: !allVisible }),
                            `${allVisible ? 'Hide' : 'Show'} ${group.label}`
                          )
                        }
                        aria-label={`${allVisible ? 'Hide' : 'Show'} all layers in ${group.label}`}
                        title={`${allVisible ? 'Hide' : 'Show'} all ${group.shortLabel} categories`}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          allVisible
                            ? 'text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-800'
                            : visibleCount > 0
                            ? 'text-amber-600 hover:bg-stone-200 dark:hover:bg-stone-800'
                            : 'text-stone-400 dark:text-stone-600 hover:bg-stone-200 dark:hover:bg-stone-800'
                        }`}
                      >
                        {visibleCount > 0 ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        data-testid={`revit-group-lock-${group.id}`}
                        onClick={() =>
                          applyGroupBatch(
                            visibleItems,
                            (l) => ({ ...l, locked: !allLocked }),
                            `${allLocked ? 'Unlock' : 'Lock'} ${group.label}`
                          )
                        }
                        aria-label={`${allLocked ? 'Unlock' : 'Lock'} all layers in ${group.label}`}
                        title={`${allLocked ? 'Unlock' : 'Lock'} all ${group.shortLabel} categories`}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          allLocked
                            ? 'text-amber-600 hover:bg-stone-200 dark:hover:bg-stone-800'
                            : 'text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
                        }`}
                      >
                        {allLocked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Category Rows inside Group */}
                  {!isCollapsed && (
                    <div className="p-1.5 space-y-1">
                      {visibleItems.map((layer) => {
                        const isCurrent = activeLayer === layer.id;
                        const categoryLabel = getRevitCategoryLabel(layer);
                        const showCode = categoryLabel.toUpperCase() !== layer.name.toUpperCase();
                        return (
                          <div
                            key={layer.id}
                            className={`px-2 py-1.5 rounded-md border text-xs flex items-center justify-between gap-1.5 transition-colors ${
                              isCurrent
                                ? darkMode
                                  ? 'bg-amber-950/40 border-amber-700/80'
                                  : 'bg-amber-50 border-amber-400'
                                : darkMode
                                ? 'bg-stone-900/70 border-stone-800/80 hover:border-stone-700'
                                : 'bg-white border-stone-200/80 hover:border-stone-300'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <input
                                type="color"
                                value={layer.color}
                                onChange={(e) =>
                                  onUpdateLayer({ ...layer, color: e.target.value })
                                }
                                aria-label={`${layer.name} color`}
                                title={`Change color for ${categoryLabel} (${layer.name})`}
                                className="w-3.5 h-3.5 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                              />
                              <button
                                type="button"
                                onClick={() => onSetActiveLayer(layer.id)}
                                title={`Set ${categoryLabel} (${layer.name}) as current layer`}
                                className="min-w-0 flex-1 text-left cursor-pointer group"
                              >
                                <div className="flex items-center gap-1 min-w-0">
                                  <span
                                    className={`text-[11px] font-semibold truncate group-hover:text-amber-600 ${
                                      !layer.visible ? 'opacity-50 line-through' : ''
                                    }`}
                                  >
                                    {categoryLabel}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[9px] font-bold uppercase px-1 rounded bg-amber-600 text-white shrink-0">
                                      Active
                                    </span>
                                  )}
                                </div>
                                {showCode && (
                                  <div className="text-[10px] font-mono text-stone-500 dark:text-stone-400 leading-tight truncate">
                                    {layer.name}
                                  </div>
                                )}
                              </button>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateLayer({ ...layer, visible: !layer.visible })
                                }
                                aria-label={`Toggle visibility for layer ${layer.name}`}
                                title={
                                  layer.visible
                                    ? `Hide ${categoryLabel} (${layer.name})`
                                    : `Show ${categoryLabel} (${layer.name})`
                                }
                                className={`p-1 rounded transition-colors cursor-pointer ${
                                  layer.visible
                                    ? 'text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800'
                                    : 'text-stone-300 dark:text-stone-600 hover:bg-stone-200 dark:hover:bg-stone-800'
                                }`}
                              >
                                {layer.visible ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateLayer({ ...layer, locked: !layer.locked })
                                }
                                aria-label={`Toggle lock for layer ${layer.name}`}
                                title={
                                  layer.locked
                                    ? `Unlock ${categoryLabel} (${layer.name})`
                                    : `Lock ${categoryLabel} (${layer.name})`
                                }
                                className={`p-1 rounded transition-colors cursor-pointer ${
                                  layer.locked
                                    ? 'text-amber-600 hover:bg-stone-200 dark:hover:bg-stone-800'
                                    : 'text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
                                }`}
                              >
                                {layer.locked ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}

          {/* Add Custom Layer into a Revit Category Group */}
          {!showAddLayer ? (
            <button
              type="button"
              onClick={() => setShowAddLayer(true)}
              className="w-full py-1.5 text-xs font-medium text-amber-600 hover:text-amber-700 flex items-center justify-center gap-1 border border-dashed border-stone-300 dark:border-stone-700 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Layer</span>
            </button>
          ) : (
            <div className="p-2.5 rounded-lg border border-stone-300 dark:border-stone-700 space-y-2 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-stone-500 block">
                  Revit Category Group
                </label>
                <select
                  value={newLayerGroup}
                  onChange={(e) => setNewLayerGroup(e.target.value as RevitLayerGroupId)}
                  aria-label="New Layer Revit Group"
                  className={`w-full px-2 py-1 rounded border text-[11px] ${
                    darkMode
                      ? 'bg-stone-950 border-stone-700 text-stone-100'
                      : 'bg-white border-stone-300 text-stone-900'
                  }`}
                >
                  {REVIT_LAYER_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newLayerColor}
                  onChange={(e) => setNewLayerColor(e.target.value)}
                  className="w-5 h-5 rounded cursor-pointer"
                />
                <input
                  type="text"
                  placeholder="e.g. MILLWORK"
                  value={newLayerName}
                  onChange={(e) => setNewLayerName(e.target.value.toUpperCase())}
                  className={`flex-1 px-2 py-1 font-mono rounded border ${
                    darkMode
                      ? 'bg-stone-950 border-stone-700 text-stone-100'
                      : 'bg-white border-stone-300 text-stone-900'
                  }`}
                />
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddLayer(false)}
                  className="px-2 py-1 text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const raw = newLayerName.trim().toUpperCase();
                    if (raw) {
                      const groupMeta = REVIT_LAYER_GROUPS.find((g) => g.id === newLayerGroup);
                      const prefix = groupMeta?.defaultPrefix || '';
                      const finalName =
                        prefix && !raw.startsWith(prefix) && !raw.includes('-')
                          ? `${prefix}${raw}`
                          : raw;
                      onAddLayer(finalName, newLayerColor);
                      setNewLayerName('');
                      setShowAddLayer(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </aside>
  );
};
