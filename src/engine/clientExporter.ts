/**
 * Browser-native deterministic MP4 (WebCodecs H.264 + mp4-muxer) and GIF (gifenc) exporter.
 * Used automatically whenever server FFmpeg is unavailable (e.g., static hosting or minimal containers).
 */
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ExportFormat, StudioConfig, normalizeConfig, validateExportSettings } from './config';
import { computeSupersampledSize } from './hdMath';
import type { AnalyzedAudioTrack } from './audioEngine';
import { MotionRenderer } from './renderer';
import type { ExportProgress, ExportResult } from './exporter';

const H264_PROFILES = [
  'avc1.640033', // High Level 5.1 (up to 4K)
  'avc1.64002a', // High Level 4.2 (up to 1080p60)
  'avc1.4d002a', // Main Level 4.2
  'avc1.42002a', // Baseline Level 4.2
  'avc1.42001f', // Baseline Level 3.1 (720p)
];

async function pickH264CodecConfig(
  width: number,
  height: number,
  fps: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const pixels = width * height;
  const bitrate = Math.min(20_000_000, Math.max(2_500_000, Math.round(pixels * fps * 0.14)));

  for (const codec of H264_PROFILES) {
    const candidate: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      avc: { format: 'avc' },
    };
    try {
      const support = await VideoEncoder.isConfigSupported(candidate);
      if (support.supported) {
        return support.config ?? candidate;
      }
    } catch {
      // try next profile
    }
  }
  return null;
}

async function encodeGifInBrowser(
  cfg: StudioConfig,
  totalFrames: number,
  renderFrameToTarget: (phase: number) => void,
  offscreen: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  signal: AbortSignal,
  onProgress: (p: ExportProgress) => void
): Promise<Blob> {
  const gif = GIFEncoder();
  const delayMs = Math.max(20, Math.round(1000 / cfg.fps));

  for (let i = 0; i < totalFrames; i++) {
    if (signal.aborted) {
      throw new DOMException('Cancelado', 'AbortError');
    }

    renderFrameToTarget(i / totalFrames);
    const { data } = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
    const palette = quantize(data, 256, { format: 'rgb565' });
    const indexed = applyPalette(data, palette, 'rgb565');

    gif.writeFrame(indexed, offscreen.width, offscreen.height, {
      palette,
      delay: delayMs,
      ...(i === 0 ? { repeat: 0 } : {}),
    });

    onProgress({
      stage: 'rendering',
      percent: Math.min(95, Math.round(((i + 1) / totalFrames) * 95)),
      frame: i + 1,
      totalFrames,
    });

    if (i % 2 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({
    stage: 'encoding',
    percent: 98,
    frame: totalFrames,
    totalFrames,
  });

  gif.finish();
  const raw = gif.bytes();
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  return new Blob([copy], { type: 'image/gif' });
}

async function encodeMp4InBrowser(
  cfg: StudioConfig,
  totalFrames: number,
  renderFrameToTarget: (phase: number) => void,
  offscreen: HTMLCanvasElement,
  signal: AbortSignal,
  onProgress: (p: ExportProgress) => void
): Promise<Blob> {
  const codecConfig = await pickH264CodecConfig(cfg.width, cfg.height, cfg.fps);
  if (!codecConfig) {
    throw new Error(
      'Tu navegador no soporta codificación H.264 local (WebCodecs). Usa Chrome/Edge actualizado o exporta como GIF.'
    );
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: cfg.width,
      height: cfg.height,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    encoder.configure(codecConfig);
    const frameDurationUs = Math.round(1_000_000 / cfg.fps);
    const keyFrameEvery = Math.max(1, cfg.fps);

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) {
        throw new DOMException('Cancelado', 'AbortError');
      }
      if (encodeError) throw encodeError;

      // Apply backpressure so browser memory remains bounded on high-res exports
      while (encoder.encodeQueueSize >= 6) {
        if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
        if (encodeError) throw encodeError;
        await new Promise((r) => setTimeout(r, 8));
      }

      renderFrameToTarget(i / totalFrames);
      const frame = new VideoFrame(offscreen, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });

      try {
        encoder.encode(frame, { keyFrame: i % keyFrameEvery === 0 });
      } finally {
        frame.close();
      }

      onProgress({
        stage: 'rendering',
        percent: Math.min(90, Math.round(((i + 1) / totalFrames) * 90)),
        frame: i + 1,
        totalFrames,
      });

      if (i % 2 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (encodeError) throw encodeError;

    onProgress({
      stage: 'encoding',
      percent: 94,
      frame: totalFrames,
      totalFrames,
    });

    await encoder.flush();
    if (encodeError) throw encodeError;

    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    try {
      if (encoder.state !== 'closed') {
        encoder.close();
      }
    } catch {
      // ignore close errors
    }
  }
}

export async function runBrowserExport(params: {
  config: StudioConfig;
  format: ExportFormat;
  projectName: string;
  logoImage: HTMLImageElement | null;
  customFontFamily: string | null;
  bgImage?: HTMLImageElement | null;
  textMaskImage?: HTMLImageElement | null;
  imageAssets?: Record<string, HTMLImageElement>;
  audioTrack?: AnalyzedAudioTrack | null;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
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
    signal,
    onProgress,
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

  const offscreen = document.createElement('canvas');
  offscreen.width = cfg.width;
  offscreen.height = cfg.height;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');

  const ss = computeSupersampledSize(cfg.width, cfg.height, cfg.export_quality);
  const useSupersample = ss.factor > 1;
  let ssCanvas: HTMLCanvasElement | null = null;
  let renderCtx = ctx;
  if (useSupersample) {
    ssCanvas = document.createElement('canvas');
    ssCanvas.width = ss.renderW;
    ssCanvas.height = ss.renderH;
    const hiCtx = ssCanvas.getContext('2d', { willReadFrequently: true });
    if (!hiCtx) throw new Error('Contexto 2D HD no disponible.');
    renderCtx = hiCtx;
  }

  const renderer = new MotionRenderer(cfg, ss.renderW, ss.renderH, {
    logoImage,
    customFontFamily,
    bgImage: bgImage ?? null,
    textMaskImage: textMaskImage ?? null,
    imageAssets: imageAssets ?? {},
    audioTrack: audioTrack ?? null,
  });

  const renderFrameToTarget = (phase: number) => {
    renderer.renderFrame(renderCtx, phase);
    if (useSupersample && ssCanvas) {
      ctx.clearRect(0, 0, cfg.width, cfg.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(ssCanvas, 0, 0, ss.renderW, ss.renderH, 0, 0, cfg.width, cfg.height);
    }
  };

  try {
    const blob =
      format === 'gif'
        ? await encodeGifInBrowser(
            cfg,
            totalFrames,
            renderFrameToTarget,
            offscreen,
            ctx,
            signal,
            onProgress
          )
        : await encodeMp4InBrowser(
            cfg,
            totalFrames,
            renderFrameToTarget,
            offscreen,
            signal,
            onProgress
          );

    const safeName =
      projectName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'logo-motion';

    const downloadUrl = URL.createObjectURL(blob);

    onProgress({
      stage: 'encoding',
      percent: 100,
      frame: totalFrames,
      totalFrames,
    });

    return {
      id: `local-${Date.now()}`,
      format,
      bytes: blob.size,
      downloadUrl,
      fileName: `${safeName}.${format}`,
      blob,
      isLocalBlob: true,
    };
  } finally {
    renderer.dispose();
    if (ssCanvas) {
      ssCanvas.width = 1;
      ssCanvas.height = 1;
    }
  }
}
