/**
 * Deterministic periodic Canvas 2D renderer ported faithfully from engine.py.
 * Shared identically between interactive real-time preview and full-resolution MP4/GIF export.
 */
import {
  TAU,
  StudioConfig,
  ParticleSeed,
  computeFrameState,
  createPrng,
  fontStackForBuiltin,
  generateParticles,
  hexToRgb,
} from './config';
import { EFFECT_BY_TYPE, EffectLayer, applyPeriodicSpeedRamp } from './effects';
import {
  EffectScratchBuffers,
  applyIdentityStyleEffects,
  applyPostProcessEffects,
  createScratchBuffers,
  renderComposedIdentity,
} from './effectPass';
import { renderTypoArtMask } from './typoArt';
import { Scene3DPass } from './scene3d';
import type { TextLayer } from './layers';
import { isShaderBackground } from './hdMath';
import { HDShaderBackdrop } from './hdShaders';
import { CinemaPostPass } from './cinemaPost';
import { AnalyzedAudioTrack, computeAudioModulation } from './audioEngine';
import {
  ImageLayerZ,
  ImageMaskShape,
  computeBgImageTransform,
  computeImageLayerMotion,
} from './editorialMedia';
import {
  computeMaskGradientVector,
  computeTextMaskTransform,
  hasClippedImageLayers,
  isTextMaskActive,
} from './textMask';

export interface LayerBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PreparedLayerAsset {
  layer: TextLayer;
  maskCanvas: HTMLCanvasElement;
  edgeCanvas: HTMLCanvasElement;
  fgColored: HTMLCanvasElement;
  edgeColored: HTMLCanvasElement;
  haloColored: HTMLCanvasElement;
  shadowColored: HTMLCanvasElement;
  tightW: number;
  tightH: number;
}

interface PreparedLogoOverlay {
  maskCanvas: HTMLCanvasElement;
  edgeCanvas: HTMLCanvasElement;
  fgColored: HTMLCanvasElement;
  edgeColored: HTMLCanvasElement;
  haloColored: HTMLCanvasElement;
  shadowColored: HTMLCanvasElement;
  originalCanvas: HTMLCanvasElement | null;
  tightW: number;
  tightH: number;
}

interface PreparedAssets {
  maskCanvas: HTMLCanvasElement;
  edgeCanvas: HTMLCanvasElement;
  haloCanvas: HTMLCanvasElement;
  originalCanvas: HTMLCanvasElement | null;
  fgColor: string;
  strokeColor: string;
}

interface BackgroundFieldCache {
  bw: number;
  bh: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
  xGrid: Float32Array;
  yGrid: Float32Array;
  radGrid: Float32Array;
  noise0: Float32Array;
  noise1: Float32Array;
  noise2: Float32Array;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function gaussianNoise(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2);
}

/**
 * Compute morphological dilation - erosion on an alpha channel to produce the crisp
 * hollow-to-solid silhouette contour identical to engine.py's MaxFilter - MinFilter.
 */
function buildContourEdge(
  maskCanvas: HTMLCanvasElement,
  radiusPx: number
): HTMLCanvasElement {
  const w = maskCanvas.width;
  const h = maskCanvas.height;
  const out = makeCanvas(w, h);
  if (radiusPx <= 0) return out;

  const r = Math.max(1, Math.round(radiusPx));
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  const octx = out.getContext('2d', { willReadFrequently: true });
  if (!mctx || !octx) return out;

  const src = mctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    alpha[i] = src[i * 4 + 3];
  }

  // Separable 1D max & min filters (horizontal then vertical) for O(W*H*r) speed
  const maxH = new Uint8Array(w * h);
  const minH = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let mx = 0;
      let mn = 255;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      for (let kx = x0; kx <= x1; kx++) {
        const v = alpha[row + kx];
        if (v > mx) mx = v;
        if (v < mn) mn = v;
      }
      maxH[row + x] = mx;
      minH[row + x] = mn;
    }
  }

  const outImg = octx.createImageData(w, h);
  const dst = outImg.data;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let mx = 0;
      let mn = 255;
      for (let ky = y0; ky <= y1; ky++) {
        const idx = ky * w + x;
        if (maxH[idx] > mx) mx = maxH[idx];
        if (minH[idx] < mn) mn = minH[idx];
      }
      const diff = mx > mn ? mx - mn : 0;
      const p = (y * w + x) * 4;
      dst[p] = 255;
      dst[p + 1] = 255;
      dst[p + 2] = 255;
      dst[p + 3] = diff;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return out;
}

function buildColoredMask(maskCanvas: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = makeCanvas(maskCanvas.width, maskCanvas.height);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(maskCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function measureTrackedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  trackingPx: number
): number {
  if (!line.length) return 0;
  let width = 0;
  for (let i = 0; i < line.length; i++) {
    width += ctx.measureText(line[i]).width;
    if (i < line.length - 1) width += trackingPx;
  }
  return width;
}

function applyTextCase(text: string, textCase: StudioConfig['text_case']): string {
  if (textCase === 'upper') return text.toUpperCase();
  if (textCase === 'lower') return text.toLowerCase();
  return text;
}

function createTextShape(
  cfg: StudioConfig,
  w: number,
  h: number,
  customFontFamily: string | null
): { mask: HTMLCanvasElement; original: HTMLCanvasElement | null } {
  const fontFamily =
    cfg.useCustomFont && customFontFamily
      ? `"${customFontFamily}", sans-serif`
      : fontStackForBuiltin(cfg.font);

  if (cfg.typo_shape && cfg.typo_shape !== 'none') {
    const mask = renderTypoArtMask({
      text: cfg.text,
      shape: cfg.typo_shape,
      fillMode: cfg.typo_fill_mode ?? 'fill',
      density: cfg.typo_density ?? 55,
      showOutline: cfg.typo_outline ?? false,
      fontFamily,
      fontWeight: cfg.text_weight ?? 700,
      textCase: cfg.text_case ?? 'none',
      textSlant: cfg.text_slant ?? 0,
      tracking: cfg.tracking,
      stageW: w,
      stageH: h,
      scale: cfg.scale,
    });
    return { mask, original: null };
  }

  const lines = applyTextCase(cfg.text, cfg.text_case ?? 'none').split('\n');
  const maxW = Math.max(16, Math.floor((w * cfg.scale) / 100));
  const maxH = Math.max(16, Math.floor((h * cfg.scale) / 100));

  const scratch = makeCanvas(16, 16);
  const sctx = scratch.getContext('2d');
  if (!sctx) return { mask: makeCanvas(16, 16), original: null };

  const weight = cfg.text_weight ?? 700;

  let chosenSize = 12;
  let widths: number[] = [];
  let lineStep = 14;
  let ascent = 10;
  let descent = 3;

  const startSize = Math.max(14, Math.min(w, h));
  const stepDown = Math.max(1, Math.floor(h / 90));

  for (let size = startSize; size >= 8; size -= stepDown) {
    sctx.font = `${weight} ${size}px ${fontFamily}`;
    const track = (cfg.tracking * size) / 100;
    const sample = sctx.measureText('ÁÉÍÓÚÑMgjpq');
    ascent = sample.actualBoundingBoxAscent || size * 0.78;
    descent = sample.actualBoundingBoxDescent || size * 0.22;
    lineStep = Math.max(size * 0.35, ascent + descent + (cfg.line_gap * size) / 100);
    widths = lines.map((line) => measureTrackedLine(sctx, line, track));
    const maxLineW = Math.max(0, ...widths);
    const totalH = ascent + descent + (lines.length - 1) * lineStep;

    chosenSize = size;
    if (maxLineW + size * 0.12 <= maxW && totalH <= maxH) {
      break;
    }
  }

  const slantRad = (-(cfg.text_slant ?? 0) * Math.PI) / 180;
  const slantTan = Math.tan(slantRad);
  const totalBlockH = ascent + descent + (lines.length - 1) * lineStep;
  const slantExtra = Math.ceil(Math.abs(slantTan) * totalBlockH);
  const padding = Math.max(8, Math.round(chosenSize * 0.22)) + slantExtra;
  const maxLineWidth = Math.max(1, ...widths);
  const tw = Math.max(2, Math.ceil(maxLineWidth) + padding * 2);
  const th = Math.max(2, Math.ceil(totalBlockH) + padding * 2);

  const raw = makeCanvas(tw, th);
  const ctx = raw.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { mask: raw, original: null };

  ctx.save();
  if (Math.abs(slantTan) > 1e-4) {
    ctx.translate(tw / 2, th / 2);
    ctx.transform(1, 0, slantTan, 1, 0, 0);
    ctx.translate(-tw / 2, -th / 2);
  }

  ctx.font = `${weight} ${chosenSize}px ${fontFamily}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  const track = (cfg.tracking * chosenSize) / 100;
  const align = cfg.text_align ?? 'center';
  const blockLeft = (tw - maxLineWidth) / 2;

  for (let j = 0; j < lines.length; j++) {
    const line = lines[j];
    let cx =
      align === 'left'
        ? blockLeft
        : align === 'right'
        ? blockLeft + (maxLineWidth - widths[j])
        : (tw - widths[j]) / 2;
    const cy = padding + ascent + j * lineStep;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      ctx.fillText(ch, cx, cy);
      cx += ctx.measureText(ch).width + track;
    }
  }
  ctx.restore();

  // Tight crop around non-transparent pixels
  const img = ctx.getImageData(0, 0, tw, th).data;
  let minX = tw;
  let minY = th;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      if (img[(y * tw + x) * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { mask: raw, original: null };
  }
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = makeCanvas(cw, ch);
  cropped.getContext('2d')?.drawImage(raw, minX, minY, cw, ch, 0, 0, cw, ch);
  return { mask: cropped, original: null };
}

function median4(a: number, b: number, c: number, d: number): number {
  const arr = [a, b, c, d].sort((x, y) => x - y);
  return (arr[1] + arr[2]) / 2;
}

function createLogoShape(
  cfg: StudioConfig,
  w: number,
  h: number,
  logoImage: HTMLImageElement
): { mask: HTMLCanvasElement; original: HTMLCanvasElement } {
  const iw = logoImage.naturalWidth || logoImage.width;
  const ih = logoImage.naturalHeight || logoImage.height;
  // Cap working dimensions before background removal
  const maxWork = 1280;
  const workRatio = Math.min(1, maxWork / Math.max(iw, ih));
  const ww = Math.max(1, Math.round(iw * workRatio));
  const wh = Math.max(1, Math.round(ih * workRatio));

  const work = makeCanvas(ww, wh);
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) return { mask: work, original: work };
  wctx.drawImage(logoImage, 0, 0, ww, wh);

  const imgData = wctx.getImageData(0, 0, ww, wh);
  const d = imgData.data;

  if (cfg.logo_remove_bg) {
    const idxTL = 0;
    const idxTR = (ww - 1) * 4;
    const idxBL = (wh - 1) * ww * 4;
    const idxBR = ((wh - 1) * ww + (ww - 1)) * 4;

    const keyR = median4(d[idxTL], d[idxTR], d[idxBL], d[idxBR]);
    const keyG = median4(d[idxTL + 1], d[idxTR + 1], d[idxBL + 1], d[idxBR + 1]);
    const keyB = median4(d[idxTL + 2], d[idxTR + 2], d[idxBL + 2], d[idxBR + 2]);
    const thresh = cfg.logo_threshold;

    for (let i = 0; i < ww * wh; i++) {
      const p = i * 4;
      const dist = Math.max(
        Math.abs(d[p] - keyR),
        Math.abs(d[p + 1] - keyG),
        Math.abs(d[p + 2] - keyB)
      );
      const factor = Math.max(0, Math.min(1, (dist - thresh) / 16));
      d[p + 3] = Math.round(d[p + 3] * factor);
    }
    wctx.putImageData(imgData, 0, 0);
  }

  // Tight bounding box crop
  let minX = ww;
  let minY = wh;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < wh; y++) {
    for (let x = 0; x < ww; x++) {
      if (d[(y * ww + x) * 4 + 3] > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    // Fully transparent fallback
    return { mask: makeCanvas(4, 4), original: makeCanvas(4, 4) };
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const boxW = (w * cfg.scale) / 100;
  const boxH = (h * cfg.scale) / 100;
  const fit = Math.min(boxW / cw, boxH / ch);
  const fw = Math.max(2, Math.round(cw * fit));
  const fh = Math.max(2, Math.round(ch * fit));

  const original = makeCanvas(fw, fh);
  const octx = original.getContext('2d');
  if (octx) {
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(work, minX, minY, cw, ch, 0, 0, fw, fh);
  }

  const mask = makeCanvas(fw, fh);
  const mctx = mask.getContext('2d');
  if (mctx) {
    mctx.drawImage(original, 0, 0);
    mctx.globalCompositeOperation = 'source-in';
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(0, 0, fw, fh);
  }

  return { mask, original };
}

function createSingleTextMask(
  layer: TextLayer,
  w: number,
  h: number,
  customFontFamily: string | null
): HTMLCanvasElement {
  const fontFamily =
    layer.useCustomFont && customFontFamily
      ? `"${customFontFamily}", sans-serif`
      : fontStackForBuiltin(layer.font);

  const lines = applyTextCase(layer.text, layer.textCase).split('\n');
  const maxW = Math.max(16, Math.floor(w * 0.92));
  const maxH = Math.max(12, Math.floor((h * layer.scale) / 100));

  const scratch = makeCanvas(16, 16);
  const sctx = scratch.getContext('2d');
  if (!sctx) return makeCanvas(16, 16);

  let chosenSize = 12;
  let widths: number[] = [];
  let lineStep = 14;
  let ascent = 10;
  let descent = 3;

  const startSize = Math.max(12, maxH);
  const stepDown = Math.max(1, Math.floor(h / 100));

  for (let size = startSize; size >= 8; size -= stepDown) {
    sctx.font = `${layer.weight} ${size}px ${fontFamily}`;
    const track = (layer.tracking * size) / 100;
    const sample = sctx.measureText('ÁÉÍÓÚÑMgjpq');
    ascent = sample.actualBoundingBoxAscent || size * 0.78;
    descent = sample.actualBoundingBoxDescent || size * 0.22;
    lineStep = Math.max(size * 0.35, ascent + descent + (layer.lineGap * size) / 100);
    widths = lines.map((line) => measureTrackedLine(sctx, line, track));
    const maxLineW = Math.max(0, ...widths);
    const totalH = ascent + descent + (lines.length - 1) * lineStep;

    chosenSize = size;
    if (maxLineW + size * 0.12 <= maxW && totalH <= maxH) {
      break;
    }
  }

  const maxLineW = Math.max(1, ...widths);
  const totalBlockH = ascent + descent + (lines.length - 1) * lineStep;
  const slantRad = (-layer.slant * Math.PI) / 180;
  const slantTan = Math.tan(slantRad);
  const slantExtra = Math.ceil(Math.abs(slantTan) * totalBlockH);
  const padding = Math.max(8, Math.round(chosenSize * 0.22)) + slantExtra;
  const tw = Math.max(2, Math.ceil(maxLineW) + padding * 2);
  const th = Math.max(2, Math.ceil(totalBlockH) + padding * 2);

  const raw = makeCanvas(tw, th);
  const ctx = raw.getContext('2d', { willReadFrequently: true });
  if (!ctx) return raw;

  ctx.save();
  if (Math.abs(slantTan) > 1e-4) {
    ctx.translate(tw / 2, th / 2);
    ctx.transform(1, 0, slantTan, 1, 0, 0);
    ctx.translate(-tw / 2, -th / 2);
  }
  ctx.font = `${layer.weight} ${chosenSize}px ${fontFamily}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  const track = (layer.tracking * chosenSize) / 100;
  const align = layer.textAlign ?? 'center';
  const blockLeft = (tw - maxLineW) / 2;

  lines.forEach((line, idx) => {
    const lineW = widths[idx] ?? 0;
    let cx = blockLeft + (maxLineW - lineW) / 2;
    if (align === 'left') {
      cx = blockLeft;
    } else if (align === 'right') {
      cx = blockLeft + (maxLineW - lineW);
    }
    const cy = padding + ascent + idx * lineStep;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      ctx.fillText(ch, cx, cy);
      cx += ctx.measureText(ch).width + track;
    }
  });
  ctx.restore();

  const img = ctx.getImageData(0, 0, tw, th).data;
  let minX = tw;
  let minY = th;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      if (img[(y * tw + x) * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return raw;
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = makeCanvas(cw, ch);
  cropped.getContext('2d')?.drawImage(raw, minX, minY, cw, ch, 0, 0, cw, ch);
  return cropped;
}

function buildHaloCanvas(paddedMask: HTMLCanvasElement, stageH: number): HTMLCanvasElement {
  const haloCanvas = makeCanvas(paddedMask.width, paddedMask.height);
  const hctx = haloCanvas.getContext('2d');
  if (hctx) {
    const blurPx = Math.max(1, stageH * 0.012);
    hctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    hctx.drawImage(paddedMask, 0, 0);
    hctx.filter = 'none';
  }
  return haloCanvas;
}

export class MotionRenderer {
  public readonly w: number;
  public readonly h: number;
  public readonly cfg: StudioConfig;

  private assets: PreparedAssets;
  private fgColored: HTMLCanvasElement;
  private edgeColored: HTMLCanvasElement;
  private haloColored: HTMLCanvasElement;
  private shadowColored: HTMLCanvasElement;
  private isMultiLayer: boolean;
  private hasTextMask: boolean;
  private hasClippedImages: boolean;
  private useStageSubjectBuffer: boolean;
  private preparedLayers: PreparedLayerAsset[];
  private logoOverlay: PreparedLogoOverlay | null;
  private compositeMaskCanvas: HTMLCanvasElement | null;
  private compositeEdgeCanvas: HTMLCanvasElement | null;
  private clipWorkCanvas: HTMLCanvasElement | null;
  private bgCache: BackgroundFieldCache;
  private bgCols: [[number, number, number], [number, number, number], [number, number, number]];
  private particles: ParticleSeed[];
  private scratch: EffectScratchBuffers;
  private phaseLayers: EffectLayer[];
  private styleLayers: EffectLayer[];
  private composeLayers: EffectLayer[];
  private postLayers: EffectLayer[];
  private scene3d: Scene3DPass | null;
  private shaderBackdrop: HDShaderBackdrop | null;
  private cinemaPost: CinemaPostPass | null;
  private audioTrack: AnalyzedAudioTrack | null;
  private bgImage: HTMLImageElement | HTMLCanvasElement | null;
  private textMaskImage: HTMLImageElement | HTMLCanvasElement | null;
  private imageAssets: Record<string, HTMLImageElement | HTMLCanvasElement>;

  constructor(
    cfg: StudioConfig,
    width: number,
    height: number,
    options?: {
      logoImage?: HTMLImageElement | null;
      customFontFamily?: string | null;
      audioTrack?: AnalyzedAudioTrack | null;
      bgImage?: HTMLImageElement | HTMLCanvasElement | null;
      textMaskImage?: HTMLImageElement | HTMLCanvasElement | null;
      imageAssets?: Record<string, HTMLImageElement | HTMLCanvasElement>;
    }
  ) {
    this.cfg = cfg;
    this.w = Math.max(2, Math.round(width));
    this.h = Math.max(2, Math.round(height));
    this.bgImage = options?.bgImage ?? null;
    this.textMaskImage = options?.textMaskImage ?? null;
    this.imageAssets = options?.imageAssets ?? {};

    const hasTextLayers = cfg.source === 'text' && (cfg.text_layers?.length ?? 0) > 0;
    const hasLogoOverlay =
      cfg.source === 'text' && cfg.logo_overlay_enabled === true && Boolean(options?.logoImage);
    this.isMultiLayer = hasTextLayers || hasLogoOverlay;
    this.hasTextMask = isTextMaskActive(cfg);
    this.hasClippedImages =
      hasClippedImageLayers(cfg.image_layers) &&
      (cfg.image_layers ?? []).some(
        (l) => l.visible && l.z === 'clip_text' && l.opacity > 0 && Boolean(this.imageAssets[l.id])
      );
    this.useStageSubjectBuffer = this.isMultiLayer || this.hasTextMask || this.hasClippedImages;

    const { mask, original } =
      cfg.source === 'logo' && options?.logoImage
        ? createLogoShape(cfg, this.w, this.h, options.logoImage)
        : hasTextLayers
        ? { mask: makeCanvas(4, 4), original: null }
        : createTextShape(cfg, this.w, this.h, options?.customFontFamily ?? null);

    const pad = Math.max(12, Math.round(this.h * (0.035 + cfg.glow * 0.001)));
    const paddedMask = makeCanvas(mask.width + pad * 2, mask.height + pad * 2);
    paddedMask.getContext('2d')?.drawImage(mask, pad, pad);

    let paddedOriginal: HTMLCanvasElement | null = null;
    if (original && !cfg.logo_tint) {
      paddedOriginal = makeCanvas(paddedMask.width, paddedMask.height);
      paddedOriginal.getContext('2d')?.drawImage(original, pad, pad);
    }

    const px = cfg.thickness > 0 ? Math.max(1, Math.round((this.h * cfg.thickness) / 1080)) : 0;
    const edgeCanvas = buildContourEdge(paddedMask, px);
    const haloCanvas = buildHaloCanvas(paddedMask, this.h);

    this.assets = {
      maskCanvas: paddedMask,
      edgeCanvas,
      haloCanvas,
      originalCanvas: paddedOriginal,
      fgColor: cfg.color,
      strokeColor: cfg.outline_color,
    };

    this.fgColored = buildColoredMask(paddedMask, cfg.color);
    this.edgeColored = buildColoredMask(edgeCanvas, cfg.outline_color);
    this.haloColored = buildColoredMask(haloCanvas, cfg.outline_color);
    this.shadowColored = buildColoredMask(paddedMask, '#190e14');

    // Prepare independent per-word text layers when active
    this.preparedLayers = [];
    if (hasTextLayers) {
      for (const layer of cfg.text_layers) {
        if (!layer.visible || !layer.text.trim()) continue;
        const lMask = createSingleTextMask(layer, this.w, this.h, options?.customFontFamily ?? null);
        const lPad = Math.max(10, Math.round(this.h * (0.03 + cfg.glow * 0.0009)));
        const lPadded = makeCanvas(lMask.width + lPad * 2, lMask.height + lPad * 2);
        lPadded.getContext('2d')?.drawImage(lMask, lPad, lPad);
        const lPx =
          layer.thickness > 0 ? Math.max(1, Math.round((this.h * layer.thickness) / 1080)) : 0;
        const lEdge = buildContourEdge(lPadded, lPx);
        const lHalo = buildHaloCanvas(lPadded, this.h);

        this.preparedLayers.push({
          layer,
          maskCanvas: lPadded,
          edgeCanvas: lEdge,
          fgColored: buildColoredMask(lPadded, layer.color),
          edgeColored: buildColoredMask(lEdge, layer.outlineColor),
          haloColored: buildColoredMask(lHalo, layer.outlineColor),
          shadowColored: buildColoredMask(lPadded, '#190e14'),
          tightW: lMask.width,
          tightH: lMask.height,
        });
      }
    }

    // Prepare combined logo overlay alongside text / layers
    this.logoOverlay = null;
    if (hasLogoOverlay && options?.logoImage) {
      const logoCfg: StudioConfig = { ...cfg, scale: cfg.logo_scale };
      const { mask: oMask, original: oOrig } = createLogoShape(
        logoCfg,
        this.w,
        this.h,
        options.logoImage
      );
      const oPad = Math.max(10, Math.round(this.h * (0.03 + cfg.glow * 0.0009)));
      const oPadded = makeCanvas(oMask.width + oPad * 2, oMask.height + oPad * 2);
      oPadded.getContext('2d')?.drawImage(oMask, oPad, oPad);
      let oOrigPadded: HTMLCanvasElement | null = null;
      if (oOrig && !cfg.logo_tint) {
        oOrigPadded = makeCanvas(oPadded.width, oPadded.height);
        oOrigPadded.getContext('2d')?.drawImage(oOrig, oPad, oPad);
      }
      const oEdge = buildContourEdge(oPadded, px);
      const oHalo = buildHaloCanvas(oPadded, this.h);
      this.logoOverlay = {
        maskCanvas: oPadded,
        edgeCanvas: oEdge,
        fgColored: buildColoredMask(oPadded, cfg.color),
        edgeColored: buildColoredMask(oEdge, cfg.outline_color),
        haloColored: buildColoredMask(oHalo, cfg.outline_color),
        shadowColored: buildColoredMask(oPadded, '#190e14'),
        originalCanvas: oOrigPadded,
        tightW: oMask.width,
        tightH: oMask.height,
      };
    }

    this.bgCols = [hexToRgb(cfg.bg_a), hexToRgb(cfg.bg_b), hexToRgb(cfg.bg_c)];
    this.particles = generateParticles(cfg.particles, cfg.seed);
    this.scratch = this.useStageSubjectBuffer
      ? createScratchBuffers(this.w, this.h, this.w, this.h)
      : createScratchBuffers(this.w, this.h, paddedMask.width, paddedMask.height);

    this.compositeMaskCanvas = this.useStageSubjectBuffer ? makeCanvas(this.w, this.h) : null;
    this.compositeEdgeCanvas = this.useStageSubjectBuffer ? makeCanvas(this.w, this.h) : null;
    this.clipWorkCanvas =
      this.hasTextMask || this.hasClippedImages ? makeCanvas(this.w, this.h) : null;

    const activeEffects = (cfg.effects ?? []).filter((l) => l.enabled && l.intensity > 0);
    this.phaseLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'phase');
    this.styleLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'style');
    this.composeLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'compose');
    this.postLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'post');
    this.scene3d = cfg.mode_3d && cfg.mode_3d !== 'none' ? new Scene3DPass(cfg, this.w, this.h) : null;
    this.audioTrack = options?.audioTrack ?? null;
    this.shaderBackdrop = isShaderBackground(cfg.background)
      ? new HDShaderBackdrop(this.w, this.h)
      : null;
    const needsAudioBloom = cfg.audio_mode !== 'off' && cfg.audio_sensitivity > 0 && cfg.audio_target_glow > 0;
    this.cinemaPost =
      cfg.bloom > 0 || cfg.halation > 0 || cfg.color_grade !== 'none' || needsAudioBloom
        ? new CinemaPostPass(this.w, this.h)
        : null;

    // Compact procedural color field (exact periodic tornasol & coherent noise)
    const bw = Math.min(260, this.w);
    const bh = Math.max(2, Math.round((bw * this.h) / this.w));
    const bgCanvas = makeCanvas(bw, bh);
    const bgCtx = bgCanvas.getContext('2d')!;
    const imageData = bgCtx.createImageData(bw, bh);
    const total = bw * bh;
    const xGrid = new Float32Array(total);
    const yGrid = new Float32Array(total);
    const radGrid = new Float32Array(total);
    const noise0 = new Float32Array(total);
    const noise1 = new Float32Array(total);
    const noise2 = new Float32Array(total);

    const rng = createPrng(cfg.seed + 7919);
    const denomX = Math.max(1, bw - 1);
    const denomY = Math.max(1, bh - 1);

    for (let y = 0; y < bh; y++) {
      const ny = y / denomY;
      for (let x = 0; x < bw; x++) {
        const nx = x / denomX;
        const i = y * bw + x;
        xGrid[i] = nx;
        yGrid[i] = ny;
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        radGrid[i] = Math.min(1, (dx * dx + dy * dy) * 1.8);
        noise0[i] = gaussianNoise(rng);
        noise1[i] = gaussianNoise(rng);
        noise2[i] = gaussianNoise(rng);
      }
    }

    this.bgCache = {
      bw,
      bh,
      canvas: bgCanvas,
      ctx: bgCtx,
      imageData,
      xGrid,
      yGrid,
      radGrid,
      noise0,
      noise1,
      noise2,
    };
  }

  private renderBackground(
    ctx: CanvasRenderingContext2D,
    p: number,
    lightAngle: number,
    lightBoost = 0
  ): void {
    const c = this.cfg;
    if (c.background === 'black') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.w, this.h);
    } else if (c.background === 'solid') {
      ctx.fillStyle = c.bg_a;
      ctx.fillRect(0, 0, this.w, this.h);
    } else {
      const gpuCfg =
        lightBoost > 0.5
          ? {
              ...c,
              light: Math.min(100, c.light + lightBoost),
              shimmer: Math.min(100, c.shimmer + lightBoost * 0.65),
            }
          : c;

      const renderedGpuBackdrop =
        isShaderBackground(c.background) &&
        this.shaderBackdrop !== null &&
        this.shaderBackdrop.renderTo2D(ctx, this.w, this.h, gpuCfg, c.background, p);

      if (!renderedGpuBackdrop) {
        const { bw, bh, canvas, ctx: bctx, imageData, xGrid, yGrid, radGrid, noise0, noise1, noise2 } =
          this.bgCache;
        const data = imageData.data;
        const [a, b, d] = this.bgCols;
        const total = bw * bh;

        const cosT = Math.cos(lightAngle);
        const sinT = Math.sin(lightAngle);
        const cx = 0.5 + 0.15 * cosT;
        const cy = 0.53 + 0.13 * sinT;
        const beamCenter = 0.63 + 0.27 * sinT;
        const lightAmt = Math.min(1.4, (c.light + lightBoost) / 100);
        const vigAmt = c.vignette / 115;
        const shimmerScale = Math.min(100, c.shimmer + lightBoost * 0.5) / 65;
        const isTornasol = c.background === 'tornasol';

        const cosP = Math.cos(TAU * p);
        const sinP = Math.sin(TAU * p);
        const grainScale = 0.45 * c.grain;

        for (let i = 0; i < total; i++) {
          const x = xGrid[i];
          const y = yGrid[i];
          const dx = x - cx;
          const dy = y - cy;
          const g = Math.exp(-(dx * dx * 6 + dy * dy * 8));

          let hueR = b[0];
          let hueG = b[1];
          let hueB = b[2];

          if (isTornasol) {
            const tide =
              (Math.sin(x * 5.7 + y * 3.1 + sinT * 1.8) +
                Math.cos(y * 7 - x * 4 + cosT * 1.4)) *
                0.25 +
              0.5;
            let mix = tide * shimmerScale;
            if (mix < 0) mix = 0;
            else if (mix > 1) mix = 1;
            const inv = 1 - mix;
            hueR = b[0] * inv + d[0] * mix;
            hueG = b[1] * inv + d[1] * mix;
            hueB = b[2] * inv + d[2] * mix;
          }

          let strength = 0.15 + g * 0.85;
          if (strength > 1) strength = 1;
          const invS = 1 - strength;

          let r = a[0] * invS + hueR * strength;
          let gr = a[1] * invS + hueG * strength;
          let bl = a[2] * invS + hueB * strength;

          if (lightAmt > 0) {
            const bd = x + 0.42 * y - beamCenter;
            const beam = Math.exp(-(bd * bd) * 75) * lightAmt;
            r += beam * 60;
            gr += beam * 43;
            bl += beam * 29;
          }

          const vig = 1 - radGrid[i] * vigAmt;
          r *= vig;
          gr *= vig;
          bl *= vig;

          if (grainScale > 0) {
            const n = (noise0[i] * cosP + noise1[i] * sinP + noise2[i]) * grainScale;
            r += n;
            gr += n;
            bl += n;
          }

          const idx = i * 4;
          data[idx] = r < 0 ? 0 : r > 255 ? 255 : r;
          data[idx + 1] = gr < 0 ? 0 : gr > 255 ? 255 : gr;
          data[idx + 2] = bl < 0 ? 0 : bl > 255 ? 255 : bl;
          data[idx + 3] = 255;
        }

        bctx.putImageData(imageData, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, 0, 0, this.w, this.h);
      }
    }

    // Optional custom uploaded background photo/texture with periodic Ken Burns & contrast scrim
    if (this.bgImage && c.bg_image_opacity > 0) {
      const natW =
        this.bgImage instanceof HTMLImageElement
          ? this.bgImage.naturalWidth || this.bgImage.width
          : this.bgImage.width;
      const natH =
        this.bgImage instanceof HTMLImageElement
          ? this.bgImage.naturalHeight || this.bgImage.height
          : this.bgImage.height;
      if (natW > 0 && natH > 0) {
        const fitScale =
          c.bg_image_fit === 'contain'
            ? Math.min(this.w / natW, this.h / natH)
            : Math.max(this.w / natW, this.h / natH);
        const tf = computeBgImageTransform(p, this.w, this.h, c);
        const drawW = natW * fitScale * tf.scale;
        const drawH = natH * fitScale * tf.scale;
        const blurPx = c.bg_image_blur > 0 ? Math.max(0.5, (c.bg_image_blur * this.h) / 1080) : 0;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, c.bg_image_opacity / 100));
        ctx.globalCompositeOperation = c.bg_image_blend;
        if (blurPx > 0) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
        ctx.translate(this.w * 0.5 + tf.offsetX, this.h * 0.5 + tf.offsetY);
        if (Math.abs(tf.rotationRad) > 1e-5) ctx.rotate(tf.rotationRad);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.bgImage, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
        ctx.restore();

        if (c.bg_image_scrim > 0) {
          ctx.save();
          ctx.fillStyle = `rgba(8, 8, 10, ${(c.bg_image_scrim / 100).toFixed(3)})`;
          ctx.fillRect(0, 0, this.w, this.h);
          ctx.restore();
        }
      }
    }

    // Periodic floating dust/light particles
    if (this.particles.length > 0) {
      for (const pt of this.particles) {
        const q = TAU * (p + pt.ph);
        const xx = (pt.x0 + 0.025 * Math.cos(q)) * this.w;
        const yy = (pt.y0 + 0.035 * Math.sin(q)) * this.h;
        const radius = Math.max(0.7, ((0.5 + pt.r * 1.6) * this.h) / 540);
        const alpha = ((0.5 + 0.5 * Math.sin(q)) * pt.op * 90) / 255;
        if (alpha <= 0.005) continue;
        ctx.fillStyle = `rgba(255, 214, 167, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(xx, yy, radius, 0, TAU);
        ctx.fill();
      }
    }
  }

  private clipImageMask(
    ctx: CanvasRenderingContext2D,
    mask: ImageMaskShape,
    w: number,
    h: number
  ): void {
    const hw = w * 0.5;
    const hh = h * 0.5;
    if (mask === 'circle') {
      const r = Math.min(hw, hh);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.clip();
    } else if (mask === 'rounded') {
      const r = Math.min(hw, hh) * 0.16;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, r);
      ctx.clip();
    } else if (mask === 'arch') {
      const r = Math.min(hw, hh);
      ctx.beginPath();
      ctx.moveTo(-hw, hh);
      ctx.lineTo(-hw, -hh + r);
      ctx.arc(0, -hh + r, hw, Math.PI, 0, false);
      ctx.lineTo(hw, hh);
      ctx.closePath();
      ctx.clip();
    }
  }

  private renderImageLayers(
    ctx: CanvasRenderingContext2D,
    z: ImageLayerZ,
    phase: number
  ): void {
    const layers = this.cfg.image_layers ?? [];
    if (layers.length === 0) return;

    const minStage = Math.min(this.w, this.h);
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!layer.visible || layer.z !== z || layer.opacity <= 0) continue;
      const asset = this.imageAssets[layer.id];
      if (!asset) continue;

      const natW =
        asset instanceof HTMLImageElement ? asset.naturalWidth || asset.width : asset.width;
      const natH =
        asset instanceof HTMLImageElement ? asset.naturalHeight || asset.height : asset.height;
      if (natW <= 0 || natH <= 0) continue;

      const targetMax = minStage * (layer.scale / 100);
      const fit = targetMax / Math.max(natW, natH);
      const drawW = natW * fit;
      const drawH = natH * fit;
      const delta = computeImageLayerMotion(phase, this.w, this.h, layer.motion, i);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      ctx.globalCompositeOperation = layer.blend;
      ctx.translate((this.w * layer.x) / 100 + delta.dx, (this.h * layer.y) / 100 + delta.dy);
      const rotRad = (layer.rotation * Math.PI) / 180 + delta.rotDeltaRad;
      if (Math.abs(rotRad) > 1e-5) ctx.rotate(rotRad);
      if (Math.abs(delta.scaleMult - 1) > 1e-5) ctx.scale(delta.scaleMult, delta.scaleMult);
      if (layer.mask !== 'none') {
        this.clipImageMask(ctx, layer.mask, drawW, drawH);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(asset, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      ctx.restore();
    }
  }

  private drawMediaFillIntoMaskBuffer(
    targetCtx: CanvasRenderingContext2D,
    media: HTMLImageElement | HTMLCanvasElement,
    phase: number,
    alpha: number
  ): void {
    const natW =
      media instanceof HTMLImageElement ? media.naturalWidth || media.width : media.width;
    const natH =
      media instanceof HTMLImageElement ? media.naturalHeight || media.height : media.height;
    if (natW <= 0 || natH <= 0 || alpha <= 0.002) return;

    const c = this.cfg;
    const fitScale =
      c.text_mask_fit === 'contain'
        ? Math.min(this.w / natW, this.h / natH)
        : Math.max(this.w / natW, this.h / natH);
    const tf = computeTextMaskTransform(phase, this.w, this.h, c);
    const drawW = natW * fitScale * tf.scale;
    const drawH = natH * fitScale * tf.scale;

    targetCtx.save();
    targetCtx.globalAlpha = Math.max(0, Math.min(1, alpha));
    targetCtx.translate(this.w * 0.5 + tf.offsetX, this.h * 0.5 + tf.offsetY);
    if (Math.abs(tf.rotationRad) > 1e-5) targetCtx.rotate(tf.rotationRad);
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(media, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    targetCtx.restore();
  }

  /**
   * Renders the selected Text Masking source and/or `clip_text` image layers into `clipWorkCanvas`,
   * then clips the result strictly to `compositeMaskCanvas` (exact letter/logo silhouette).
   */
  private buildClippedMediaLayer(
    bgCanvas: HTMLCanvasElement,
    phase: number,
    fillAlpha: number,
    includeMaskSource: boolean
  ): boolean {
    if (!this.clipWorkCanvas || !this.compositeMaskCanvas) return false;
    const cctx = this.clipWorkCanvas.getContext('2d');
    if (!cctx) return false;

    const c = this.cfg;
    cctx.clearRect(0, 0, this.w, this.h);
    let drewAnything = false;

    if (includeMaskSource && this.hasTextMask) {
      const maskAlpha = Math.max(0, Math.min(1, (c.text_mask_opacity / 100) * fillAlpha));
      if (maskAlpha > 0.002) {
        if (c.text_mask_source === 'custom' && this.textMaskImage) {
          this.drawMediaFillIntoMaskBuffer(cctx, this.textMaskImage, phase, maskAlpha);
          drewAnything = true;
        } else if (c.text_mask_source === 'bg_image' && this.bgImage) {
          this.drawMediaFillIntoMaskBuffer(cctx, this.bgImage, phase, maskAlpha);
          drewAnything = true;
        } else if (c.text_mask_source === 'backdrop') {
          this.drawMediaFillIntoMaskBuffer(cctx, bgCanvas, phase, maskAlpha);
          drewAnything = true;
        } else if (c.text_mask_source === 'gradient_flow') {
          const vec = computeMaskGradientVector(
            phase,
            this.w,
            this.h,
            c.text_mask_rotation,
            c.text_mask_motion,
            c.text_mask_scale
          );
          const grad = cctx.createLinearGradient(vec.x0, vec.y0, vec.x1, vec.y1);
          const midA = Math.max(0.12, Math.min(0.88, vec.shift - 0.18));
          const midB = Math.max(midA + 0.04, Math.min(0.94, vec.shift + 0.18));
          grad.addColorStop(0, c.bg_b);
          grad.addColorStop(midA, c.color);
          grad.addColorStop(midB, c.outline_color);
          grad.addColorStop(1, c.bg_c);
          cctx.save();
          cctx.globalAlpha = maskAlpha;
          cctx.fillStyle = grad;
          cctx.fillRect(0, 0, this.w, this.h);
          cctx.restore();
          drewAnything = true;
        }
      }
    }

    if (this.hasClippedImages) {
      cctx.save();
      this.renderImageLayers(cctx, 'clip_text', phase);
      cctx.restore();
      drewAnything = true;
    }

    if (!drewAnything) return false;

    cctx.save();
    cctx.globalCompositeOperation = 'destination-in';
    cctx.drawImage(this.compositeMaskCanvas, 0, 0);
    cctx.restore();
    return true;
  }

  public renderFrame(ctx: CanvasRenderingContext2D, rawPhase: number): void {
    const warpedPhase =
      this.phaseLayers.length > 0
        ? applyPeriodicSpeedRamp(rawPhase, this.phaseLayers)
        : rawPhase;
    const state = computeFrameState(this.cfg, warpedPhase, this.h);
    const c = this.cfg;
    const audio = computeAudioModulation(c, rawPhase, this.audioTrack);
    const effectiveZoom = state.zoom * (1 + audio.scaleBoost);
    const effectiveGlow = Math.min(165, c.glow + audio.glowBoost);
    const effectiveBloom = Math.min(100, c.bloom + audio.bloomBoost);
    const boostEffects = (layers: EffectLayer[]): EffectLayer[] =>
      audio.effectBoost > 0.5
        ? layers.map((l) => ({ ...l, intensity: Math.min(100, l.intensity + audio.effectBoost) }))
        : layers;

    ctx.save();
    this.renderBackground(ctx, state.phase, state.lightAngle, audio.lightBoost);
    this.renderImageLayers(ctx, 'back', state.phase);

    const cx = (this.w * c.x) / 100 + state.offsetX;
    const cy = (this.h * c.y) / 100 + state.offsetY;
    const rad = (state.angleDeg * Math.PI) / 180;

    // Unified stage-space composition path (multi-layer, logo overlay, text masking, or clip_text image layers)
    if (this.useStageSubjectBuffer) {
      const sctx = this.scratch.subjectCtx;
      const scanvas = this.scratch.subjectCanvas;
      sctx.clearRect(0, 0, scanvas.width, scanvas.height);

      const isKnockoutMode =
        this.hasTextMask && c.text_mask_mode === 'knockout' && !this.scene3d;
      const needClipMask = this.hasTextMask || this.hasClippedImages;
      const needStyleMasks =
        this.styleLayers.length > 0 &&
        this.compositeMaskCanvas !== null &&
        this.compositeEdgeCanvas !== null;
      const mctx =
        (needStyleMasks || needClipMask) && this.compositeMaskCanvas
          ? this.compositeMaskCanvas.getContext('2d')
          : null;
      const ectx =
        (needStyleMasks || needClipMask) && this.compositeEdgeCanvas
          ? this.compositeEdgeCanvas.getContext('2d')
          : null;
      if (mctx) mctx.clearRect(0, 0, this.w, this.h);
      if (ectx) ectx.clearRect(0, 0, this.w, this.h);

      const drawStamped = (
        target: CanvasRenderingContext2D,
        img: HTMLCanvasElement,
        tx: number,
        ty: number,
        rotRad: number,
        zoom: number,
        alpha: number
      ) => {
        if (alpha <= 0.002) return;
        target.save();
        target.globalAlpha = Math.max(0, Math.min(1, alpha));
        target.translate(tx, ty);
        if (Math.abs(rotRad) > 1e-5) target.rotate(rotRad);
        if (Math.abs(zoom - 1) > 1e-5) target.scale(zoom, zoom);
        target.drawImage(img, -img.width / 2, -img.height / 2);
        target.restore();
      };

      const renderLogoStamp = (phasePart: 'fill' | 'edge') => {
        if (!this.logoOverlay) return;
        const lo = this.logoOverlay;
        const lx = (this.w * c.logo_x) / 100 + state.offsetX;
        const ly = (this.h * c.logo_y) / 100 + state.offsetY;
        const lRad = ((c.logo_rotation + state.angleDeg) * Math.PI) / 180;
        if (phasePart === 'fill') {
          if (effectiveGlow > 0) {
            drawStamped(sctx, lo.haloColored, lx, ly, lRad, effectiveZoom, effectiveGlow / 165);
          }
          if (c.depth > 0 && !isKnockoutMode) {
            const depthPx = Math.max(1, Math.floor((c.depth * this.h) / 1080));
            const step = Math.max(1, Math.floor(depthPx / 6));
            for (let i = depthPx; i > 0; i -= step) {
              drawStamped(sctx, lo.shadowColored, lx + i, ly + i, lRad, effectiveZoom, 0.5);
            }
          }
          if (!isKnockoutMode) {
            const fillSrc = lo.originalCanvas ?? lo.fgColored;
            drawStamped(sctx, fillSrc, lx, ly, lRad, effectiveZoom, state.fill);
          }
          if (mctx) drawStamped(mctx, lo.maskCanvas, lx, ly, lRad, effectiveZoom, 1);
          if (ectx && c.thickness > 0) drawStamped(ectx, lo.edgeCanvas, lx, ly, lRad, effectiveZoom, 1);
        } else if (c.thickness > 0) {
          drawStamped(sctx, lo.edgeColored, lx, ly, lRad, effectiveZoom, state.edgeOpacity);
        }
      };

      const renderTextPass = (phasePart: 'fill' | 'edge') => {
        if (c.logo_z === 'back') renderLogoStamp(phasePart);

        if (this.preparedLayers.length > 0) {
          for (const item of this.preparedLayers) {
            const { layer } = item;
            const layerAlpha = layer.opacity / 100;
            if (layerAlpha <= 0.002) continue;
            const shiftedPhase = (warpedPhase + layer.phaseOffset / 100) % 1;
            const ls = computeFrameState(c, shiftedPhase, this.h);
            const lZoom = ls.zoom * (1 + audio.scaleBoost);
            const lx = (this.w * layer.x) / 100 + ls.offsetX;
            const ly = (this.h * layer.y) / 100 + ls.offsetY;
            const lRad = ((layer.rotation + ls.angleDeg) * Math.PI) / 180;

            if (phasePart === 'fill') {
              if (effectiveGlow > 0) {
                drawStamped(sctx, item.haloColored, lx, ly, lRad, lZoom, (effectiveGlow / 165) * layerAlpha);
              }
              if (c.depth > 0 && !isKnockoutMode) {
                const depthPx = Math.max(1, Math.floor((c.depth * this.h) / 1080));
                const step = Math.max(1, Math.floor(depthPx / 6));
                for (let i = depthPx; i > 0; i -= step) {
                  drawStamped(sctx, item.shadowColored, lx + i, ly + i, lRad, lZoom, 0.5 * layerAlpha);
                }
              }
              if (!isKnockoutMode) {
                drawStamped(sctx, item.fgColored, lx, ly, lRad, lZoom, ls.fill * layerAlpha);
              }
              if (mctx) drawStamped(mctx, item.maskCanvas, lx, ly, lRad, lZoom, layerAlpha);
              if (ectx && layer.thickness > 0) {
                drawStamped(ectx, item.edgeCanvas, lx, ly, lRad, lZoom, layerAlpha);
              }
            } else if (layer.thickness > 0) {
              drawStamped(sctx, item.edgeColored, lx, ly, lRad, lZoom, ls.edgeOpacity * layerAlpha);
            }
          }
        } else {
          // Single text block or logo silhouette
          if (phasePart === 'fill') {
            if (effectiveGlow > 0) {
              drawStamped(sctx, this.haloColored, cx, cy, rad, effectiveZoom, effectiveGlow / 165);
            }
            if (c.depth > 0 && !isKnockoutMode) {
              const depthPx = Math.max(1, Math.floor((c.depth * this.h) / 1080));
              const step = Math.max(1, Math.floor(depthPx / 6));
              for (let i = depthPx; i > 0; i -= step) {
                drawStamped(sctx, this.shadowColored, cx + i, cy + i, rad, effectiveZoom, 0.5);
              }
            }
            if (!isKnockoutMode) {
              const fillSrc = this.assets.originalCanvas ?? this.fgColored;
              drawStamped(sctx, fillSrc, cx, cy, rad, effectiveZoom, state.fill);
            }
            if (mctx) drawStamped(mctx, this.assets.maskCanvas, cx, cy, rad, effectiveZoom, 1);
            if (ectx && c.thickness > 0) {
              drawStamped(ectx, this.assets.edgeCanvas, cx, cy, rad, effectiveZoom, 1);
            }
          } else if (c.thickness > 0) {
            drawStamped(sctx, this.edgeColored, cx, cy, rad, effectiveZoom, state.edgeOpacity);
          }
        }

        if (c.logo_z !== 'back') renderLogoStamp(phasePart);
      };

      // Pass 1: Fill + glow + depth + exact alpha masks
      renderTextPass('fill');

      if (isKnockoutMode && this.compositeMaskCanvas) {
        // Knockout / Cutout Window: punch text silhouette out of editorial matte plate so
        // the live animated backdrop (or selected mask media) glows strictly through the letters.
        const plateCanvas = this.scratch.auxCanvas;
        const pctx = plateCanvas.getContext('2d');
        if (pctx) {
          pctx.clearRect(0, 0, plateCanvas.width, plateCanvas.height);
          pctx.save();
          pctx.globalAlpha = Math.max(0, Math.min(1, c.text_mask_opacity / 100));
          pctx.fillStyle = c.text_mask_matte_color;
          pctx.fillRect(0, 0, this.w, this.h);
          pctx.globalCompositeOperation = 'destination-out';
          pctx.globalAlpha = 1;
          pctx.drawImage(this.compositeMaskCanvas, 0, 0);
          pctx.restore();
        }

        // If user selected a dedicated media/gradient (or clip_text image layers) inside the window,
        // paint it cleanly inside the punched letters before overlaying the matte plate.
        const hasWindowFill =
          (c.text_mask_source !== 'backdrop' && this.hasTextMask) || this.hasClippedImages;
        if (hasWindowFill) {
          const drew = this.buildClippedMediaLayer(
            ctx.canvas,
            state.phase,
            Math.max(0.05, state.fill),
            c.text_mask_source !== 'backdrop'
          );
          if (drew && this.clipWorkCanvas) {
            ctx.drawImage(this.clipWorkCanvas, 0, 0);
          }
        }

        ctx.drawImage(plateCanvas, 0, 0);

        // Pass 2: Draw crisp contour outline & glow on top of cutout edges
        renderTextPass('edge');
        if (needStyleMasks) {
          applyIdentityStyleEffects(
            scanvas,
            this.compositeMaskCanvas,
            this.compositeEdgeCanvas!,
            this.scratch.auxCanvas,
            boostEffects(this.styleLayers),
            state.phase,
            c
          );
        }
        ctx.drawImage(scanvas, 0, 0);
      } else {
        // Standard inside Clipping Mask: paint clipped photo/gradient/image layers inside letters
        if (needClipMask) {
          const drew = this.buildClippedMediaLayer(
            ctx.canvas,
            state.phase,
            state.fill,
            this.hasTextMask
          );
          if (drew && this.clipWorkCanvas) {
            sctx.drawImage(this.clipWorkCanvas, 0, 0);
          }
        }

        // Pass 2: Draw crisp contour outline on top of masked fill
        renderTextPass('edge');

        if (needStyleMasks) {
          applyIdentityStyleEffects(
            scanvas,
            this.compositeMaskCanvas!,
            this.compositeEdgeCanvas!,
            this.scratch.auxCanvas,
            boostEffects(this.styleLayers),
            state.phase,
            c
          );
        }

        const rendered3D = this.scene3d
          ? this.scene3d.renderTo2D(ctx, scanvas, c, state.phase, effectiveZoom)
          : false;

        if (!rendered3D) {
          if (this.composeLayers.length > 0) {
            renderComposedIdentity(
              ctx,
              scanvas,
              this.w,
              this.h,
              this.w / 2,
              this.h / 2,
              1,
              0,
              boostEffects(this.composeLayers),
              state.phase,
              c.seed
            );
          } else {
            ctx.drawImage(scanvas, 0, 0);
          }
        }
      }
    } else if (!this.scene3d && this.styleLayers.length === 0 && this.composeLayers.length === 0) {
      // Fast direct 2D path when single-block, 3D is off, and no style/composition effects are active
      const drawLayer = (img: HTMLCanvasElement, alpha: number, dx = 0, dy = 0) => {
        if (alpha <= 0.002) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx + dx, cy + dy);
        if (Math.abs(rad) > 1e-5) ctx.rotate(rad);
        if (Math.abs(effectiveZoom - 1) > 1e-5) ctx.scale(effectiveZoom, effectiveZoom);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      };

      if (effectiveGlow > 0) {
        drawLayer(this.haloColored, effectiveGlow / 165);
      }

      if (c.depth > 0) {
        const depthPx = Math.max(1, Math.floor((c.depth * this.h) / 1080));
        const step = Math.max(1, Math.floor(depthPx / 6));
        for (let i = depthPx; i > 0; i -= step) {
          drawLayer(this.shadowColored, 0.5, i, i);
        }
      }

      const fillSource = this.assets.originalCanvas ?? this.fgColored;
      drawLayer(fillSource, state.fill);

      if (c.thickness > 0) {
        drawLayer(this.edgeColored, state.edgeOpacity);
      }
    } else {
      // Compose isolated subject buffer -> apply Style Effects -> run 3D or 2D Composition
      const sctx = this.scratch.subjectCtx;
      const scanvas = this.scratch.subjectCanvas;
      sctx.clearRect(0, 0, scanvas.width, scanvas.height);

      if (effectiveGlow > 0) {
        sctx.save();
        sctx.globalAlpha = Math.min(1, effectiveGlow / 165);
        sctx.drawImage(this.haloColored, 0, 0);
        sctx.restore();
      }

      if (c.depth > 0) {
        const depthPx = Math.max(1, Math.floor((c.depth * this.h) / 1080));
        const step = Math.max(1, Math.floor(depthPx / 6));
        sctx.save();
        sctx.globalAlpha = 0.5;
        for (let i = depthPx; i > 0; i -= step) {
          sctx.drawImage(this.shadowColored, i, i);
        }
        sctx.restore();
      }

      const fillSource = this.assets.originalCanvas ?? this.fgColored;
      if (state.fill > 0.002) {
        sctx.save();
        sctx.globalAlpha = Math.max(0, Math.min(1, state.fill));
        sctx.drawImage(fillSource, 0, 0);
        sctx.restore();
      }

      if (c.thickness > 0 && state.edgeOpacity > 0.002) {
        sctx.save();
        sctx.globalAlpha = Math.max(0, Math.min(1, state.edgeOpacity));
        sctx.drawImage(this.edgeColored, 0, 0);
        sctx.restore();
      }

      if (this.styleLayers.length > 0) {
        applyIdentityStyleEffects(
          scanvas,
          this.assets.maskCanvas,
          this.assets.edgeCanvas,
          this.scratch.auxCanvas,
          boostEffects(this.styleLayers),
          state.phase,
          c
        );
      }

      const rendered3D = this.scene3d
        ? this.scene3d.renderTo2D(ctx, scanvas, c, state.phase, effectiveZoom)
        : false;

      if (!rendered3D) {
        renderComposedIdentity(
          ctx,
          scanvas,
          this.w,
          this.h,
          cx,
          cy,
          effectiveZoom,
          rad,
          boostEffects(this.composeLayers),
          state.phase,
          c.seed
        );
      }
    }

    this.renderImageLayers(ctx, 'front', state.phase);

    if (this.postLayers.length > 0) {
      applyPostProcessEffects(
        ctx,
        this.w,
        this.h,
        boostEffects(this.postLayers),
        state.phase,
        c.seed,
        this.scratch
      );
    }

    if (this.cinemaPost && (effectiveBloom > 0 || c.halation > 0 || c.color_grade !== 'none')) {
      this.cinemaPost.apply(ctx, effectiveBloom, c.halation, c.color_grade);
    }

    ctx.restore();
  }

  public getLayerBounds(): Record<string, LayerBounds> {
    const out: Record<string, LayerBounds> = {};
    for (const item of this.preparedLayers) {
      out[item.layer.id] = {
        x: item.layer.x,
        y: item.layer.y,
        w: Math.max(6, (item.tightW / this.w) * 100),
        h: Math.max(5, (item.tightH / this.h) * 100),
      };
    }
    if (this.logoOverlay) {
      out['__logo__'] = {
        x: this.cfg.logo_x,
        y: this.cfg.logo_y,
        w: Math.max(6, (this.logoOverlay.tightW / this.w) * 100),
        h: Math.max(5, (this.logoOverlay.tightH / this.h) * 100),
      };
    }
    const minStage = Math.min(this.w, this.h);
    for (const imgLayer of this.cfg.image_layers ?? []) {
      if (!imgLayer.visible) continue;
      const asset = this.imageAssets[imgLayer.id];
      if (!asset) continue;
      const natW =
        asset instanceof HTMLImageElement ? asset.naturalWidth || asset.width : asset.width;
      const natH =
        asset instanceof HTMLImageElement ? asset.naturalHeight || asset.height : asset.height;
      if (natW <= 0 || natH <= 0) continue;
      const targetMax = minStage * (imgLayer.scale / 100);
      const fit = targetMax / Math.max(natW, natH);
      out[`img:${imgLayer.id}`] = {
        x: imgLayer.x,
        y: imgLayer.y,
        w: Math.max(6, ((natW * fit) / this.w) * 100),
        h: Math.max(5, ((natH * fit) / this.h) * 100),
      };
    }
    return out;
  }

  public dispose(): void {
    this.scene3d?.dispose();
    this.scene3d = null;
    this.shaderBackdrop?.dispose();
    this.shaderBackdrop = null;
    this.cinemaPost?.dispose();
    this.cinemaPost = null;
  }
}
