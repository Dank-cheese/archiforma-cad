import React, { useEffect } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import type { RealisticMood } from '../engine/realisticRender3d';
import { getMoodProfile } from '../engine/realisticRender3d';

export interface CapturedRenderInfo {
  dataUrl: string;
  width: number;
  height: number;
  mood: RealisticMood;
  scale: 1 | 2 | 3;
  cameraLabel: string;
  timestamp: string;
}

interface RealisticRenderModalProps {
  renderInfo: CapturedRenderInfo | null;
  busy: boolean;
  scale: 1 | 2 | 3;
  vignette: boolean;
  darkMode: boolean;
  projectName: string;
  onChangeScale: (scale: 1 | 2 | 3) => void;
  onToggleVignette: () => void;
  onRerender: (scale: 1 | 2 | 3, vignette: boolean) => void;
  onClose: () => void;
}

export const RealisticRenderModal: React.FC<RealisticRenderModalProps> = ({
  renderInfo,
  busy,
  scale,
  vignette,
  darkMode,
  projectName,
  onChangeScale,
  onToggleVignette,
  onRerender,
  onClose,
}) => {
  useEffect(() => {
    if (!renderInfo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [renderInfo, onClose]);

  if (!renderInfo) return null;

  const profile = getMoodProfile(renderInfo.mood);
  const safeBase = (projectName || 'archiforma')
    .replace(/[^a-z0-9-_]+/gi, '_')
    .toLowerCase();
  const filename = `${safeBase}_${renderInfo.mood}_${renderInfo.width}x${renderInfo.height}.png`;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = renderInfo.dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      data-testid="realistic-render-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-stone-950 border-stone-700 text-stone-100'
            : 'bg-white border-stone-300 text-stone-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
            darkMode ? 'border-stone-800 bg-stone-900' : 'border-stone-200 bg-stone-50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-600 text-white shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                Realistic 3D Architectural Render
              </div>
              <div
                className={`text-[11px] truncate ${
                  darkMode ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                {renderInfo.cameraLabel} · {profile.label} · {renderInfo.width} × {renderInfo.height} px
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`flex items-center rounded-md border p-0.5 text-[11px] ${
                darkMode
                  ? 'border-stone-700 bg-stone-950'
                  : 'border-stone-300 bg-white'
              }`}
            >
              {([
                [1, '1× HD'],
                [2, '2× 2K'],
                [3, '3× 4K'],
              ] as const).map(([s, lbl]) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onChangeScale(s);
                    onRerender(s, vignette);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    scale === s
                      ? 'bg-amber-600 text-white'
                      : darkMode
                      ? 'text-stone-300 hover:bg-stone-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const nextV = !vignette;
                onToggleVignette();
                onRerender(scale, nextV);
              }}
              className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                vignette
                  ? 'bg-amber-600/15 border-amber-500/60 text-amber-500'
                  : darkMode
                  ? 'border-stone-700 text-stone-300 hover:bg-stone-800'
                  : 'border-stone-300 text-stone-700 hover:bg-stone-100'
              }`}
              title="Subtle architectural lens vignette"
            >
              Vignette
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => onRerender(scale, vignette)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                darkMode
                  ? 'border-stone-700 text-stone-200 hover:bg-stone-800'
                  : 'border-stone-300 text-stone-700 hover:bg-stone-100'
              }`}
              title="Re-capture with current settings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Re-render
            </button>

            <button
              type="button"
              data-testid="download-realistic-render-btn"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close render preview"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                darkMode
                  ? 'text-stone-400 hover:text-stone-100 hover:bg-stone-800'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Rendered Image Canvas */}
        <div
          className={`flex-1 min-h-0 flex items-center justify-center p-4 overflow-auto ${
            darkMode ? 'bg-stone-950' : 'bg-stone-900'
          }`}
        >
          <img
            src={renderInfo.dataUrl}
            alt="Realistic 3D Architectural Render"
            data-testid="realistic-render-preview-img"
            className="max-w-full max-h-[76vh] object-contain rounded-lg shadow-2xl border border-stone-700/80"
          />
        </div>
      </div>
    </div>
  );
};
