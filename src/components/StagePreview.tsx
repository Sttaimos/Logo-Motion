import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  Film,
  Maximize2,
  Pause,
  Play,
  Square,
  X,
} from 'lucide-react';
import {
  ExportFormat,
  RESOLUTION_PRESETS,
  StudioConfig,
  validateExportSettings,
} from '../engine/config';
import { ExportProgress, ExportResult, formatBytes } from '../engine/exporter';
import { MotionRenderer } from '../engine/renderer';
import { TYPO_SHAPES } from '../engine/typoArt';
import { MODES_3D } from '../engine/scene3dMath';

interface StagePreviewProps {
  config: StudioConfig;
  logoImage: HTMLImageElement | null;
  customFontFamily: string | null;
  fontVersion: number;
  exportFormat: ExportFormat;
  onExportFormatChange: (fmt: ExportFormat) => void;
  onPatchConfig: (patch: Partial<StudioConfig>) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  isExporting: boolean;
  exportProgress: ExportProgress | null;
  exportResult: ExportResult | null;
  exportError: string | null;
  ffmpegAvailable: boolean | null;
}

export const StagePreview: React.FC<StagePreviewProps> = ({
  config,
  logoImage,
  customFontFamily,
  fontVersion,
  exportFormat,
  onExportFormatChange,
  onPatchConfig,
  onStartExport,
  onCancelExport,
  isExporting,
  exportProgress,
  exportResult,
  exportError,
  ffmpegAvailable,
}) => {
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MotionRenderer | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [showSafeGuide, setShowSafeGuide] = useState(false);
  const [phase, setPhase] = useState(0.25);

  const phaseRef = useRef(phase);
  const isPlayingRef = useRef(isPlaying);
  const isExportingRef = useRef(isExporting);
  const durationRef = useRef(config.duration);

  phaseRef.current = phase;
  isPlayingRef.current = isPlaying;
  isExportingRef.current = isExporting;
  durationRef.current = config.duration;

  // Preview resolution keeps exact aspect ratio while remaining crisp and 60fps responsive
  const previewDims = useMemo(() => {
    const maxW = 860;
    const maxH = 520;
    const ratio = Math.min(1, maxW / config.width, maxH / config.height);
    return {
      w: Math.max(2, Math.floor((config.width * ratio) / 2) * 2),
      h: Math.max(2, Math.floor((config.height * ratio) / 2) * 2),
    };
  }, [config.width, config.height]);

  // Rebuild MotionRenderer whenever visual config, logo, or custom font changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = previewDims.w;
    canvas.height = previewDims.h;

    if (config.source === 'logo' && !logoImage) {
      rendererRef.current = null;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.fillStyle = '#0c0d10';
        ctx.fillRect(0, 0, previewDims.w, previewDims.h);
      }
      return;
    }

    const renderer = new MotionRenderer(config, previewDims.w, previewDims.h, {
      logoImage,
      customFontFamily,
    });
    rendererRef.current = renderer;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      renderer.renderFrame(ctx, phaseRef.current);
    }

    return () => {
      if (rendererRef.current === renderer) {
        rendererRef.current = null;
      }
      renderer.dispose();
    };
  }, [config, previewDims.w, previewDims.h, logoImage, customFontFamily, fontVersion]);

  // Real-time periodic playback loop (never triggers 60Hz React state churn)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (
        isPlayingRef.current &&
        !isExportingRef.current &&
        rendererRef.current &&
        canvasRef.current
      ) {
        const nextPhase = (phaseRef.current + dt / Math.max(1, durationRef.current)) % 1;
        phaseRef.current = nextPhase;
        const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          rendererRef.current.renderFrame(ctx, nextPhase);
        }
        if (now - lastUiSync > 90) {
          lastUiSync = now;
          setPhase(nextPhase);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleScrub = (nextPhase: number) => {
    setIsPlaying(false);
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (canvas && renderer) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) renderer.renderFrame(ctx, nextPhase);
    }
  };

  const handleSnapshotPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `fotograma-${Math.round(phaseRef.current * 100)}.png`;
    link.click();
  };

  const handleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  };

  const matchedResPreset =
    RESOLUTION_PRESETS.find((r) => r.width === config.width && r.height === config.height)?.id ??
    'custom';

  const exportValidation = validateExportSettings(config, exportFormat);
  const currentSeconds = (phase * config.duration).toFixed(2);
  const needsLogo = config.source === 'logo' && !logoImage;
  const activeEffectsCount = config.effects.filter((l) => l.enabled && l.intensity > 0).length;
  const activeShapeLabel =
    config.source === 'text' && config.typo_shape !== 'none'
      ? TYPO_SHAPES.find((s) => s.id === config.typo_shape)?.label ?? null
      : null;
  const active3DLabel =
    config.mode_3d !== 'none'
      ? MODES_3D.find((m) => m.id === config.mode_3d)?.label ?? null
      : null;

  return (
    <main className="flex-1 min-w-0 flex flex-col bg-[#0d0e11] overflow-y-auto lg:overflow-hidden">
      {/* Main Canvas Stage */}
      <div
        ref={stageContainerRef}
        className="flex-1 min-h-[280px] sm:min-h-[340px] flex flex-col items-center justify-center p-4 sm:p-6 relative select-none"
      >
        <div
          className="relative max-w-full max-h-full flex items-center justify-center rounded-lg overflow-hidden border border-white/[0.1] bg-black"
          style={{ aspectRatio: `${config.width} / ${config.height}` }}
        >
          <canvas
            ref={canvasRef}
            data-testid="motion-preview-canvas"
            data-phase={phase.toFixed(3)}
            data-playing={isPlaying ? 'true' : 'false'}
            className="block max-w-full max-h-[48vh] lg:max-h-[54vh] w-auto h-auto"
          />

          {/* Empty Logo Prompt Overlay */}
          {needsLogo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d0e11]/90 p-6 text-center">
              <p className="text-sm font-medium text-[#f5f2eb]">Sin logotipo cargado</p>
              <p className="text-xs text-[#969aa6] mt-1 max-w-xs">
                Importa un archivo PNG transparente, JPEG o WebP en el panel izquierdo para comenzar.
              </p>
            </div>
          )}

          {/* 5% Safe Area Guide (Visual Only) */}
          {showSafeGuide && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5%] border border-dashed border-[#e59938]/75 rounded-sm"
            >
              <span className="absolute top-1.5 left-2 text-[10px] font-mono text-[#e59938]/90 bg-black/60 px-1.5 py-0.5 rounded">
                Área segura 5%
              </span>
            </div>
          )}
        </div>

        {/* Quiet unboxed metadata line */}
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-[#7f838f]">
          <span>
            {config.width}×{config.height}
          </span>
          <span aria-hidden="true">·</span>
          <span>{config.fps} FPS</span>
          <span aria-hidden="true">·</span>
          <span>{config.duration} s</span>
          <span aria-hidden="true">·</span>
          <span>{config.duration * config.fps} fotogramas</span>
          {activeShapeLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{activeShapeLabel}</span>
            </>
          )}
          {active3DLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{active3DLabel}</span>
            </>
          )}
          {activeEffectsCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {activeEffectsCount} {activeEffectsCount === 1 ? 'efecto' : 'efectos'}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Vista previa en tiempo real</span>
        </div>
      </div>

      {/* Transport & Scrubbing Bar */}
      <div className="px-4 sm:px-6 py-2.5 border-y border-white/[0.08] bg-[#121318] flex flex-wrap items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          aria-label={isPlaying ? 'Pausar reproducción' : 'Reproducir loop'}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#1d2028] hover:bg-[#272b36] text-[#f5f2eb] border border-white/[0.08] transition-colors shrink-0"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
          )}
        </button>

        <div className="flex-1 min-w-[160px] flex items-center gap-3">
          <label htmlFor="phase-scrub-slider" className="sr-only">
            Posición temporal del loop
          </label>
          <input
            id="phase-scrub-slider"
            type="range"
            min={0}
            max={1000}
            value={Math.round(phase * 1000)}
            onChange={(e) => handleScrub(Number(e.target.value) / 1000)}
            className="w-full"
          />
          <span className="font-mono tabular-nums text-xs text-[#c8c4bc] whitespace-nowrap w-28 text-right shrink-0">
            {Math.round(phase * 100)}% · {currentSeconds}s
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowSafeGuide((g) => !g)}
            aria-pressed={showSafeGuide}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              showSafeGuide
                ? 'bg-[#e59938]/15 border-[#e59938]/50 text-[#f5d3a3]'
                : 'bg-[#1a1c23] border-white/[0.08] text-[#a7abb6] hover:text-[#f5f2eb]'
            }`}
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Guía 5%</span>
          </button>

          <button
            type="button"
            onClick={handleSnapshotPng}
            aria-label="Guardar fotograma PNG"
            title="Guardar fotograma actual en PNG"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-[#1a1c23] hover:bg-[#242731] border border-white/[0.08] text-[#a7abb6] hover:text-[#f5f2eb] transition-colors"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleFullscreen}
            aria-label="Pantalla completa"
            title="Ver en pantalla completa"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-[#1a1c23] hover:bg-[#242731] border border-white/[0.08] text-[#a7abb6] hover:text-[#f5f2eb] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Output & Export Deck */}
      <section aria-label="Salida y exportación" className="px-4 sm:px-5 py-3.5 bg-[#141519] shrink-0">
        <div className="flex flex-wrap items-end gap-2">
          {/* Resolution Preset */}
          <div className="min-w-[150px] w-[166px] flex-1 sm:flex-none">
            <label htmlFor="res-preset-select" className="block text-[11px] text-[#969aa6] mb-1">
              Resolución
            </label>
            <select
              id="res-preset-select"
              value={matchedResPreset}
              onChange={(e) => {
                const chosen = RESOLUTION_PRESETS.find((r) => r.id === e.target.value);
                if (chosen) {
                  onPatchConfig({ width: chosen.width, height: chosen.height });
                }
              }}
              className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] px-2 py-2 text-xs text-[#f5f2eb] focus:border-[#e59938]/70 focus:outline-none"
            >
              {RESOLUTION_PRESETS.map((r) => (
                <option key={r.id} value={r.id} className="bg-[#141519]">
                  {r.label}
                </option>
              ))}
              {matchedResPreset === 'custom' && (
                <option value="custom" className="bg-[#141519]">
                  Personalizada ({config.width}×{config.height})
                </option>
              )}
            </select>
          </div>

          {/* Width & Height */}
          <div className="flex items-end gap-1">
            <div>
              <label htmlFor="export-width" className="block text-[11px] text-[#969aa6] mb-1">
                Ancho
              </label>
              <input
                id="export-width"
                type="number"
                min={320}
                max={3840}
                step={2}
                value={config.width}
                onChange={(e) => {
                  const v = Math.max(320, Math.min(3840, Math.round(Number(e.target.value) / 2) * 2));
                  if (Number.isFinite(v)) onPatchConfig({ width: v });
                }}
                className="w-[66px] rounded-lg bg-[#0d0e11] border border-white/[0.09] px-2 py-2 font-mono tabular-nums text-xs text-[#f5f2eb] focus:border-[#e59938]/70 focus:outline-none"
              />
            </div>
            <span className="pb-2 text-xs text-[#6d717d]">×</span>
            <div>
              <label htmlFor="export-height" className="block text-[11px] text-[#969aa6] mb-1">
                Alto
              </label>
              <input
                id="export-height"
                type="number"
                min={320}
                max={3840}
                step={2}
                value={config.height}
                onChange={(e) => {
                  const v = Math.max(320, Math.min(3840, Math.round(Number(e.target.value) / 2) * 2));
                  if (Number.isFinite(v)) onPatchConfig({ height: v });
                }}
                className="w-[66px] rounded-lg bg-[#0d0e11] border border-white/[0.09] px-2 py-2 font-mono tabular-nums text-xs text-[#f5f2eb] focus:border-[#e59938]/70 focus:outline-none"
              />
            </div>
          </div>

          {/* Duration */}
          <div>
            <label htmlFor="export-duration" className="block text-[11px] text-[#969aa6] mb-1">
              Duración
            </label>
            <select
              id="export-duration"
              value={config.duration}
              onChange={(e) => onPatchConfig({ duration: Number(e.target.value) })}
              className="w-[64px] rounded-lg bg-[#0d0e11] border border-white/[0.09] px-2 py-2 font-mono tabular-nums text-xs text-[#f5f2eb] focus:border-[#e59938]/70 focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 8, 10, 12, 15].map((sec) => (
                <option key={sec} value={sec} className="bg-[#141519]">
                  {sec} s
                </option>
              ))}
            </select>
          </div>

          {/* FPS */}
          <div>
            <label htmlFor="export-fps" className="block text-[11px] text-[#969aa6] mb-1">
              FPS
            </label>
            <select
              id="export-fps"
              value={config.fps}
              onChange={(e) => onPatchConfig({ fps: Number(e.target.value) })}
              className="w-[60px] rounded-lg bg-[#0d0e11] border border-white/[0.09] px-2 py-2 font-mono tabular-nums text-xs text-[#f5f2eb] focus:border-[#e59938]/70 focus:outline-none"
            >
              {[10, 15, 20, 24, 25, 30, 50, 60].map((fpsVal) => (
                <option key={fpsVal} value={fpsVal} className="bg-[#141519]">
                  {fpsVal}
                </option>
              ))}
            </select>
          </div>

          {/* Format Segmented Toggle */}
          <div>
            <span className="block text-[11px] text-[#969aa6] mb-1">Formato</span>
            <div
              role="radiogroup"
              aria-label="Formato de exportación"
              className="inline-flex p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.09]"
            >
              {(['mp4', 'gif'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  role="radio"
                  aria-checked={exportFormat === fmt}
                  onClick={() => onExportFormatChange(fmt)}
                  className={`px-2.5 py-1.5 text-xs font-semibold uppercase rounded-md transition-colors whitespace-nowrap ${
                    exportFormat === fmt
                      ? 'bg-[#252833] text-[#f5f2eb]'
                      : 'text-[#8c909c] hover:text-[#d5d2ca]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          {/* Render / Cancel Action */}
          <div className="ml-auto flex items-center gap-2">
            {isExporting ? (
              <button
                type="button"
                onClick={onCancelExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#f5f2eb] bg-red-600/80 hover:bg-red-600 rounded-lg transition-colors whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancelar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartExport}
                disabled={needsLogo || !exportValidation.ok || ffmpegAvailable === false}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111216] bg-[#e59938] hover:bg-[#f0ad52] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Generar {exportFormat.toUpperCase()}</span>
              </button>
            )}
          </div>
        </div>

        {/* Contextual Validation, Progress, or Download Result */}
        <div className="mt-3 min-h-[28px] flex flex-wrap items-center justify-between gap-2 text-xs">
          {ffmpegAvailable === false ? (
            <p className="inline-flex items-center gap-1.5 text-amber-400">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>FFmpeg no detectado en el servidor; solo disponible vista previa y captura PNG.</span>
            </p>
          ) : !exportValidation.ok ? (
            <div className="flex flex-wrap items-center gap-3 text-amber-300">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{exportValidation.error}</span>
              </span>
              {exportFormat === 'gif' && (
                <button
                  type="button"
                  onClick={() =>
                    onPatchConfig({
                      width: 1280,
                      height: 720,
                      fps: Math.min(config.fps, 25),
                    })
                  }
                  className="text-xs font-semibold underline underline-offset-2 text-[#f0ad52] hover:text-white whitespace-nowrap"
                >
                  Ajustar a 720p · 25 FPS
                </button>
              )}
            </div>
          ) : isExporting && exportProgress ? (
            <div className="w-full space-y-1.5" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-[11px] text-[#c8c4bc]">
                <span>
                  {exportProgress.stage === 'rendering'
                    ? `Renderizando fotograma ${exportProgress.frame} de ${exportProgress.totalFrames}`
                    : `Codificando ${exportFormat.toUpperCase()} con FFmpeg…`}
                </span>
                <span className="font-mono tabular-nums text-[#f5f2eb]">
                  {exportProgress.percent}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#0d0e11] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#e59938] transition-[width] duration-150"
                  style={{ width: `${exportProgress.percent}%` }}
                />
              </div>
            </div>
          ) : exportError ? (
            <p className="inline-flex items-center gap-1.5 text-red-400" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{exportError}</span>
            </p>
          ) : exportResult ? (
            <div
              className="w-full flex flex-wrap items-center justify-between gap-3 py-1.5 px-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25"
              role="status"
            >
              <div className="inline-flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {exportResult.format.toUpperCase()} listo ·{' '}
                  <span className="font-mono tabular-nums">{formatBytes(exportResult.bytes)}</span>
                </span>
              </div>
              <a
                href={exportResult.downloadUrl}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#111216] bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Descargar archivo</span>
              </a>
            </div>
          ) : (
            <p className="text-[11px] text-[#7f838f]">
              {exportFormat === 'mp4'
                ? 'MP4 H.264 (yuv420p, CRF 17, sin audio). Activa bucle continuo en tu reproductor de escenario.'
                : 'GIF con paleta global de 256 colores, tramado Bayer y repetición infinita (loop=0).'}
            </p>
          )}
        </div>
      </section>
    </main>
  );
};
