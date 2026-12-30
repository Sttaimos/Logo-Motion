/**
 * Cinematic optical post-processing pass (Phase 5):
 * - Thresholded dual-scale HDR Bloom (preserves deep obsidian blacks while glowing bright highlights)
 * - 35mm Film Halation (warm crimson-amber optical bleed on intense specular edges)
 * - Fast 256-entry RGB tone-curve & split-tone Studio Color Grading
 */
import { ColorGradeLut, ColorGradePreset, buildColorGradeLut } from './hdMath';

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w));
  c.height = Math.max(2, Math.round(h));
  return c;
}

export class CinemaPostPass {
  private readonly w: number;
  private readonly h: number;
  private readonly qw: number;
  private readonly qh: number;
  private readonly ew: number;
  private readonly eh: number;

  private brightCanvas: HTMLCanvasElement;
  private brightCtx: CanvasRenderingContext2D;
  private blurQuarter: HTMLCanvasElement;
  private blurQuarterCtx: CanvasRenderingContext2D;
  private blurEighth: HTMLCanvasElement;
  private blurEighthCtx: CanvasRenderingContext2D;
  private halationCanvas: HTMLCanvasElement;
  private halationCtx: CanvasRenderingContext2D;

  private gradeKey: ColorGradePreset = 'none';
  private gradeLut: ColorGradeLut | null = null;

  constructor(stageW: number, stageH: number) {
    this.w = stageW;
    this.h = stageH;
    this.qw = Math.max(8, Math.round(stageW / 4));
    this.qh = Math.max(8, Math.round(stageH / 4));
    this.ew = Math.max(8, Math.round(stageW / 8));
    this.eh = Math.max(8, Math.round(stageH / 8));

    this.brightCanvas = makeCanvas(this.qw, this.qh);
    this.brightCtx = this.brightCanvas.getContext('2d', { willReadFrequently: true })!;
    this.blurQuarter = makeCanvas(this.qw, this.qh);
    this.blurQuarterCtx = this.blurQuarter.getContext('2d')!;
    this.blurEighth = makeCanvas(this.ew, this.eh);
    this.blurEighthCtx = this.blurEighth.getContext('2d')!;
    this.halationCanvas = makeCanvas(this.qw, this.qh);
    this.halationCtx = this.halationCanvas.getContext('2d', { willReadFrequently: true })!;
  }

  public apply(
    ctx: CanvasRenderingContext2D,
    bloom: number,
    halation: number,
    colorGrade: ColorGradePreset
  ): void {
    const needBloom = bloom > 0.5;
    const needHalation = halation > 0.5;

    if (needBloom || needHalation) {
      const srcCanvas = ctx.canvas;
      const bctx = this.brightCtx;

      // 1. Downsample frame to 1/4 res & extract only bright highlights above soft knee
      bctx.clearRect(0, 0, this.qw, this.qh);
      bctx.imageSmoothingEnabled = true;
      bctx.imageSmoothingQuality = 'medium';
      bctx.drawImage(srcCanvas, 0, 0, this.w, this.h, 0, 0, this.qw, this.qh);

      const img = bctx.getImageData(0, 0, this.qw, this.qh);
      const d = img.data;
      const hImg = needHalation ? this.halationCtx.createImageData(this.qw, this.qh) : null;
      const hd = hImg ? hImg.data : null;

      // Soft luminance threshold (~0.46 for bloom, ~0.64 for crisp 35mm halation edges)
      const bloomThresh = 112;
      const haloThresh = 158;

      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

        if (luma > bloomThresh) {
          const factor = Math.min(1.6, ((luma - bloomThresh) / (255 - bloomThresh)) * 1.45);
          d[i] = Math.min(255, r * factor);
          d[i + 1] = Math.min(255, g * factor);
          d[i + 2] = Math.min(255, b * factor);
          d[i + 3] = 255;
        } else {
          d[i] = 0;
          d[i + 1] = 0;
          d[i + 2] = 0;
          d[i + 3] = 255;
        }

        if (hd) {
          if (luma > haloThresh) {
            const hf = Math.min(1, (luma - haloThresh) / (255 - haloThresh));
            // Classic warm 35mm red-orange halation scatter
            hd[i] = Math.min(255, 255 * hf);
            hd[i + 1] = Math.min(255, 86 * hf);
            hd[i + 2] = Math.min(255, 34 * hf);
            hd[i + 3] = 255;
          } else {
            hd[i] = 0;
            hd[i + 1] = 0;
            hd[i + 2] = 0;
            hd[i + 3] = 255;
          }
        }
      }

      if (needBloom) {
        bctx.putImageData(img, 0, 0);
        const strength = Math.max(0, Math.min(1, bloom / 100));

        // Tight inner glow (1/4 res)
        const tightBlur = Math.max(2, Math.round(this.qh * 0.032));
        this.blurQuarterCtx.clearRect(0, 0, this.qw, this.qh);
        this.blurQuarterCtx.filter = `blur(${tightBlur}px)`;
        this.blurQuarterCtx.drawImage(this.brightCanvas, 0, 0);
        this.blurQuarterCtx.filter = 'none';

        // Wide atmospheric bloom (1/8 res)
        const wideBlur = Math.max(3, Math.round(this.eh * 0.085));
        this.blurEighthCtx.clearRect(0, 0, this.ew, this.eh);
        this.blurEighthCtx.filter = `blur(${wideBlur}px)`;
        this.blurEighthCtx.drawImage(this.blurQuarter, 0, 0, this.qw, this.qh, 0, 0, this.ew, this.eh);
        this.blurEighthCtx.filter = 'none';

        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = strength * 0.58;
        ctx.drawImage(this.blurQuarter, 0, 0, this.qw, this.qh, 0, 0, this.w, this.h);
        ctx.globalAlpha = strength * 0.72;
        ctx.drawImage(this.blurEighth, 0, 0, this.ew, this.eh, 0, 0, this.w, this.h);
        ctx.restore();
      }

      if (needHalation && hImg) {
        this.halationCtx.putImageData(hImg, 0, 0);
        const hStrength = Math.max(0, Math.min(1, halation / 100));
        const hBlur = Math.max(2, Math.round(this.qh * 0.045));

        this.blurQuarterCtx.clearRect(0, 0, this.qw, this.qh);
        this.blurQuarterCtx.filter = `blur(${hBlur}px)`;
        this.blurQuarterCtx.drawImage(this.halationCanvas, 0, 0);
        this.blurQuarterCtx.filter = 'none';

        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = hStrength * 0.52;
        ctx.drawImage(this.blurQuarter, 0, 0, this.qw, this.qh, 0, 0, this.w, this.h);
        ctx.restore();
      }
    }

    // 2. Studio Color Grading LUT (O(1) per channel per pixel)
    if (colorGrade !== this.gradeKey) {
      this.gradeKey = colorGrade;
      this.gradeLut = buildColorGradeLut(colorGrade);
    }

    if (this.gradeLut) {
      const lut = this.gradeLut;
      const frame = ctx.getImageData(0, 0, this.w, this.h);
      const data = frame.data;
      const sat = lut.saturation;
      const applySat = Math.abs(sat - 1) > 0.005;

      for (let i = 0; i < data.length; i += 4) {
        let r = lut.r[data[i]];
        let g = lut.g[data[i + 1]];
        let b = lut.b[data[i + 2]];

        if (applySat) {
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          r = luma + (r - luma) * sat;
          g = luma + (g - luma) * sat;
          b = luma + (b - luma) * sat;
          data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
          data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
          data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        } else {
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
        }
      }
      ctx.putImageData(frame, 0, 0);
    }
  }

  public dispose(): void {
    this.brightCanvas.width = 1;
    this.brightCanvas.height = 1;
    this.blurQuarter.width = 1;
    this.blurQuarter.height = 1;
    this.blurEighth.width = 1;
    this.blurEighth.height = 1;
    this.halationCanvas.width = 1;
    this.halationCanvas.height = 1;
  }
}
