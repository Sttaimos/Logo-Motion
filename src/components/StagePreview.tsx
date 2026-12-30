import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Film,
  Maximize2,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ExportFormat,
  RESOLUTION_PRESETS,
  StudioConfig,
  validateExportSettings,
} from '../engine/config';
import {
  ExportProgress,
  ExportResult,
  formatBytes,
  saveExportWithFilePicker,
  supportsSaveFilePicker,
  triggerExportDownload,
} from '../engine/exporter';
import { LayerBounds, MotionRenderer } from '../engine/renderer';
import { snapPositionToGuides, updateTextLayer } from '../engine/layers';
import { TYPO_SHAPES } from '../engine/typoArt';
import { MODES_3D } from '../engine/scene3dMath';
import { ExportQuality, isShaderBackground } from '../engine/hdMath';
import {
  PreviewQuality,
  computeAdaptivePreviewPlan,
  updateImageLayer,
} from '../engine/editorialMedia';
import type { AnalyzedAudioTrack } from '../engine/audioEngine';

interface StagePreviewProps {
  config: StudioConfig;
  logoImage: HTMLImageElement | null;
  bgImage: HTMLImageElement | null;
  bgPreviewImage: HTMLImageElement | HTMLCanvasElement | null;
  textMaskImage: HTMLImageElement | null;
  textMaskPreviewImage: HTMLImageElement | HTMLCanvasElement | null;
  imageAssets: Record<string, HTMLImageElement>;
  imagePreviewAssets: Record<string, HTMLImageElement | HTMLCanvasElement>;
  previewQuality: PreviewQuality;
  onPreviewQualityChange: (q: PreviewQuality) => void;
  customFontFamily: string | null;
  audioTrack: AnalyzedAudioTrack | null;
  audioUrl: string | null;
  audioMuted: boolean;
  onToggleAudioMute: () => void;
  fontVersion: number;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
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

type DragSession =
  | {
      mode: 'move';
      id: string;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      rectWidth: number;
      rectHeight: number;
      siblings: { x: number; y: number }[];
    }
  | {
      mode: 'scale';
      id: string;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startScale: number;
      rectWidth: number;
      rectHeight: number;
    };

export const StagePreview: React.FC<StagePreviewProps> = ({
  config,
  logoImage,
  bgImage,
  bgPreviewImage,
  textMaskImage,
  textMaskPreviewImage,
  imageAssets,
  imagePreviewAssets,
  previewQuality,
  onPreviewQualityChange,
  customFontFamily,
  audioTrack,
  audioUrl,
  audioMuted,
  onToggleAudioMute,
  fontVersion,
  selectedLayerId,
  onSelectLayer,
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
  const canvasFrameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const rendererRef = useRef<MotionRenderer | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const [isPlaying, setIsPlaying] = useState(true);
  const [showSafeGuide, setShowSafeGuide] = useState(false);
  const [phase, setPhase] = useState(0.25);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [layerBounds, setLayerBounds] = useState<Record<string, LayerBounds>>({});
  const [activeGuides, setActiveGuides] = useState<{
    guideX: number | null;
    guideY: number | null;
    readout: string | null;
  } | null>(null);

  useEffect(() => {
    setDownloadNote(null);
    if (!exportResult) setPreviewModalOpen(false);
  }, [exportResult]);

  const handleDownloadClick = async () => {
    if (!exportResult) return;
    setDownloadNote(null);
    try {
      await triggerExportDownload(exportResult);
      setDownloadNote('Descarga iniciada');
    } catch {
      const saved = await saveExportWithFilePicker(exportResult);
      if (saved) {
        setDownloadNote('Archivo guardado');
      } else {
        setPreviewModalOpen(true);
      }
    }
  };

  const handleSaveAsClick = async () => {
    if (!exportResult) return;
    const saved = await saveExportWithFilePicker(exportResult);
    if (saved) {
      setDownloadNote('Archivo guardado');
    } else {
      await handleDownloadClick();
    }
  };

  const phaseRef = useRef(phase);
  const isPlayingRef = useRef(isPlaying);
  const isExportingRef = useRef(isExporting);
  const durationRef = useRef(config.duration);

  phaseRef.current = phase;
  isPlayingRef.current = isPlaying;
  isExportingRef.current = isExporting;
  durationRef.current = config.duration;

  const activeEffectsCount = config.effects.filter((l) => l.enabled && l.intensity > 0).length;
  const visibleImageLayerCount = config.image_layers.filter(
    (l) => l.visible && Boolean(imagePreviewAssets[l.id])
  ).length;

  // Adaptive lightweight preview plan: dynamically scales preview canvas & FPS pacing
  // based on scene complexity while leaving full-resolution MP4/GIF/PNG export untouched.
  const previewPlan = useMemo(
    () =>
      computeAdaptivePreviewPlan({
        stageW: config.width,
        stageH: config.height,
        fps: config.fps,
        quality: previewQuality,
        activeEffects: activeEffectsCount,
        is3D: config.mode_3d !== 'none',
        isShaderBg: isShaderBackground(config.background),
        hasCinemaPost:
          config.bloom > 0 || config.halation > 0 || config.color_grade !== 'none',
        hasBgImage: Boolean(bgPreviewImage),
        imageLayerCount: visibleImageLayerCount,
      }),
    [
      config.width,
      config.height,
      config.fps,
      previewQuality,
      activeEffectsCount,
      config.mode_3d,
      config.background,
      config.bloom,
      config.halation,
      config.color_grade,
      bgPreviewImage,
      visibleImageLayerCount,
    ]
  );

  const targetFpsRef = useRef(previewPlan.targetFps);
  targetFpsRef.current = previewPlan.targetFps;

  // Rebuild MotionRenderer whenever visual config, media, or adaptive preview dimensions change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = previewPlan.width;
    canvas.height = previewPlan.height;

    if (config.source === 'logo' && !logoImage) {
      rendererRef.current = null;
      setLayerBounds({});
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.fillStyle = '#0c0d10';
        ctx.fillRect(0, 0, previewPlan.width, previewPlan.height);
      }
      return;
    }

    const renderer = new MotionRenderer(config, previewPlan.width, previewPlan.height, {
      logoImage,
      bgImage: bgPreviewImage,
      textMaskImage: textMaskPreviewImage,
      imageAssets: imagePreviewAssets,
      customFontFamily,
      audioTrack,
    });
    rendererRef.current = renderer;
    setLayerBounds(renderer.getLayerBounds());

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
  }, [
    config,
    previewPlan.width,
    previewPlan.height,
    logoImage,
    bgPreviewImage,
    textMaskPreviewImage,
    imagePreviewAssets,
    customFontFamily,
    audioTrack,
    fontVersion,
  ]);

  // Synchronized preview playback for uploaded audio tracks
  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.muted = audioMuted;

    const shouldPlay =
      isPlaying && !isExporting && config.audio_mode === 'track' && Boolean(audioUrl);
    if (!shouldPlay) {
      el.pause();
      return;
    }

    const syncTime = () => {
      const target = config.audio_offset + phaseRef.current * config.duration;
      if (Number.isFinite(el.duration) && el.duration > 0) {
        const clamped = target % el.duration;
        if (Math.abs(el.currentTime - clamped) > 0.25) {
          el.currentTime = clamped;
        }
      }
    };
    syncTime();
    void el.play().catch(() => undefined);

    const timer = window.setInterval(syncTime, 280);
    return () => {
      window.clearInterval(timer);
      el.pause();
    };
  }, [isPlaying, isExporting, config.audio_mode, config.audio_offset, config.duration, audioUrl, audioMuted]);

  // Real-time periodic playback loop paced by adaptive targetFps
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastDraw = 0;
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

        const minFrameInterval = 1000 / Math.max(10, targetFpsRef.current);
        if (now - lastDraw >= minFrameInterval - 1) {
          lastDraw = now;
          const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            rendererRef.current.renderFrame(ctx, nextPhase);
          }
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

  // Full-resolution PNG snapshot using original uncompressed assets (independent of preview quality)
  const handleSnapshotPng = () => {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = config.width;
    outCanvas.height = config.height;
    const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const fullRenderer = new MotionRenderer(config, config.width, config.height, {
      logoImage,
      bgImage,
      textMaskImage,
      imageAssets,
      customFontFamily,
      audioTrack,
    });
    try {
      fullRenderer.renderFrame(ctx, phaseRef.current);
      const link = document.createElement('a');
      link.href = outCanvas.toDataURL('image/png');
      link.download = `fotograma-${config.width}x${config.height}-${Math.round(phaseRef.current * 100)}.png`;
      link.click();
    } finally {
      fullRenderer.dispose();
    }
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
  const activeShapeLabel =
    config.source === 'text' && config.typo_shape !== 'none'
      ? TYPO_SHAPES.find((s) => s.id === config.typo_shape)?.label ?? null
      : null;
  const active3DLabel =
    config.mode_3d !== 'none'
      ? MODES_3D.find((m) => m.id === config.mode_3d)?.label ?? null
      : null;
  const activeLayerCount =
    config.source === 'text' ? config.text_layers.length : 0;
  const hasCombinedLogo =
    config.source === 'text' && config.logo_overlay_enabled && Boolean(logoImage);
  const isTextDirectEditEnabled =
    config.mode_3d === 'none' &&
    config.source === 'text' &&
    (activeLayerCount > 0 || hasCombinedLogo);
  const isDirectEditEnabled = isTextDirectEditEnabled || visibleImageLayerCount > 0;

  const handleLayerPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    id: string
  ) => {
    if (!isDirectEditEnabled) return;
    e.stopPropagation();
    onSelectLayer(id);

    const frameRect = canvasFrameRef.current?.getBoundingClientRect();
    if (!frameRect || frameRect.width < 10 || frameRect.height < 10) return;

    const cfg = configRef.current;
    const isLogo = id === '__logo__';
    const isImage = id.startsWith('img:');
    const imgId = isImage ? id.slice(4) : null;
    const imageLayer = imgId ? cfg.image_layers.find((l) => l.id === imgId) ?? null : null;
    const textLayer = !isLogo && !isImage ? cfg.text_layers.find((l) => l.id === id) ?? null : null;
    if (!isLogo && !imageLayer && !textLayer) return;

    const siblings: { x: number; y: number }[] = [];
    for (const other of cfg.text_layers) {
      if (other.visible && other.id !== id) {
        siblings.push({ x: other.x, y: other.y });
      }
    }
    for (const otherImg of cfg.image_layers) {
      if (otherImg.visible && `img:${otherImg.id}` !== id) {
        siblings.push({ x: otherImg.x, y: otherImg.y });
      }
    }
    if (!isLogo && hasCombinedLogo) {
      siblings.push({ x: cfg.logo_x, y: cfg.logo_y });
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }

    dragRef.current = {
      mode: 'move',
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: isLogo ? cfg.logo_x : imageLayer ? imageLayer.x : textLayer!.x,
      startY: isLogo ? cfg.logo_y : imageLayer ? imageLayer.y : textLayer!.y,
      rectWidth: frameRect.width,
      rectHeight: frameRect.height,
      siblings,
    };
  };

  const handleScalePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    id: string
  ) => {
    if (!isDirectEditEnabled) return;
    e.stopPropagation();
    onSelectLayer(id);

    const frameRect = canvasFrameRef.current?.getBoundingClientRect();
    if (!frameRect || frameRect.width < 10 || frameRect.height < 10) return;

    const cfg = configRef.current;
    const isLogo = id === '__logo__';
    const isImage = id.startsWith('img:');
    const imgId = isImage ? id.slice(4) : null;
    const imageLayer = imgId ? cfg.image_layers.find((l) => l.id === imgId) ?? null : null;
    const textLayer = !isLogo && !isImage ? cfg.text_layers.find((l) => l.id === id) ?? null : null;
    if (!isLogo && !imageLayer && !textLayer) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }

    dragRef.current = {
      mode: 'scale',
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScale: isLogo ? cfg.logo_scale : imageLayer ? imageLayer.scale : textLayer!.scale,
      rectWidth: frameRect.width,
      rectHeight: frameRect.height,
    };
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    if (session.mode === 'move') {
      const dxPct = ((e.clientX - session.startClientX) / session.rectWidth) * 100;
      const dyPct = ((e.clientY - session.startClientY) / session.rectHeight) * 100;
      const rawX = session.startX + dxPct;
      const rawY = session.startY + dyPct;

      const snapped = e.altKey
        ? {
            x: Math.round(Math.max(5, Math.min(95, rawX)) * 10) / 10,
            y: Math.round(Math.max(5, Math.min(95, rawY)) * 10) / 10,
            guideX: null,
            guideY: null,
          }
        : snapPositionToGuides(rawX, rawY, session.siblings);

      setActiveGuides({
        guideX: snapped.guideX,
        guideY: snapped.guideY,
        readout: `X ${Math.round(snapped.x)}% · Y ${Math.round(snapped.y)}%`,
      });

      if (session.id === '__logo__') {
        onPatchConfig({ logo_x: snapped.x, logo_y: snapped.y });
      } else if (session.id.startsWith('img:')) {
        onPatchConfig({
          image_layers: updateImageLayer(configRef.current.image_layers, session.id.slice(4), {
            x: snapped.x,
            y: snapped.y,
          }),
        });
      } else {
        onPatchConfig({
          text_layers: updateTextLayer(configRef.current.text_layers, session.id, {
            x: snapped.x,
            y: snapped.y,
          }),
        });
      }
      return;
    }

    const deltaDiag =
      ((e.clientX - session.startClientX) / session.rectWidth +
        (e.clientY - session.startClientY) / session.rectHeight) *
      65;
    const maxScale = session.id.startsWith('img:') ? 140 : 95;
    const nextScale = Math.round(Math.max(8, Math.min(maxScale, session.startScale + deltaDiag)));

    setActiveGuides({
      guideX: null,
      guideY: null,
      readout: `Tamaño ${nextScale}%`,
    });

    if (session.id === '__logo__') {
      onPatchConfig({ logo_scale: nextScale });
    } else if (session.id.startsWith('img:')) {
      onPatchConfig({
        image_layers: updateImageLayer(configRef.current.image_layers, session.id.slice(4), {
          scale: nextScale,
        }),
      });
    } else {
      onPatchConfig({
        text_layers: updateTextLayer(configRef.current.text_layers, session.id, {
          scale: nextScale,
        }),
      });
    }
  };

  const handleOverlayPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
      setActiveGuides(null);
    }
  };

  const interactiveItems = useMemo(() => {
    if (!isDirectEditEnabled) return [] as { id: string; label: string; bounds: LayerBounds }[];
    const items: { id: string; label: string; bounds: LayerBounds }[] = [];

    for (const imgLayer of config.image_layers) {
      const key = `img:${imgLayer.id}`;
      if (imgLayer.visible && imgLayer.z === 'back' && layerBounds[key]) {
        items.push({ id: key, label: imgLayer.name, bounds: layerBounds[key] });
      }
    }

    if (isTextDirectEditEnabled) {
      if (hasCombinedLogo && config.logo_z === 'back' && layerBounds['__logo__']) {
        items.push({ id: '__logo__', label: 'Logotipo', bounds: layerBounds['__logo__'] });
      }
      for (const layer of config.text_layers) {
        if (layer.visible && layerBounds[layer.id]) {
          items.push({ id: layer.id, label: layer.text, bounds: layerBounds[layer.id] });
        }
      }
      if (hasCombinedLogo && config.logo_z === 'front' && layerBounds['__logo__']) {
        items.push({ id: '__logo__', label: 'Logotipo', bounds: layerBounds['__logo__'] });
      }
    }

    for (const imgLayer of config.image_layers) {
      const key = `img:${imgLayer.id}`;
      if (imgLayer.visible && imgLayer.z === 'front' && layerBounds[key]) {
        items.push({ id: key, label: imgLayer.name, bounds: layerBounds[key] });
      }
    }
    return items;
  }, [
    isDirectEditEnabled,
    isTextDirectEditEnabled,
    hasCombinedLogo,
    config.logo_z,
    config.text_layers,
    config.image_layers,
    layerBounds,
  ]);

  return (
    <main className="flex-1 min-w-0 flex flex-col bg-[#0d0e11] overflow-y-auto lg:overflow-hidden">
      {/* Main Canvas Stage */}
      <div
        ref={stageContainerRef}
        className="flex-1 min-h-[280px] sm:min-h-[340px] flex flex-col items-center justify-center p-4 sm:p-6 relative select-none"
      >
        <div
          ref={canvasFrameRef}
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

          {/* Interactive Multi-Layer Selection, Drag & Magnetic Guides Overlay (Excluded from Canvas Exports) */}
          {isDirectEditEnabled && interactiveItems.length > 0 && (
            <div
              data-testid="stage-layer-overlay"
              className="absolute inset-0 touch-none"
              onClick={() => onSelectLayer(null)}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerEnd}
              onPointerCancel={handleOverlayPointerEnd}
            >
              {/* Magnetic Snap Guide Hairlines */}
              {activeGuides?.guideX !== null && activeGuides?.guideX !== undefined && (
                <div
                  data-testid="snap-guide-x"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#e59938]/85"
                  style={{ left: `${activeGuides.guideX}%` }}
                />
              )}
              {activeGuides?.guideY !== null && activeGuides?.guideY !== undefined && (
                <div
                  data-testid="snap-guide-y"
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 h-px bg-[#e59938]/85"
                  style={{ top: `${activeGuides.guideY}%` }}
                />
              )}

              {/* Live Coordinate / Scale Readout While Dragging */}
              {activeGuides?.readout && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/80 border border-[#e59938]/40 text-[10px] font-mono tabular-nums text-[#f5d3a3] whitespace-nowrap"
                >
                  {activeGuides.readout}
                </div>
              )}

              {interactiveItems.map(({ id, label, bounds }) => {
                const isSelected = selectedLayerId === id;
                const boxW = Math.max(8, bounds.w);
                const boxH = Math.max(8, bounds.h);
                return (
                  <div
                    key={id}
                    data-testid={`stage-layer-box-${id}`}
                    data-selected={isSelected ? 'true' : 'false'}
                    role="button"
                    tabIndex={0}
                    aria-label={`Capa ${label}. Arrastra para mover`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLayer(id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectLayer(id);
                      }
                    }}
                    onPointerDown={(e) => handleLayerPointerDown(e, id)}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-sm transition-colors ${
                      isSelected
                        ? 'border border-[#e59938]/90 bg-[#e59938]/[0.05] cursor-grab active:cursor-grabbing z-20'
                        : 'border border-transparent hover:border-white/30 cursor-grab z-10'
                    }`}
                    style={{
                      left: `${bounds.x}%`,
                      top: `${bounds.y}%`,
                      width: `${boxW}%`,
                      height: `${boxH}%`,
                    }}
                  >
                    {isSelected && (
                      <div
                        data-testid={`stage-scale-handle-${id}`}
                        aria-label={`Cambiar tamaño de ${label}`}
                        title="Arrastra para ajustar el tamaño"
                        onPointerDown={(e) => handleScalePointerDown(e, id)}
                        className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-[2px] bg-[#e59938] border border-[#0d0e11] cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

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
          {activeLayerCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {activeLayerCount} {activeLayerCount === 1 ? 'capa' : 'capas'}
              </span>
            </>
          )}
          {hasCombinedLogo && (
            <>
              <span aria-hidden="true">·</span>
              <span>+ Logo</span>
            </>
          )}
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
          {(config.bloom > 0 ||
            config.halation > 0 ||
            config.color_grade !== 'none' ||
            isShaderBackground(config.background)) && (
            <>
              <span aria-hidden="true">·</span>
              <span>HD</span>
            </>
          )}
          {config.audio_mode !== 'off' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {config.audio_mode === 'bpm' ? `${config.audio_bpm} BPM` : 'Audio'}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Vista previa en tiempo real</span>
        </div>
      </div>

      {audioUrl && <audio ref={audioElRef} src={audioUrl} preload="auto" className="hidden" />}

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

        {config.audio_mode === 'track' && audioUrl && (
          <button
            type="button"
            onClick={onToggleAudioMute}
            aria-label={audioMuted ? 'Activar audio' : 'Silenciar audio'}
            title={audioMuted ? 'Activar audio' : 'Silenciar audio'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#1d2028] hover:bg-[#272b36] text-[#f5f2eb] border border-white/[0.08] transition-colors shrink-0"
          >
            {audioMuted ? (
              <VolumeX className="w-4 h-4 text-[#8c909c]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#e59938]" aria-hidden="true" />
            )}
          </button>
        )}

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
          {/* Lightweight Adaptive Preview Quality Toggle */}
          <div
            role="radiogroup"
            aria-label="Calidad de vista previa"
            title="Ajusta la ligereza de la vista previa. La exportación MP4/GIF/PNG siempre sale en HD completo."
            className="inline-flex p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.08]"
          >
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'light', label: 'Ligera' },
                { id: 'full', label: 'Fiel' },
              ] as { id: PreviewQuality; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                data-testid={`preview-quality-${opt.id}`}
                aria-checked={previewQuality === opt.id}
                onClick={() => onPreviewQualityChange(opt.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  previewQuality === opt.id
                    ? 'bg-[#23262f] text-[#f5f2eb]'
                    : 'text-[#8c909c] hover:text-[#d5d2ca]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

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
            title="Guardar fotograma actual en PNG a resolución completa"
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

          {/* Export Supersampling Quality */}
          <div>
            <span className="block text-[11px] text-[#969aa6] mb-1">Calidad</span>
            <div
              role="radiogroup"
              aria-label="Calidad de exportación"
              title="HD 2× renderiza al doble de resolución interna con antialiasing suave"
              className="inline-flex p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.09]"
            >
              {(
                [
                  { id: 'standard', label: '1×' },
                  { id: 'hd2x', label: 'HD 2×' },
                ] as { id: ExportQuality; label: string }[]
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  role="radio"
                  data-testid={`export-quality-${q.id}`}
                  aria-checked={config.export_quality === q.id}
                  onClick={() => onPatchConfig({ export_quality: q.id })}
                  className={`px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    config.export_quality === q.id
                      ? q.id === 'hd2x'
                        ? 'bg-[#e59938]/20 text-[#f5d3a3]'
                        : 'bg-[#252833] text-[#f5f2eb]'
                      : 'text-[#8c909c] hover:text-[#d5d2ca]'
                  }`}
                >
                  {q.label}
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
                disabled={needsLogo || !exportValidation.ok}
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
          {!exportValidation.ok ? (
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
                    : `Codificando ${exportFormat.toUpperCase()}…`}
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
              className="w-full flex flex-wrap items-center justify-between gap-2 py-1.5 px-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25"
              role="status"
            >
              <div className="inline-flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {exportResult.format.toUpperCase()} listo ·{' '}
                  <span className="font-mono tabular-nums">{formatBytes(exportResult.bytes)}</span>
                  {downloadNote && (
                    <span className="text-emerald-200/80 ml-2">· {downloadNote}</span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#f5f2eb] bg-[#1e222b] hover:bg-[#282d38] border border-white/[0.1] rounded-md transition-colors whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ver</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadClick()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#111216] bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descargar archivo</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[#7f838f]">
              {exportFormat === 'mp4'
                ? ffmpegAvailable === false
                  ? 'MP4 H.264 directo en tu navegador (WebCodecs, sin audio). Activa bucle continuo en tu reproductor.'
                  : `MP4 H.264 Rec.709 (yuv420p, CRF ${config.export_quality === 'hd2x' ? '15 · HD 2×' : '17'}, ${
                      config.audio_mode === 'track' && audioTrack && config.audio_include_in_mp4
                        ? 'audio AAC 192 kbps'
                        : 'sin audio'
                    }). Activa bucle continuo en tu reproductor de escenario.`
                : ffmpegAvailable === false
                ? 'GIF de 256 colores con repetición infinita generado directamente en tu navegador.'
                : 'GIF con paleta global de 256 colores, tramado Bayer y repetición infinita (loop=0).'}
            </p>
          )}
        </div>
      </section>

      {/* Exported File Preview & Direct Save Modal */}
      {previewModalOpen && exportResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa del archivo exportado"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl rounded-xl border border-white/[0.12] bg-[#141519] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#f5f2eb] truncate">
                  {exportResult.fileName}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#8c909c]">
                  {exportResult.format.toUpperCase()} · {formatBytes(exportResult.bytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                aria-label="Cerrar vista previa"
                className="p-1.5 rounded-md text-[#969aa6] hover:text-[#f5f2eb] hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 bg-[#0b0c0f] flex items-center justify-center">
              {exportResult.format === 'mp4' ? (
                <video
                  src={exportResult.downloadUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-w-full max-h-[60vh] rounded-lg border border-white/[0.08] bg-black"
                />
              ) : (
                <img
                  src={exportResult.downloadUrl}
                  alt="GIF animado exportado"
                  className="max-w-full max-h-[60vh] rounded-lg border border-white/[0.08] bg-black"
                />
              )}
            </div>

            <div className="px-4 py-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#8c909c]">
                Si tu navegador bloquea la descarga automática, usa Guardar como o clic derecho en el reproductor.
              </p>
              <div className="flex items-center gap-2">
                {supportsSaveFilePicker() && (
                  <button
                    type="button"
                    onClick={() => void handleSaveAsClick()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#f5f2eb] bg-[#1e222b] hover:bg-[#282d38] border border-white/[0.1] rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>Guardar como…</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDownloadClick()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#111216] bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descargar {exportResult.format.toUpperCase()}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
