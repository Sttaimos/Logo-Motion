/**
 * Client-side deterministic frame generator & FFmpeg export streamer.
 * Renders exact periodic frames (phase = i / totalFrames) using MotionRenderer
 * and streams them to /api/export/* with live progress & cancellation.
 */
import { ExportFormat, StudioConfig, normalizeConfig, validateExportSettings } from './config';
import { MotionRenderer } from './renderer';

export interface ExportResult {
  id: string;
  format: ExportFormat;
  bytes: number;
  downloadUrl: string;
}

export interface ExportProgress {
  stage: 'rendering' | 'encoding';
  percent: number;
  frame: number;
  totalFrames: number;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo codificar el fotograma en PNG.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function runStudioExport(params: {
  config: StudioConfig;
  format: ExportFormat;
  projectName: string;
  logoImage: HTMLImageElement | null;
  customFontFamily: string | null;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult> {
  const { format, projectName, logoImage, customFontFamily, signal, onProgress } = params;
  const cfg = normalizeConfig(params.config);

  if (cfg.source === 'logo' && !logoImage) {
    throw new Error('Importa un logotipo PNG, JPEG o WebP antes de exportar.');
  }

  const check = validateExportSettings(cfg, format);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const { totalFrames } = check;

  const startRes = await fetch('/api/export/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      width: cfg.width,
      height: cfg.height,
      fps: cfg.fps,
      totalFrames,
      format,
    }),
    signal,
  });

  if (!startRes.ok) {
    const errBody = (await startRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'No se pudo iniciar la exportación.');
  }

  const { id } = (await startRes.json()) as { id: string };

  const cancelRemote = () => {
    void fetch(`/api/export/${id}/cancel`, { method: 'POST' }).catch(() => undefined);
  };
  signal.addEventListener('abort', cancelRemote, { once: true });

  let renderer: MotionRenderer | null = null;
  try {
    const offscreen = document.createElement('canvas');
    offscreen.width = cfg.width;
    offscreen.height = cfg.height;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Contexto 2D no disponible.');

    renderer = new MotionRenderer(cfg, cfg.width, cfg.height, {
      logoImage,
      customFontFamily,
    });

    const renderWeight = format === 'gif' ? 76 : 84;

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) {
        throw new DOMException('Cancelado', 'AbortError');
      }
      renderer.renderFrame(ctx, i / totalFrames);
      const blob = await canvasToPngBlob(offscreen);
      const frameRes = await fetch(`/api/export/${id}/frame/${i}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: blob,
        signal,
      });
      if (!frameRes.ok) {
        const errBody = (await frameRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Error enviando fotograma al codificador.');
      }

      const pct = Math.min(renderWeight, Math.round(((i + 1) / totalFrames) * renderWeight));
      onProgress({
        stage: 'rendering',
        percent: pct,
        frame: i + 1,
        totalFrames,
      });

      // Yield briefly to keep UI & Cancel button responsive
      if (i % 2 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    onProgress({
      stage: 'encoding',
      percent: format === 'gif' ? 85 : 90,
      frame: totalFrames,
      totalFrames,
    });

    const finishRes = await fetch(`/api/export/${id}/finish`, {
      method: 'POST',
      signal,
    });
    if (!finishRes.ok) {
      const errBody = (await finishRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Error al codificar el archivo final.');
    }

    const result = (await finishRes.json()) as ExportResult;
    const safeName =
      projectName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'logo-motion';

    onProgress({
      stage: 'encoding',
      percent: 100,
      frame: totalFrames,
      totalFrames,
    });

    return {
      ...result,
      downloadUrl: `${result.downloadUrl}?name=${encodeURIComponent(safeName)}`,
    };
  } finally {
    renderer?.dispose();
    signal.removeEventListener('abort', cancelRemote);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
