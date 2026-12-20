import React, { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Save,
  Download,
  HelpCircle,
  Sun,
  Moon,
  FolderOpen,
  FilePlus2,
  Home,
  FileCode2,
  Image as ImageIcon,
  Box,
  ChevronDown,
  ChevronRight,
  Check,
  Layers,
  Eye,
  FileUp,
  FileText,
  Cuboid,
  Keyboard,
  SlidersHorizontal,
  ArrowLeft,
  PanelLeft,
  LayoutGrid,
  Sparkles,
  SquareDashed,
  Grid3x3,
} from 'lucide-react';
import {
  Discipline,
  ElevationDirection,
  LevelDefinition,
  UnitSystem,
  ViewMode,
} from '../types/model';
import { formatLength } from '../engine/geometry';
import type { WorkPlaneOption } from '../engine/refPlanes';

interface TopBarProps {
  projectName: string;
  onChangeProjectName: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveLocal: () => void;
  onNewBlankProject: () => void;
  onLoadSampleProject: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onImportDxf?: (file: File) => void;
  onExportDxf: (scope?: 'level' | 'all' | 'elevations') => void;
  onExportIfc?: () => void;
  onExportPdf?: () => void;
  onExport2dPng: () => void;
  onExport3dPng: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  elevationDir?: ElevationDirection;
  onOpenElevation?: (dir: ElevationDirection) => void;
  onOpenRoofPlan?: () => void;
  onOpenStructuralView?: (
    kind: 'foundationplan' | 'framingplan' | 'stsection',
    sectionId?: string
  ) => void;
  sections?: Array<{ id: string; name: string }>;
  discipline?: Discipline;
  onChangeDiscipline?: (d: Discipline) => void;
  levels?: LevelDefinition[];
  activeLevelId?: string;
  onSelectLevel?: (levelId: string) => void;
  onChangeActiveLevel?: (levelId: string) => void;
  onOpenLevelManager?: () => void;
  onOpenLevelModal?: () => void;
  onOpenPlanesModal?: () => void;
  refPlanesCount?: number;
  workPlaneOptions?: WorkPlaneOption[];
  activeWorkPlaneId?: string | null;
  onChangeWorkPlane?: (planeId: string) => void;
  showWorkPlaneGrid?: boolean;
  onToggleWorkPlaneGrid?: () => void;
  onOpenVisibilityModal?: () => void;
  units: UnitSystem;
  onToggleUnits: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenHelp: () => void;
  onOpenShortcuts?: () => void;
  onStartTour?: () => void;
  uiMode?: 'beginner' | 'pro';
  onToggleUiMode?: () => void;
  savedNotice: boolean;
  /** UI refinement options exposed inside the AF Logo dropdown -> Options */
  onOpenUiPreferences?: () => void;
  ribbonCollapsed?: boolean;
  onToggleRibbonCollapsed?: () => void;
  propertiesCollapsed?: boolean;
  onTogglePropertiesCollapsed?: () => void;
  viewCubeOn?: boolean;
  onToggleViewCube?: () => void;
  aiDrawerOpen?: boolean;
  onToggleAiDrawer?: () => void;
}

type AfMenuSection = 'main' | 'export' | 'options';

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onChangeProjectName,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSaveLocal,
  onNewBlankProject,
  onLoadSampleProject,
  onExportJson,
  onImportJson,
  onImportDxf,
  onExportDxf,
  onExportIfc,
  onExportPdf,
  onExport2dPng,
  onExport3dPng,
  viewMode,
  onChangeViewMode,
  discipline = 'combined',
  onChangeDiscipline,
  levels = [],
  activeLevelId = 'level-1',
  onSelectLevel,
  onChangeActiveLevel,
  onOpenLevelManager,
  onOpenLevelModal,
  onOpenPlanesModal,
  refPlanesCount = 0,
  workPlaneOptions = [],
  activeWorkPlaneId = 'wp-level',
  onChangeWorkPlane,
  showWorkPlaneGrid = false,
  onToggleWorkPlaneGrid,
  onOpenVisibilityModal,
  units,
  onToggleUnits,
  darkMode,
  onToggleDarkMode,
  onOpenHelp,
  onOpenShortcuts,
  onStartTour,
  uiMode = 'beginner',
  onToggleUiMode,
  savedNotice,
  onOpenUiPreferences,
  ribbonCollapsed = false,
  onToggleRibbonCollapsed,
  propertiesCollapsed = false,
  onTogglePropertiesCollapsed,
  viewCubeOn = true,
  onToggleViewCube,
  aiDrawerOpen = false,
  onToggleAiDrawer,
}) => {
  const [afMenuOpen, setAfMenuOpen] = useState(false);
  const [afSection, setAfSection] = useState<AfMenuSection>('main');
  const afBtnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dxfInputRef = useRef<HTMLInputElement>(null);

  const handleLevelChange = onChangeActiveLevel || onSelectLevel;
  const handleOpenLevelDialog = onOpenLevelModal || onOpenLevelManager;

  useEffect(() => {
    if (!afMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAfMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [afMenuOpen]);

  const closeMenu = () => {
    setAfMenuOpen(false);
    setAfSection('main');
  };

  const toggleAfMenu = () => {
    setAfMenuOpen((prev) => {
      if (!prev) setAfSection('main');
      return !prev;
    });
  };

  const menuRect = afBtnRef.current?.getBoundingClientRect();

  return (
    <header
      className={`h-11 md:h-12 px-2.5 md:px-3.5 border-b flex items-center justify-between gap-2 md:gap-3 select-none shrink-0 z-30 overflow-x-auto max-w-full ${
        darkMode
          ? 'bg-stone-900 border-stone-800 text-stone-100'
          : 'bg-white border-stone-200 text-stone-900'
      }`}
    >
      {/* Left: Clickable AF Logo Application Menu + Project Name + Undo/Redo */}
      <div className="flex items-center gap-2 shrink-0 min-w-0">
        <div className="relative shrink-0">
          <button
            ref={afBtnRef}
            type="button"
            onClick={toggleAfMenu}
            data-testid="af-logo-menu-btn"
            aria-haspopup="menu"
            aria-expanded={afMenuOpen}
            aria-label="ARCHIFORMA Application Menu (Save, Export, Shortcuts, Download, Options)"
            title="ARCHIFORMA Menu — Save, Export, Keyboard Shortcuts, Download & Options"
            className={`h-8 px-2 rounded-md flex items-center gap-1.5 font-bold text-xs tracking-wider transition-colors cursor-pointer shrink-0 ${
              afMenuOpen
                ? 'bg-amber-700 text-white ring-2 ring-amber-500/40'
                : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
            }`}
          >
            <span>AF</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                afMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {afMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={closeMenu}
              />
              <div
                role="menu"
                aria-label="ARCHIFORMA Application Menu"
                data-testid="af-logo-dropdown"
                style={{
                  top: (menuRect?.bottom ?? 46) + 6,
                  left: Math.max(8, menuRect?.left ?? 12),
                }}
                className={`fixed w-76 max-w-[calc(100vw-16px)] max-h-[82vh] overflow-y-auto rounded-xl border shadow-2xl z-50 text-xs ${
                  darkMode
                    ? 'bg-stone-900 border-stone-700 text-stone-100'
                    : 'bg-white border-stone-200 text-stone-800'
                }`}
              >
                {/* Dropdown Top Navigation Strip */}
                <div
                  className={`flex items-center justify-between px-3 py-2 border-b ${
                    darkMode
                      ? 'bg-stone-950/70 border-stone-800'
                      : 'bg-stone-50 border-stone-200'
                  }`}
                >
                  {afSection === 'main' ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold tracking-tight text-sm text-amber-600 dark:text-amber-400">
                        ARCHIFORMA
                      </span>
                      <span className="text-[11px] text-stone-500 truncate">
                        · {projectName}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAfSection('main')}
                      className={`flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                        darkMode
                          ? 'text-stone-200 hover:text-amber-400'
                          : 'text-stone-700 hover:text-amber-700'
                      }`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>
                        {afSection === 'export'
                          ? 'Back · Export'
                          : 'Back · UI Options'}
                      </span>
                    </button>
                  )}
                </div>

                {/* MAIN MENU VIEW */}
                {afSection === 'main' && (
                  <div className="py-1.5">
                    {/* 1. SAVE & PROJECT */}
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Save &amp; Project
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSaveLocal();
                        closeMenu();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {savedNotice ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Save className="w-4 h-4 text-amber-600" />
                        )}
                        <span className="font-medium">
                          {savedNotice ? 'Saved to Browser' : 'Save Project'}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono text-stone-500">
                        Ctrl+S
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExportJson();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <Save className="w-4 h-4 text-stone-500" />
                      <span>Save As File (.json)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        fileInputRef.current?.click();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <FolderOpen className="w-4 h-4 text-stone-500" />
                      <span>Open Project (.json)…</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        dxfInputRef.current?.click();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <FileUp className="w-4 h-4 text-amber-600" />
                      <span>Import CAD (.dxf)…</span>
                    </button>
                    <div className="grid grid-cols-2 gap-1 px-3 py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          onNewBlankProject();
                        }}
                        className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                          darkMode
                            ? 'border-stone-800 hover:bg-stone-800 text-stone-200'
                            : 'border-stone-200 hover:bg-stone-100 text-stone-700'
                        }`}
                      >
                        <FilePlus2 className="w-3.5 h-3.5 text-amber-600" />
                        <span>New Blank</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          onLoadSampleProject();
                        }}
                        className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                          darkMode
                            ? 'border-stone-800 hover:bg-stone-800 text-stone-200'
                            : 'border-stone-200 hover:bg-stone-100 text-stone-700'
                        }`}
                      >
                        <Home className="w-3.5 h-3.5 text-amber-600" />
                        <span>Sample House</span>
                      </button>
                    </div>

                    <div
                      className={`my-1.5 border-t ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    />

                    {/* 2. EXPORT */}
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="af-menu-export-btn"
                      onClick={() => setAfSection('export')}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <FileCode2 className="w-4 h-4 text-amber-600" />
                        <div>
                          <div className="font-semibold">Export</div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">
                            PDF Sheets, AutoCAD DXF, IFC4 BIM, PNG
                          </div>
                        </div>
                      </span>
                      <ChevronRight className="w-4 h-4 text-stone-400" />
                    </button>

                    {/* 3. DOWNLOAD */}
                    <div
                      className={`my-1.5 border-t ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    />
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Download
                    </div>
                    <a
                      href="/archiforma_latest.zip"
                      download="archiforma_latest.zip"
                      role="menuitem"
                      onClick={closeMenu}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <Download className="w-4 h-4 text-amber-600" />
                      <div>
                        <div className="font-medium">
                          Download Source Archive (.zip)
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400">
                          Complete ARCHIFORMA package &amp; static build
                        </div>
                      </div>
                    </a>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExportJson();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <Download className="w-4 h-4 text-stone-500" />
                      <span>Download Project Data (.json)</span>
                    </button>

                    <div
                      className={`my-1.5 border-t ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    />

                    {/* 4. KEYBOARD SHORTCUTS & HELP */}
                    {onOpenShortcuts && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="af-menu-shortcuts-btn"
                        onClick={() => {
                          closeMenu();
                          onOpenShortcuts();
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                          darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Keyboard className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          <span className="font-medium">Keyboard Shortcuts</span>
                        </span>
                        <span className="text-[10px] font-mono text-stone-500">
                          Ctrl+/
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onOpenHelp();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <HelpCircle className="w-4 h-4 text-amber-600" />
                        <span>Help &amp; Command Reference</span>
                      </span>
                      <span className="text-[10px] font-mono text-stone-500">
                        F1
                      </span>
                    </button>
                    {onStartTour && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          onStartTour();
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                          darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                        }`}
                      >
                        <CompassIconPlaceholder />
                        <span>Replay 5-Step Guided Tour</span>
                      </button>
                    )}

                    <div
                      className={`my-1.5 border-t ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    />

                    {/* 5. OPTIONS (UI PREFERENCES MODAL) */}
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="af-menu-options-btn"
                      onClick={() => {
                        if (onOpenUiPreferences) {
                          closeMenu();
                          onOpenUiPreferences();
                        } else {
                          setAfSection('options');
                        }
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                        <div>
                          <div className="font-semibold">Options…</div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">
                            UI Preferences, Theme, Ribbon &amp; Sidebar
                          </div>
                        </div>
                      </span>
                      <ChevronRight className="w-4 h-4 text-stone-400" />
                    </button>
                  </div>
                )}

                {/* EXPORT SUBMENU */}
                {afSection === 'export' && (
                  <div className="py-1.5">
                    {onExportPdf && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          onExportPdf();
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                          darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                        }`}
                      >
                        <FileText className="w-4 h-4 text-rose-600" />
                        <div>
                          <div className="font-medium">Export Sheets (.pdf)</div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">
                            Multi-page A3 / Tabloid / A1 sheets
                          </div>
                        </div>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExportDxf('level');
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <FileCode2 className="w-4 h-4 text-amber-600" />
                      <div>
                        <div className="font-medium">
                          Export CAD (.dxf) — Current Level
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400">
                          AutoCAD R2000 · layers, dimensions, hatches &amp; blocks
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExportDxf('all');
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <FileCode2 className="w-4 h-4 text-amber-600/75" />
                      <div>
                        <div className="font-medium">
                          Export CAD (.dxf) — All Levels
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400">
                          Every level stacked at its Z elevation
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExportDxf('elevations');
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <FileCode2 className="w-4 h-4 text-orange-600" />
                      <div>
                        <div className="font-medium">
                          Export CAD (.dxf) — Plan + Elevations
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400">
                          N/S/E/W elevations as 2D linework
                        </div>
                      </div>
                    </button>
                    {onExportIfc && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          onExportIfc();
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                          darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                        }`}
                      >
                        <Cuboid className="w-4 h-4 text-teal-600" />
                        <div>
                          <div className="font-medium">
                            Export BIM (.ifc — IFC4)
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">
                            Walls, Doors, Windows, Slabs &amp; Spaces
                          </div>
                        </div>
                      </button>
                    )}
                    <div
                      className={`my-1 border-t ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExport2dPng();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4 text-sky-600" />
                      <span>Export 2D Plan (.png)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        onExport3dPng();
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer ${
                        darkMode ? 'hover:bg-stone-800' : 'hover:bg-stone-100'
                      }`}
                    >
                      <Box className="w-4 h-4 text-emerald-600" />
                      <span>Export 3D View (.png)</span>
                    </button>
                  </div>
                )}

                {/* OPTIONS SUBMENU (UI REFINEMENT) */}
                {afSection === 'options' && (
                  <div className="p-3 space-y-3">
                    {/* Appearance */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">Appearance</span>
                      <button
                        type="button"
                        onClick={onToggleDarkMode}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                          darkMode
                            ? 'bg-stone-800 border-stone-700 text-amber-400'
                            : 'bg-stone-100 border-stone-200 text-stone-800'
                        }`}
                      >
                        {darkMode ? (
                          <>
                            <Moon className="w-3.5 h-3.5" />
                            <span>Dark</span>
                          </>
                        ) : (
                          <>
                            <Sun className="w-3.5 h-3.5 text-amber-600" />
                            <span>Light</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Units */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">Display Units</span>
                      <button
                        type="button"
                        onClick={onToggleUnits}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold cursor-pointer ${
                          darkMode
                            ? 'bg-stone-800 border-stone-700 text-stone-100'
                            : 'bg-stone-100 border-stone-200 text-stone-800'
                        }`}
                      >
                        {units === 'imperial' ? `Imperial (ft-in)` : 'Metric (mm)'}
                      </button>
                    </div>

                    {/* Interface Density */}
                    {onToggleUiMode && (
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium">Toolbar Density</div>
                          <div className="text-[10px] text-stone-500">
                            Beginner labels vs. Pro icons
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={onToggleUiMode}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            uiMode === 'pro'
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : darkMode
                              ? 'bg-stone-800 border-stone-700 text-stone-100'
                              : 'bg-stone-100 border-stone-200 text-stone-800'
                          }`}
                        >
                          {uiMode === 'pro' ? 'Pro' : 'Beginner'}
                        </button>
                      </div>
                    )}

                    <div
                      className={`border-t ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    />

                    {/* Workspace Panels */}
                    {onToggleRibbonCollapsed && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          <LayoutGrid className="w-3.5 h-3.5 text-amber-600" />
                          <span>Command Ribbon</span>
                        </span>
                        <button
                          type="button"
                          onClick={onToggleRibbonCollapsed}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            !ribbonCollapsed
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : darkMode
                              ? 'bg-stone-800 border-stone-700 text-stone-300'
                              : 'bg-stone-100 border-stone-200 text-stone-700'
                          }`}
                        >
                          {ribbonCollapsed ? 'Minimized' : 'Expanded'}
                        </button>
                      </div>
                    )}

                    {onTogglePropertiesCollapsed && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          <PanelLeft className="w-3.5 h-3.5 text-amber-600" />
                          <span>Left Properties Panel</span>
                        </span>
                        <button
                          type="button"
                          onClick={onTogglePropertiesCollapsed}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            !propertiesCollapsed
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : darkMode
                              ? 'bg-stone-800 border-stone-700 text-stone-300'
                              : 'bg-stone-100 border-stone-200 text-stone-700'
                          }`}
                        >
                          {propertiesCollapsed ? 'Hidden' : 'Visible'}
                        </button>
                      </div>
                    )}

                    {onToggleViewCube && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Box className="w-3.5 h-3.5 text-amber-600" />
                          <span>3D ViewCube</span>
                        </span>
                        <button
                          type="button"
                          onClick={onToggleViewCube}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            viewCubeOn
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : darkMode
                              ? 'bg-stone-800 border-stone-700 text-stone-300'
                              : 'bg-stone-100 border-stone-200 text-stone-700'
                          }`}
                        >
                          {viewCubeOn ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    )}

                    <div
                      className={`border-t pt-2 flex items-center gap-1.5 ${
                        darkMode ? 'border-stone-800' : 'border-stone-200'
                      }`}
                    >
                      {onOpenVisibilityModal && (
                        <button
                          type="button"
                          onClick={() => {
                            closeMenu();
                            onOpenVisibilityModal();
                          }}
                          className={`flex-1 px-2 py-1.5 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            darkMode
                              ? 'bg-stone-950 border-stone-700 hover:bg-stone-800'
                              : 'bg-stone-50 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5 text-amber-600" />
                          <span>Visibility (VV)</span>
                        </button>
                      )}
                      {handleOpenLevelDialog && (
                        <button
                          type="button"
                          onClick={() => {
                            closeMenu();
                            handleOpenLevelDialog();
                          }}
                          className={`flex-1 px-2 py-1.5 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            darkMode
                              ? 'bg-stone-950 border-stone-700 hover:bg-stone-800'
                              : 'bg-stone-50 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5 text-amber-600" />
                          <span>Levels (LL)</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Open Project JSON File Input"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />

          <input
            ref={dxfInputRef}
            type="file"
            accept=".dxf"
            aria-label="Import CAD DXF File Input"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && onImportDxf) onImportDxf(file);
              e.target.value = '';
            }}
          />
        </div>

        <label className="sr-only" htmlFor="project-name-input">
          Project Name
        </label>
        <input
          id="project-name-input"
          type="text"
          value={projectName}
          onChange={(e) => onChangeProjectName(e.target.value)}
          aria-label="Project Name"
          className={`hidden sm:inline-block px-2 py-1 text-sm font-semibold rounded border border-transparent hover:border-stone-300 focus:border-amber-600 focus:outline-none transition-colors w-36 md:w-44 truncate ${
            darkMode
              ? 'bg-transparent hover:bg-stone-800 focus:bg-stone-800 text-stone-100'
              : 'bg-transparent hover:bg-stone-100 focus:bg-white text-stone-800'
          }`}
          title="Click to rename project"
        />

        <div
          className={`hidden sm:block h-4 w-px ${
            darkMode ? 'bg-stone-800' : 'bg-stone-200'
          }`}
        />

        {/* Quick Access Undo / Redo */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo (U)"
            title="Undo (U / Ctrl+Z)"
            className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              darkMode
                ? 'hover:bg-stone-800 text-stone-200'
                : 'hover:bg-stone-100 text-stone-700'
            }`}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo (REDO)"
            title="Redo (REDO / Ctrl+Y)"
            className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              darkMode
                ? 'hover:bg-stone-800 text-stone-200'
                : 'hover:bg-stone-100 text-stone-700'
            }`}
          >
            <Redo2 className="w-4 h-4" />
          </button>
          {savedNotice && (
            <span className="ml-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>
      </div>

      {/* Center: Level Switcher + Core Canvas Switcher (2D / 3D / Split) + Discipline */}
      <div className="flex items-center gap-2 shrink-0">
        {levels.length > 0 && (
          <div
            className={`flex items-center rounded-lg border px-1.5 py-0.5 gap-1 ${
              darkMode
                ? 'bg-stone-950 border-stone-800'
                : 'bg-stone-100 border-stone-200/80'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 ml-0.5 shrink-0" />
            <select
              aria-label="Active Building Level"
              value={activeLevelId}
              onChange={(e) =>
                handleLevelChange && handleLevelChange(e.target.value)
              }
              title="Active Building Level (LL)"
              className={`text-xs font-semibold py-0.5 pr-1 bg-transparent focus:outline-none cursor-pointer ${
                darkMode ? 'text-stone-100' : 'text-stone-800'
              }`}
            >
              {[...levels]
                .sort((a, b) => a.elevation - b.elevation)
                .map((lvl) => (
                  <option
                    key={lvl.id}
                    value={lvl.id}
                    className={
                      darkMode
                        ? 'bg-stone-900 text-stone-100'
                        : 'bg-white text-stone-900'
                    }
                  >
                    {lvl.name} ({formatLength(lvl.elevation, units)})
                  </option>
                ))}
            </select>
            {handleOpenLevelDialog && (
              <button
                type="button"
                onClick={handleOpenLevelDialog}
                aria-label="Manage Levels and Elevations (LL)"
                title="Manage Levels & Elevations (LL)"
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-stone-800 hover:bg-stone-700 text-amber-400'
                    : 'bg-white hover:bg-stone-200 text-amber-700 border border-stone-200'
                }`}
              >
                LL
              </button>
            )}
            {workPlaneOptions.length > 0 && onChangeWorkPlane && (
              <>
                <span
                  className={`h-4 w-px mx-0.5 ${
                    darkMode ? 'bg-stone-700' : 'bg-stone-300'
                  }`}
                />
                <SquareDashed
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeWorkPlaneId && activeWorkPlaneId !== 'wp-level'
                      ? 'text-emerald-500'
                      : 'text-emerald-600/80 dark:text-emerald-400/80'
                  }`}
                />
                <select
                  aria-label="Active BIM Work Plane"
                  data-testid="topbar-workplane-select"
                  value={activeWorkPlaneId || 'wp-level'}
                  onChange={(e) => onChangeWorkPlane(e.target.value)}
                  title="Active Work Plane for creating BIM (XY Level, Front/Back XZ, Left/Right YZ, or Custom Reference Plane)"
                  className={`text-xs font-semibold py-0.5 pr-1 max-w-[138px] truncate bg-transparent focus:outline-none cursor-pointer ${
                    activeWorkPlaneId && activeWorkPlaneId !== 'wp-level'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : darkMode
                      ? 'text-stone-200'
                      : 'text-stone-700'
                  }`}
                >
                  <optgroup label="Level Plane">
                    {workPlaneOptions
                      .filter((o) => o.group === 'level')
                      .map((opt) => (
                        <option
                          key={opt.id}
                          value={opt.id}
                          className={
                            darkMode
                              ? 'bg-stone-900 text-stone-100'
                              : 'bg-white text-stone-900'
                          }
                        >
                          Plane: {opt.shortLabel}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Standard BIM Planes">
                    {workPlaneOptions
                      .filter((o) => o.group === 'standard')
                      .map((opt) => (
                        <option
                          key={opt.id}
                          value={opt.id}
                          className={
                            darkMode
                              ? 'bg-stone-900 text-stone-100'
                              : 'bg-white text-stone-900'
                          }
                        >
                          Plane: {opt.shortLabel}
                        </option>
                      ))}
                  </optgroup>
                  {workPlaneOptions.some((o) => o.group === 'custom') && (
                    <optgroup label="Custom Reference Planes">
                      {workPlaneOptions
                        .filter((o) => o.group === 'custom')
                        .map((opt) => (
                          <option
                            key={opt.id}
                            value={opt.id}
                            className={
                              darkMode
                                ? 'bg-stone-900 text-stone-100'
                                : 'bg-white text-stone-900'
                            }
                          >
                            {opt.shortLabel}
                            {opt.kind === 'horizontal' && opt.elevation !== undefined
                              ? ` (${formatLength(opt.elevation, units)})`
                              : ' (Vert)'}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </>
            )}
            {onToggleWorkPlaneGrid && (
              <button
                type="button"
                data-testid="topbar-workplane-grid-btn"
                onClick={onToggleWorkPlaneGrid}
                aria-pressed={showWorkPlaneGrid}
                aria-label="Toggle 3D Work Plane Grid"
                title={
                  showWorkPlaneGrid
                    ? 'Hide 3D Work Plane Grid'
                    : 'Show 3D Work Plane Grid on active plane'
                }
                className={`p-1 rounded transition-colors cursor-pointer ${
                  showWorkPlaneGrid
                    ? 'bg-emerald-600 text-white'
                    : darkMode
                    ? 'bg-stone-800 hover:bg-stone-700 text-stone-300'
                    : 'bg-white hover:bg-stone-200 text-stone-600 border border-stone-200'
                }`}
              >
                <Grid3x3 className="w-3 h-3" />
              </button>
            )}
            {onOpenPlanesModal && (
              <button
                type="button"
                data-testid="topbar-planes-btn"
                onClick={onOpenPlanesModal}
                aria-label="Manage Reference Planes (RP)"
                title="Add & Manage Reference / Work Planes (RP)"
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer flex items-center gap-0.5 ${
                  darkMode
                    ? 'bg-stone-800 hover:bg-stone-700 text-emerald-400'
                    : 'bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                RP
                {refPlanesCount > 0 && (
                  <span className="px-1 rounded-full bg-emerald-600 text-white text-[9px] leading-tight">
                    {refPlanesCount}
                  </span>
                )}
              </button>
            )}
          </div>
        )}

        <div
          role="group"
          aria-label="Canvas View Switcher"
          className={`flex items-center p-0.5 rounded-lg border ${
            darkMode
              ? 'bg-stone-950 border-stone-800'
              : 'bg-stone-100 border-stone-200/80'
          }`}
        >
          {(
            [
              { id: '2d', label: '2D Plan' },
              { id: '3d', label: '3D' },
              { id: 'split', label: 'Split' },
            ] as const
          ).map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`view-${tab.id}-btn`}
                onClick={() => onChangeViewMode(tab.id)}
                aria-label={`Switch to ${tab.label} view`}
                aria-pressed={active}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-600 text-white shadow-xs'
                    : darkMode
                    ? 'text-stone-300 hover:text-stone-100'
                    : 'text-stone-700 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {onChangeDiscipline && (
          <div
            role="radiogroup"
            aria-label="Discipline"
            className={`hidden lg:flex items-center p-0.5 rounded-lg border text-[11px] font-semibold ${
              darkMode
                ? 'bg-stone-950 border-stone-800'
                : 'bg-stone-100 border-stone-200/80'
            }`}
          >
            {(
              [
                ['architectural', 'Arch'],
                ['structural', 'Struct'],
                ['combined', 'Combined'],
              ] as const
            ).map(([d, label]) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={discipline === d}
                onClick={() => onChangeDiscipline(d)}
                className={`px-2 py-1 rounded-md cursor-pointer whitespace-nowrap ${
                  discipline === d
                    ? d === 'structural'
                      ? 'bg-blue-700 text-white'
                      : 'bg-stone-700 text-white'
                    : darkMode
                    ? 'text-stone-300 hover:text-stone-100'
                    : 'text-stone-700 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Quick Units, Dark Mode, Help */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleUnits}
          aria-label={`Toggle drawing units (currently ${
            units === 'imperial' ? 'Imperial feet and inches' : 'Metric millimeters'
          })`}
          title="Toggle drawing units between Imperial (ft-in) and Metric (mm)"
          className={`px-2 py-1 rounded-md text-xs font-mono font-medium border transition-colors cursor-pointer whitespace-nowrap ${
            darkMode
              ? 'border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200'
              : 'border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800'
          }`}
        >
          {units === 'imperial' ? 'ft-in' : 'mm'}
        </button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className={`p-1.5 rounded-md transition-colors cursor-pointer ${
            darkMode
              ? 'hover:bg-stone-800 text-amber-400'
              : 'hover:bg-stone-100 text-stone-700'
          }`}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Help and Command Reference (F1)"
          title="Help & AutoCAD/Revit Command Reference (F1)"
          className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
            darkMode
              ? 'border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-100'
              : 'border-stone-300 bg-stone-100 hover:bg-stone-200 text-stone-800'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
          <span className="hidden sm:inline">Help</span>
        </button>

        {onToggleAiDrawer && (
          <button
            type="button"
            data-testid="ai-floorplan-btn"
            data-ai-helper="true"
            onClick={onToggleAiDrawer}
            aria-expanded={aiDrawerOpen}
            aria-label="Open AI Helper"
            title="AI Helper — generate floor plans or custom 3D BIM components from natural language"
            className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              aiDrawerOpen
                ? 'bg-amber-600 border-amber-500 text-white shadow-sm ring-2 ring-amber-500/35'
                : darkMode
                ? 'bg-amber-600/90 hover:bg-amber-500 border-amber-500/70 text-white shadow-xs'
                : 'bg-amber-600 hover:bg-amber-700 border-amber-600 text-white shadow-xs'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Helper</span>
          </button>
        )}
      </div>
    </header>
  );
};

const CompassIconPlaceholder: React.FC = () => (
  <svg
    className="w-4 h-4 text-amber-600"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
  </svg>
);
