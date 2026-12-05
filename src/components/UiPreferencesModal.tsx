import React, { useState } from 'react';
import {
  X,
  Move,
  SlidersHorizontal,
  Sun,
  Moon,
  Ruler,
  LayoutGrid,
  PanelLeft,
  Box,
  Eye,
  Layers,
  Keyboard,
  RotateCcw,
} from 'lucide-react';
import { UnitSystem } from '../types/model';

export interface UiPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
  onSetDarkMode: (dark: boolean) => void;
  units: UnitSystem;
  onSetUnits: (units: UnitSystem) => void;
  ribbonCollapsed: boolean;
  onSetRibbonCollapsed: (collapsed: boolean) => void;
  ribbonCompact: boolean;
  onSetRibbonCompact: (compact: boolean) => void;
  sidebarCollapsed: boolean;
  onSetSidebarCollapsed: (collapsed: boolean) => void;
  uiMode: 'beginner' | 'pro';
  onSetUiMode: (mode: 'beginner' | 'pro') => void;
  viewCubeOn: boolean;
  onSetViewCube: (on: boolean) => void;
  gridOpacity: number;
  onChangeGridOpacity: (opacity: number) => void;
  onOpenVisibilityModal: () => void;
  onOpenLevelModal: () => void;
  onOpenShortcuts: () => void;
  onResetDefaults: () => void;
}

export const UiPreferencesModal: React.FC<UiPreferencesModalProps> = ({
  isOpen,
  onClose,
  darkMode,
  onSetDarkMode,
  units,
  onSetUnits,
  ribbonCollapsed,
  onSetRibbonCollapsed,
  ribbonCompact,
  onSetRibbonCompact,
  sidebarCollapsed,
  onSetSidebarCollapsed,
  uiMode,
  onSetUiMode,
  viewCubeOn,
  onSetViewCube,
  gridOpacity,
  onChangeGridOpacity,
  onOpenVisibilityModal,
  onOpenLevelModal,
  onOpenShortcuts,
  onResetDefaults,
}) => {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const startDrag = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const init = { ...dragOffset };
    setIsDragging(true);

    const onMove = (ev: PointerEvent) => {
      setDragOffset({
        x: init.x + (ev.clientX - startX),
        y: init.y + (ev.clientY - startY),
      });
    };

    const onUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('mouseup', onUp);
  };

  const ribbonMode: 'standard' | 'compact' | 'collapsed' = ribbonCollapsed
    ? 'collapsed'
    : ribbonCompact
    ? 'compact'
    : 'standard';

  const segWrapClass =
    'inline-flex items-center p-0.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800';

  const segBtn = (active: boolean) =>
    `px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-amber-600 text-white shadow-xs'
        : 'text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="UI Preferences and Options"
        data-testid="ui-preferences-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xl overflow-hidden"
        style={{
          transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
        }}
      >
        {/* Header */}
        <div
          onPointerDown={startDrag}
          onDoubleClick={() => setDragOffset({ x: 0, y: 0 })}
          className={`flex items-center justify-between px-4 py-3 border-b border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                UI Preferences &amp; Workspace Options
              </h2>
              <p className="text-[11px] text-stone-600 dark:text-stone-300">
                Customize theme, ribbon density, left sidebar, and viewport overlays
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="ui-prefs-move-handle"
              onPointerDown={startDrag}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setDragOffset({ x: 0, y: 0 });
              }}
              aria-label="Move UI Preferences Window"
              title="Drag to move window (double-click to center)"
              className={`p-1.5 rounded transition-colors ${
                isDragging
                  ? 'bg-amber-600 text-white cursor-grabbing'
                  : 'hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 cursor-grab'
              }`}
            >
              <Move className="w-4 h-4" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
              aria-label="Close UI Preferences"
              className="p-1.5 rounded hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto bg-white dark:bg-stone-900 text-xs">
          {/* Section 1: Appearance & Units */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
              Appearance &amp; Precision
            </div>

            <div className="flex items-center justify-between gap-3 py-1.5 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                {darkMode ? (
                  <Moon className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <div>
                  <div className="font-medium text-stone-900 dark:text-stone-100">
                    Color Theme
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Switch between daylight drafting and dark studio contrast
                  </div>
                </div>
              </div>
              <div className={segWrapClass} role="group" aria-label="Color Theme">
                <button
                  type="button"
                  onClick={() => onSetDarkMode(false)}
                  className={segBtn(!darkMode)}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => onSetDarkMode(true)}
                  className={segBtn(darkMode)}
                >
                  Dark
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-1.5 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <Ruler className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-medium text-stone-900 dark:text-stone-100">
                    Drawing Units
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Dimensions, properties, and schedules format
                  </div>
                </div>
              </div>
              <div className={segWrapClass} role="group" aria-label="Drawing Units">
                <button
                  type="button"
                  onClick={() => onSetUnits('imperial')}
                  className={segBtn(units === 'imperial')}
                >
                  Imperial (ft-in)
                </button>
                <button
                  type="button"
                  onClick={() => onSetUnits('metric')}
                  className={segBtn(units === 'metric')}
                >
                  Metric (mm)
                </button>
              </div>
            </div>
          </div>

          {/* Section 2: Ribbon & Sidebar Layout */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
              Ribbon &amp; Workspace Layout
            </div>

            <div className="flex items-center justify-between gap-3 py-1.5 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-medium text-stone-900 dark:text-stone-100">
                    Command Ribbon Density
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Balance tool labels against vertical canvas space
                  </div>
                </div>
              </div>
              <div className={segWrapClass} role="group" aria-label="Ribbon Density">
                <button
                  type="button"
                  onClick={() => {
                    onSetRibbonCollapsed(false);
                    onSetRibbonCompact(false);
                  }}
                  className={segBtn(ribbonMode === 'standard')}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetRibbonCollapsed(false);
                    onSetRibbonCompact(true);
                  }}
                  className={segBtn(ribbonMode === 'compact')}
                >
                  Compact
                </button>
                <button
                  type="button"
                  onClick={() => onSetRibbonCollapsed(true)}
                  className={segBtn(ribbonMode === 'collapsed')}
                >
                  Collapsed
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-1.5 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <PanelLeft className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-medium text-stone-900 dark:text-stone-100">
                    Left Sidebar (Properties / Layers / Views)
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Dock or hide the left-hand inspector panel
                  </div>
                </div>
              </div>
              <div className={segWrapClass} role="group" aria-label="Left Sidebar">
                <button
                  type="button"
                  onClick={() => onSetSidebarCollapsed(false)}
                  className={segBtn(!sidebarCollapsed)}
                >
                  Visible
                </button>
                <button
                  type="button"
                  onClick={() => onSetSidebarCollapsed(true)}
                  className={segBtn(sidebarCollapsed)}
                >
                  Hidden
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-1.5 border-b border-stone-200 dark:border-stone-800">
              <div>
                <div className="font-medium text-stone-900 dark:text-stone-100">
                  Toolbar Detail Level
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400">
                  Beginner shows command aliases; Pro focuses on icons
                </div>
              </div>
              <div className={segWrapClass} role="group" aria-label="Toolbar Detail Level">
                <button
                  type="button"
                  onClick={() => onSetUiMode('beginner')}
                  className={segBtn(uiMode === 'beginner')}
                >
                  Beginner
                </button>
                <button
                  type="button"
                  onClick={() => onSetUiMode('pro')}
                  className={segBtn(uiMode === 'pro')}
                >
                  Pro
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Viewport Overlays */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
              Viewport &amp; Drafting Overlays
            </div>

            <div className="flex items-center justify-between gap-3 py-1.5 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <Box className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="font-medium text-stone-900 dark:text-stone-100">
                    3D Navigation ViewCube
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Show interactive orientation cube in 2D and 3D views
                  </div>
                </div>
              </div>
              <div className={segWrapClass} role="group" aria-label="3D ViewCube">
                <button
                  type="button"
                  onClick={() => onSetViewCube(true)}
                  className={segBtn(viewCubeOn)}
                >
                  On
                </button>
                <button
                  type="button"
                  onClick={() => onSetViewCube(false)}
                  className={segBtn(!viewCubeOn)}
                >
                  Off
                </button>
              </div>
            </div>

            <label className="flex items-center gap-3 px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80">
              <span className="font-medium text-stone-800 dark:text-stone-100 whitespace-nowrap">
                Plan Grid Opacity
              </span>
              <input
                type="range"
                aria-label="Plan Grid Opacity"
                min={0}
                max={100}
                step={5}
                value={Math.round(gridOpacity * 100)}
                onChange={(e) => onChangeGridOpacity(Number(e.target.value) / 100)}
                className="flex-1 accent-amber-600 cursor-pointer"
              />
              <span className="font-mono tabular-nums w-10 text-right text-stone-700 dark:text-stone-200">
                {Math.round(gridOpacity * 100)}%
              </span>
            </label>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVisibilityModal();
                }}
                className="px-2.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-amber-600" />
                <span>Visibility</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLevelModal();
                }}
                className="px-2.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-amber-600" />
                <span>Levels</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShortcuts();
                }}
                className="px-2.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5 text-amber-600" />
                <span>Shortcuts</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset UI Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
