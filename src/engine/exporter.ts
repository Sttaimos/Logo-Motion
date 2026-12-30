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

type FrameUploadFormat = 'jpg' | 'png';

function canvasToFrameBlob(
  canvas: HTMLCanvasElement,
  frameFormat: FrameUploadFormat
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const mime = frameFormat === 'jpg' ? 'image/jpeg' : 'image/png';
    const quality = frameFormat === 'jpg' ? 0.95 : undefined;
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo codificar el fotograma.'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

function waitMs(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Cancelado', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelado', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

class ServerTransportError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ServerTransportError';
    this.status = status;
  }
}

async function uploadFrameWithRetry(
  id: string,
  index: number,
  payload: ArrayBuffer,
  signal: AbortSignal
): Promise<void> {
  const maxAttempts = 3;
  let lastStatus = 0;
  let lastMessage = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal.aborted) {
      throw new DOMException('Cancelado', 'AbortError');
    }

    try {
      const res = await fetch(`/api/export/${id}/frame/${index}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: payload,
        signal,
      });

      if (res.ok) return;

      lastStatus = res.status;
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      lastMessage = errBody.error || '';

      // Do not retry user cancellation or explicit client validation errors (except 429)
      if (res.status === 409) {
        throw new DOMException('Cancelado', 'AbortError');
      }
      const isRetryable =
        res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;

      if (!isRetryable || attempt === maxAttempts) {
        const fallback = `Error enviando fotograma ${index + 1} al codificador (HTTP ${res.status}).`;
        const isTransport =
          res.status === 404 ||
          res.status === 413 ||
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504;
        if (isTransport) {
          throw new ServerTransportError(lastMessage || fallback, res.status);
        }
        throw new Error(lastMessage || fallback);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      if (err instanceof ServerTransportError) throw err;
      if (err instanceof Error && lastStatus > 0 && lastStatus < 500 && lastStatus !== 429) {
        throw err;
      }
      if (attempt === maxAttempts) {
        throw new ServerTransportError(
          lastMessage ||
            `Error de red enviando fotograma ${index + 1} al codificador.`,
          lastStatus || 0
        );
      }
    }

    await waitMs(attempt * 300, signal);
  }
}

const DOWNLOAD_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB keeps every response well below Cloud Run's 32 MiB cap

async function downloadExportInChunks(
  id: string,
  totalBytes: number,
  mime: string,
  signal: AbortSignal
): Promise<Blob> {
  if (totalBytes <= DOWNLOAD_CHUNK_BYTES) {
    const res = await fetch(`/api/export/${id}/file?inline=1`, { signal });
    if (!res.ok) {
      throw new ServerTransportError(
        `Error descargando archivo codificado (HTTP ${res.status}).`,
        res.status
      );
    }
    const raw = await res.blob();
    if (!raw || raw.size === 0) {
      throw new Error('El archivo generado está vacío.');
    }
    return raw.type ? raw : new Blob([raw], { type: mime });
  }

  const parts: ArrayBuffer[] = [];
  for (let start = 0; start < totalBytes; start += DOWNLOAD_CHUNK_BYTES) {
    const end = Math.min(totalBytes - 1, start + DOWNLOAD_CHUNK_BYTES - 1);
    let chunkBuf: ArrayBuffer | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
      try {
        const res = await fetch(`/api/export/${id}/file?inline=1`, {
          headers: { Range: `bytes=${start}-${end}` },
          signal,
        });
        if (res.status === 206 || res.status === 200) {
          chunkBuf = await res.arrayBuffer();
          if (res.status === 200) {
            return new Blob([chunkBuf], { type: mime });
          }
          break;
        }
        if (attempt === 3) {
          throw new ServerTransportError(
            `Error descargando bloque del archivo (HTTP ${res.status}).`,
            res.status
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        if (err instanceof ServerTransportError) throw err;
        if (attempt === 3) {
          throw new ServerTransportError('Error de red descargando el archivo codificado.', 0);
        }
      }
      await waitMs(attempt * 300, signal);
    }
    if (chunkBuf) parts.push(chunkBuf);
  }
  return new Blob(parts, { type: mime });
}

async function pollEncodingUntilDone(
  id: string,
  totalFrames: number,
  signal: AbortSignal,
  onProgress: (p: ExportProgress) => void
): Promise<number> {
  let consecutiveTransportFailures = 0;
  const maxWaitMs = 5 * 60 * 1000;
  const startedAt = Date.now();

  while (Date.now() - startedAt < maxWaitMs) {
    if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
    await waitMs(400, signal);

    let res: Response;
    try {
      res = await fetch(`/api/export/${id}/status`, { signal });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      consecutiveTransportFailures += 1;
      if (consecutiveTransportFailures >= 4) {
        throw new ServerTransportError('Se perdió la conexión con el codificador.', 0);
      }
      continue;
    }

    if (!res.ok) {
      if (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504) {
        consecutiveTransportFailures += 1;
        if (res.status === 404 || consecutiveTransportFailures >= 4) {
          throw new ServerTransportError(
            `Error consultando el codificador (HTTP ${res.status}).`,
            res.status
          );
        }
        continue;
      }
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Error al codificar el archivo final (HTTP ${res.status}).`);
    }

    consecutiveTransportFailures = 0;
    const data = (await res.json().catch(() => null)) as {
      status?: string;
      bytes?: number;
      progress?: number;
      error?: string | null;
    } | null;

    if (!data || !data.status) {
      throw new ServerTransportError('Respuesta inválida del codificador.', 502);
    }

    if (data.status === 'cancelled') {
      throw new DOMException('Cancelado', 'AbortError');
    }
    if (data.status === 'error') {
      throw new Error(data.error || 'Error al codificar el archivo final.');
    }
    if (data.status === 'done') {
      return Number(data.bytes || 0);
    }

    onProgress({
      stage: 'encoding',
      percent: Math.min(97, Math.max(82, Math.round(data.progress ?? 88))),
      frame: totalFrames,
      totalFrames,
    });
  }

  throw new ServerTransportError('Tiempo de espera agotado al codificar el archivo.', 504);
}

export async function runStudioExport(params: {
  config: StudioConfig;
  format: ExportFormat;
  projectName: string;
  logoImage: HTMLImageElement | null;
  customFontFamily: string | null;
  bgImage?: HTMLImageElement | null;
  textMaskImage?: HTMLImageElement | null;
  imageAssets?: Record<string, HTMLImageElement>;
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
    bgImage,
    textMaskImage,
    imageAssets,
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

  // Use high-quality JPEG (q=0.95) for opaque frames (MP4 & GIF): ~10x smaller & faster upload/decode
  const frameFormat: FrameUploadFormat = 'jpg';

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
        frameFormat,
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

  let remoteCompleted = false;
  let remoteCancelled = false;
  const cancelRemote = () => {
    if (remoteCompleted || remoteCancelled) return;
    remoteCancelled = true;
    void fetch(`/api/export/${id}/cancel`, { method: 'POST' }).catch(() => undefined);
  };
  signal.addEventListener('abort', cancelRemote, { once: true });

  let renderer: MotionRenderer | null = null;
  let ssCanvas: HTMLCanvasElement | null = null;
  let transportFallbackError: ServerTransportError | null = null;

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
      bgImage: bgImage ?? null,
      textMaskImage: textMaskImage ?? null,
      imageAssets: imageAssets ?? {},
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
      const audioBuffer = await audioFile.arrayBuffer();
      const audioRes = await fetch(
        `/api/export/${id}/audio?ext=${encodeURIComponent(ext)}&offset=${encodeURIComponent(
          cfg.audio_offset.toFixed(2)
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: audioBuffer,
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
      const blob = await canvasToFrameBlob(offscreen, frameFormat);
      const payload = await blob.arrayBuffer();
      await uploadFrameWithRetry(id, i, payload, signal);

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
      `/api/export/${id}/finish?async=1&name=${encodeURIComponent(safeName)}`,
      {
        method: 'POST',
        signal,
      }
    );
    if (!finishRes.ok) {
      const errBody = (await finishRes.json().catch(() => ({}))) as { error?: string };
      const isTransport =
        finishRes.status === 404 ||
        finishRes.status === 413 ||
        finishRes.status === 502 ||
        finishRes.status === 503 ||
        finishRes.status === 504;
      const msg =
        errBody.error || `Error al codificar el archivo final (HTTP ${finishRes.status}).`;
      if (isTransport) {
        throw new ServerTransportError(msg, finishRes.status);
      }
      throw new Error(msg);
    }

    const encodedBytes = await pollEncodingUntilDone(id, totalFrames, signal, onProgress);
    if (encodedBytes <= 0) {
      throw new Error('El archivo generado está vacío.');
    }

    const mime = format === 'mp4' ? 'video/mp4' : 'image/gif';
    const blob = await downloadExportInChunks(id, encodedBytes, mime, signal);
    if (!blob || blob.size === 0) {
      throw new Error('El archivo generado está vacío.');
    }
    remoteCompleted = true;
    void fetch(`/api/export/${id}/cleanup`, { method: 'POST' }).catch(() => undefined);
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
  } catch (err) {
    cancelRemote();
    if (err instanceof ServerTransportError && !signal.aborted) {
      transportFallbackError = err;
    } else {
      throw err;
    }
  } finally {
    renderer?.dispose();
    if (ssCanvas) {
      ssCanvas.width = 1;
      ssCanvas.height = 1;
    }
    signal.removeEventListener('abort', cancelRemote);
  }

  // Fallback to browser-native encoder when server transport fails (e.g. proxy limit or instance switch)
  if (transportFallbackError) {
    try {
      return await runBrowserExport(params);
    } catch {
      throw transportFallbackError;
    }
  }

  throw new Error('No se pudo completar la exportación.');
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
