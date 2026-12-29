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

export class MotionRenderer {
  public readonly w: number;
  public readonly h: number;
  public readonly cfg: StudioConfig;

  private assets: PreparedAssets;
  private fgColored: HTMLCanvasElement;
  private edgeColored: HTMLCanvasElement;
  private haloColored: HTMLCanvasElement;
  private shadowColored: HTMLCanvasElement;
  private bgCache: BackgroundFieldCache;
  private bgCols: [[number, number, number], [number, number, number], [number, number, number]];
  private particles: ParticleSeed[];
  private scratch: EffectScratchBuffers;
  private phaseLayers: EffectLayer[];
  private styleLayers: EffectLayer[];
  private composeLayers: EffectLayer[];
  private postLayers: EffectLayer[];
  private scene3d: Scene3DPass | null;

  constructor(
    cfg: StudioConfig,
    width: number,
    height: number,
    options?: {
      logoImage?: HTMLImageElement | null;
      customFontFamily?: string | null;
    }
  ) {
    this.cfg = cfg;
    this.w = Math.max(2, Math.round(width));
    this.h = Math.max(2, Math.round(height));

    const { mask, original } =
      cfg.source === 'logo' && options?.logoImage
        ? createLogoShape(cfg, this.w, this.h, options.logoImage)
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

    const haloCanvas = makeCanvas(paddedMask.width, paddedMask.height);
    const hctx = haloCanvas.getContext('2d');
    if (hctx) {
      const blurPx = Math.max(1, this.h * 0.012);
      hctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      hctx.drawImage(paddedMask, 0, 0);
      hctx.filter = 'none';
    }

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

    this.bgCols = [hexToRgb(cfg.bg_a), hexToRgb(cfg.bg_b), hexToRgb(cfg.bg_c)];
    this.particles = generateParticles(cfg.particles, cfg.seed);
    this.scratch = createScratchBuffers(this.w, this.h, paddedMask.width, paddedMask.height);

    const activeEffects = (cfg.effects ?? []).filter((l) => l.enabled && l.intensity > 0);
    this.phaseLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'phase');
    this.styleLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'style');
    this.composeLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'compose');
    this.postLayers = activeEffects.filter((l) => EFFECT_BY_TYPE[l.type]?.stage === 'post');
    this.scene3d = cfg.mode_3d && cfg.mode_3d !== 'none' ? new Scene3DPass(cfg, this.w, this.h) : null;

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

  private renderBackground(ctx: CanvasRenderingContext2D, p: number, lightAngle: number): void {
    const c = this.cfg;
    if (c.background === 'black') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.w, this.h);
      return;
    }
    if (c.background === 'solid') {
      ctx.fillStyle = c.bg_a;
      ctx.fillRect(0, 0, this.w, this.h);
      return;
    }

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
    const lightAmt = c.light / 100;
    const vigAmt = c.vignette / 115;
    const shimmerScale = c.shimmer / 65;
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

  public renderFrame(ctx: CanvasRenderingContext2D, rawPhase: number): void {
    const warpedPhase =
      this.phaseLayers.length > 0
        ? applyPeriodicSpeedRamp(rawPhase, this.phaseLayers)
        : rawPhase;
    const state = computeFrameState(this.cfg, warpedPhase, this.h);
    const c = this.cfg;

    ctx.save();
    this.renderBackground(ctx, state.phase, state.lightAngle);

    const cx = (this.w * c.x) / 100 + state.offsetX;
    const cy = (this.h * c.y) / 100 + state.offsetY;
    const rad = (state.angleDeg * Math.PI) / 180;

    // Fast direct 2D path when 3D is off and no style/composition effects are active
    if (!this.scene3d && this.styleLayers.length === 0 && this.composeLayers.length === 0) {
      const drawLayer = (img: HTMLCanvasElement, alpha: number, dx = 0, dy = 0) => {
        if (alpha <= 0.002) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx + dx, cy + dy);
        if (Math.abs(rad) > 1e-5) ctx.rotate(rad);
        if (Math.abs(state.zoom - 1) > 1e-5) ctx.scale(state.zoom, state.zoom);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      };

      if (c.glow > 0) {
        drawLayer(this.haloColored, c.glow / 165);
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

      if (c.glow > 0) {
        sctx.save();
        sctx.globalAlpha = Math.min(1, c.glow / 165);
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
          this.styleLayers,
          state.phase,
          c
        );
      }

      const rendered3D = this.scene3d
        ? this.scene3d.renderTo2D(ctx, scanvas, c, state.phase, state.zoom)
        : false;

      if (!rendered3D) {
        renderComposedIdentity(
          ctx,
          scanvas,
          this.w,
          this.h,
          cx,
          cy,
          state.zoom,
          rad,
          this.composeLayers,
          state.phase,
          c.seed
        );
      }
    }

    if (this.postLayers.length > 0) {
      applyPostProcessEffects(
        ctx,
        this.w,
        this.h,
        this.postLayers,
        state.phase,
        c.seed,
        this.scratch
      );
    }

    ctx.restore();
  }

  public dispose(): void {
    this.scene3d?.dispose();
    this.scene3d = null;
  }
}
