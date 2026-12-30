/**
 * Client-side deterministic frame generator & FFmpeg export streamer.
 * Renders exact periodic frames (phase = i / totalFrames) using MotionRenderer
 * and streams them to /api/export/* with live progress & cancellation.
 */
import { ExportFormat, StudioConfig, normalizeConfig, validateExportSettings } from './config';
import { computeSupersampledSize } from './hdMath';
import type { AnalyzedAudioTrack } from './audioEngine';
import { MotionRenderer } from './renderer';
import { runBrowserExport } from './clientExporter';

export interface ExportResult {
  id: string;
  format: ExportFormat;
  bytes: number;
  downloadUrl: string;
  fileName: string;
  blob?: Blob;
  isLocalBlob?: boolean;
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
  audioTrack?: AnalyzedAudioTrack | null;
  audioFile?: File | null;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
  preferBrowser?: boolean;
}): Promise<ExportResult> {
  const {
    format,
    projectName,
    logoImage,
    customFontFamily,
    audioTrack,
    audioFile,
    signal,
    onProgress,
    preferBrowser,
  } = params;
  const cfg = normalizeConfig(params.config);

  if (cfg.source === 'logo' && !logoImage) {
    throw new Error('Importa un logotipo PNG, JPEG o WebP antes de exportar.');
  }

  const check = validateExportSettings(cfg, format);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const { totalFrames } = check;

  if (preferBrowser) {
    return runBrowserExport(params);
  }

  let startRes: Response;
  try {
    startRes = await fetch('/api/export/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        width: cfg.width,
        height: cfg.height,
        fps: cfg.fps,
        totalFrames,
        format,
        quality: cfg.export_quality,
      }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return runBrowserExport(params);
  }

  const contentType = startRes.headers.get('content-type') || '';
  if (
    startRes.status === 404 ||
    startRes.status === 405 ||
    startRes.status === 502 ||
    startRes.status === 503 ||
    !contentType.includes('application/json')
  ) {
    return runBrowserExport(params);
  }

  if (!startRes.ok) {
    const errBody = (await startRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'No se pudo iniciar la exportación.');
  }

  const { id } = (await startRes.json()) as { id?: string };
  if (!id) {
    return runBrowserExport(params);
  }

  const cancelRemote = () => {
    void fetch(`/api/export/${id}/cancel`, { method: 'POST' }).catch(() => undefined);
  };
  signal.addEventListener('abort', cancelRemote, { once: true });

  let renderer: MotionRenderer | null = null;
  let ssCanvas: HTMLCanvasElement | null = null;
  try {
    const offscreen = document.createElement('canvas');
    offscreen.width = cfg.width;
    offscreen.height = cfg.height;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Contexto 2D no disponible.');

    const ss = computeSupersampledSize(cfg.width, cfg.height, cfg.export_quality);
    const useSupersample = ss.factor > 1;
    let renderCtx = ctx;
    if (useSupersample) {
      ssCanvas = document.createElement('canvas');
      ssCanvas.width = ss.renderW;
      ssCanvas.height = ss.renderH;
      const hiCtx = ssCanvas.getContext('2d', { willReadFrequently: true });
      if (!hiCtx) throw new Error('Contexto 2D HD no disponible.');
      renderCtx = hiCtx;
    }

    renderer = new MotionRenderer(cfg, ss.renderW, ss.renderH, {
      logoImage,
      customFontFamily,
      audioTrack: audioTrack ?? null,
    });

    if (
      format === 'mp4' &&
      cfg.audio_mode === 'track' &&
      cfg.audio_include_in_mp4 &&
      audioFile &&
      audioFile.size > 0 &&
      audioFile.size <= 25 * 1024 * 1024
    ) {
      const ext = (audioFile.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
      const audioRes = await fetch(
        `/api/export/${id}/audio?ext=${encodeURIComponent(ext)}&offset=${encodeURIComponent(
          cfg.audio_offset.toFixed(2)
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: audioFile,
          signal,
        }
      );
      if (!audioRes.ok) {
        const errBody = (await audioRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'No se pudo adjuntar la pista de audio al MP4.');
      }
    }

    const renderWeight = format === 'gif' ? 76 : 84;

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) {
        throw new DOMException('Cancelado', 'AbortError');
      }
      renderer.renderFrame(renderCtx, i / totalFrames);
      if (useSupersample && ssCanvas) {
        ctx.clearRect(0, 0, cfg.width, cfg.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(ssCanvas, 0, 0, ss.renderW, ss.renderH, 0, 0, cfg.width, cfg.height);
      }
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

    const safeName =
      projectName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'logo-motion';
    const fileName = `${safeName}.${format}`;

    const finishRes = await fetch(
      `/api/export/${id}/finish?binary=1&name=${encodeURIComponent(safeName)}`,
      {
        method: 'POST',
        signal,
      }
    );
    if (!finishRes.ok) {
      const errBody = (await finishRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Error al codificar el archivo final.');
    }

    const mime = format === 'mp4' ? 'video/mp4' : 'image/gif';
    const rawBlob = await finishRes.blob();
    if (!rawBlob || rawBlob.size === 0) {
      throw new Error('El archivo generado está vacío.');
    }
    const blob = rawBlob.type ? rawBlob : new Blob([rawBlob], { type: mime });
    const downloadUrl = URL.createObjectURL(blob);

    onProgress({
      stage: 'encoding',
      percent: 100,
      frame: totalFrames,
      totalFrames,
    });

    return {
      id,
      format,
      bytes: blob.size,
      downloadUrl,
      fileName,
      blob,
      isLocalBlob: true,
    };
  } finally {
    renderer?.dispose();
    if (ssCanvas) {
      ssCanvas.width = 1;
      ssCanvas.height = 1;
    }
    signal.removeEventListener('abort', cancelRemote);
  }
}

export async function triggerExportDownload(result: ExportResult): Promise<void> {
  const fileName = result.fileName || `logo-motion.${result.format}`;
  let blob = result.blob;
  if (!blob) {
    const res = await fetch(result.downloadUrl);
    if (!res.ok) {
      throw new Error('No se pudo recuperar el archivo para descargar.');
    }
    blob = await res.blob();
  }

  const freshUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = freshUrl;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(freshUrl);
  }, 60_000);
}

interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export function supportsSaveFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as SavePickerWindow).showSaveFilePicker === 'function';
}

export async function saveExportWithFilePicker(result: ExportResult): Promise<boolean> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (!picker) return false;

  const fileName = result.fileName || `logo-motion.${result.format}`;
  const mime = result.format === 'mp4' ? 'video/mp4' : 'image/gif';
  let blob = result.blob;
  if (!blob) {
    const res = await fetch(result.downloadUrl);
    if (!res.ok) throw new Error('No se pudo recuperar el archivo.');
    blob = await res.blob();
  }

  try {
    const handle = await picker({
      suggestedName: fileName,
      types: [
        {
          description: result.format === 'mp4' ? 'Video MP4' : 'Imagen GIF animada',
          accept: { [mime]: [`.${result.format}`] },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return true;
    }
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
