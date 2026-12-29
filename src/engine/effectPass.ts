/**
 * 3-stage deterministic Canvas 2D effects pipeline (Style -> Compose -> Post-Process).
 * Every effect is strictly periodic over phase in [0, 1) using integer cycle counts.
 */
import { StudioConfig, TAU, createPrng } from './config';
import { EffectLayer } from './effects';

export interface EffectScratchBuffers {
  stageCanvas: HTMLCanvasElement;
  stageCtx: CanvasRenderingContext2D;
  subjectCanvas: HTMLCanvasElement;
  subjectCtx: CanvasRenderingContext2D;
  auxCanvas: HTMLCanvasElement;
  auxCtx: CanvasRenderingContext2D;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function createScratchBuffers(
  stageW: number,
  stageH: number,
  subjectW: number,
  subjectH: number
): EffectScratchBuffers {
  const stageCanvas = makeCanvas(stageW, stageH);
  const subjectCanvas = makeCanvas(subjectW, subjectH);
  const auxCanvas = makeCanvas(subjectW, subjectH);
  return {
    stageCanvas,
    stageCtx: stageCanvas.getContext('2d', { willReadFrequently: true })!,
    subjectCanvas,
    subjectCtx: subjectCanvas.getContext('2d', { willReadFrequently: true })!,
    auxCanvas,
    auxCtx: auxCanvas.getContext('2d', { willReadFrequently: true })!,
  };
}

/**
 * STAGE 1: Identity styling effects applied directly to the isolated subject bitmap.
 */
export function applyIdentityStyleEffects(
  subjectCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  edgeCanvas: HTMLCanvasElement,
  auxCanvas: HTMLCanvasElement,
  styleLayers: EffectLayer[],
  phase: number,
  cfg: StudioConfig
): void {
  const ctx = subjectCanvas.getContext('2d', { willReadFrequently: true });
  const actx = auxCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !actx) return;

  const w = subjectCanvas.width;
  const h = subjectCanvas.height;

  for (const layer of styleLayers) {
    if (!layer.enabled || layer.intensity <= 0) continue;
    const amt = layer.intensity / 100;
    const pNorm = layer.param / 100;
    const angle = TAU * phase * layer.speed;

    switch (layer.type) {
      case 'gradient_fill': {
        const rot = pNorm * Math.PI + angle * 0.5;
        const cx = w / 2;
        const cy = h / 2;
        const r = Math.hypot(w, h) * 0.55;
        const grad = ctx.createLinearGradient(
          cx - Math.cos(rot) * r,
          cy - Math.sin(rot) * r,
          cx + Math.cos(rot) * r,
          cy + Math.sin(rot) * r
        );
        const shift = (Math.sin(angle) + 1) * 0.25;
        grad.addColorStop(0, cfg.outline_color);
        grad.addColorStop(Math.max(0.05, Math.min(0.95, 0.35 + shift)), cfg.bg_b);
        grad.addColorStop(Math.max(0.1, Math.min(0.98, 0.7 + shift * 0.5)), cfg.bg_c);
        grad.addColorStop(1, cfg.color);

        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = amt;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        break;
      }

      case 'holographic': {
        const sat = Math.round(55 + pNorm * 45);
        const hueShift = (phase * layer.speed * 360) % 360;
        const grad = ctx.createLinearGradient(0, 0, w, h);
        for (let i = 0; i <= 5; i++) {
          const hDeg = (hueShift + i * 72) % 360;
          grad.addColorStop(i / 5, `hsl(${hDeg}, ${sat}%, 68%)`);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = amt * 0.85;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        break;
      }

      case 'liquid_chrome': {
        const contrast = 0.6 + pNorm * 0.8;
        const grad = ctx.createLinearGradient(0, 0, w * 0.35, h);
        const shift = Math.sin(angle) * 0.14;
        const stops: [number, string][] = [
          [0, '#eef5ff'],
          [0.18 + shift * 0.5, '#58667a'],
          [0.34 + shift, '#ffffff'],
          [0.48 + shift * 0.7, '#181e28'],
          [0.62 - shift * 0.5, '#c7d6ea'],
          [0.78 - shift, '#323c4d'],
          [0.92, '#f5f9ff'],
          [1, '#7c8ca3'],
        ];
        for (const [pos, col] of stops) {
          grad.addColorStop(Math.max(0, Math.min(1, pos)), col);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = Math.min(1, amt * contrast);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        break;
      }

      case 'metallic_sweep': {
        const bandW = Math.max(12, w * (0.08 + pNorm * 0.22));
        const travel = (phase * layer.speed) % 1;
        const sx = -w * 0.35 + travel * (w * 1.7);
        const grad = ctx.createLinearGradient(sx - bandW, 0, sx + bandW, h * 0.35);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.42, `rgba(255,255,255,${(0.35 * amt).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(255,255,255,${(0.95 * amt).toFixed(3)})`);
        grad.addColorStop(0.58, `rgba(255,255,255,${(0.35 * amt).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        break;
      }

      case 'neon_glow': {
        actx.clearRect(0, 0, w, h);
        actx.drawImage(subjectCanvas, 0, 0);
        const pulse = 0.75 + 0.25 * Math.sin(angle);
        const radius = Math.max(4, h * (0.02 + pNorm * 0.055)) * pulse;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.shadowColor = cfg.outline_color;
        ctx.shadowBlur = radius * 1.6;
        ctx.globalAlpha = Math.min(1, amt * 0.95);
        ctx.drawImage(actx.canvas, 0, 0);
        ctx.shadowBlur = radius * 0.6;
        ctx.drawImage(actx.canvas, 0, 0);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        ctx.drawImage(actx.canvas, 0, 0);
        // Hot neon inner core on edge
        ctx.globalAlpha = amt * 0.65 * pulse;
        ctx.drawImage(edgeCanvas, 0, 0);
        ctx.restore();
        break;
      }

      case 'double_outline': {
        const sep = Math.max(2, Math.round(h * (0.008 + pNorm * 0.025) * (0.85 + 0.15 * Math.sin(angle))));
        actx.clearRect(0, 0, w, h);
        actx.drawImage(edgeCanvas, 0, 0);
        actx.globalCompositeOperation = 'source-in';
        actx.fillStyle = cfg.outline_color;
        actx.fillRect(0, 0, w, h);
        actx.globalCompositeOperation = 'source-over';

        ctx.save();
        ctx.globalCompositeOperation = 'destination-over';
        ctx.globalAlpha = amt * 0.65;
        const dirs = 8;
        for (let i = 0; i < dirs; i++) {
          const a = (i / dirs) * TAU + angle * 0.25;
          ctx.drawImage(auxCanvas, Math.cos(a) * sep, Math.sin(a) * sep);
        }
        ctx.restore();
        break;
      }

      case 'striped_text': {
        const period = Math.max(4, Math.round(h * (0.015 + pNorm * 0.045)));
        const shift = ((phase * layer.speed) % 1) * period;
        actx.clearRect(0, 0, w, h);
        actx.fillStyle = '#ffffff';
        const stripeH = Math.max(1, period * (0.35 + (1 - amt) * 0.45));
        for (let y = -period; y < h + period; y += period) {
          actx.fillRect(0, y + shift, w, stripeH);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(auxCanvas, 0, 0);
        ctx.restore();
        break;
      }

      case 'halftone':
      case 'dot_matrix': {
        const isMatrix = layer.type === 'dot_matrix';
        const cell = Math.max(4, Math.round(Math.min(w, h) * (0.014 + (1 - pNorm) * 0.032)));
        const srcData = ctx.getImageData(0, 0, w, h).data;
        const maskData = maskCanvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
        const breathe = 0.86 + 0.14 * Math.sin(angle);

        actx.clearRect(0, 0, w, h);
        for (let y = Math.floor(cell / 2); y < h; y += cell) {
          for (let x = Math.floor(cell / 2); x < w; x += cell) {
            const idx = (y * w + x) * 4;
            const a = maskData[idx + 3] / 255;
            if (a < 0.12) continue;
            const r = srcData[idx];
            const g = srcData[idx + 1];
            const b = srcData[idx + 2];
            const alpha = srcData[idx + 3] / 255;
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            actx.fillStyle = `rgba(${r},${g},${b},${Math.max(0.25, alpha).toFixed(3)})`;
            if (isMatrix) {
              const sz = cell * 0.72 * breathe * (0.5 + 0.5 * a);
              actx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
            } else {
              const rad = cell * 0.5 * (0.35 + 0.65 * Math.max(lum, a)) * breathe;
              actx.beginPath();
              actx.arc(x, y, Math.max(0.8, rad), 0, TAU);
              actx.fill();
            }
          }
        }

        if (amt >= 0.98) {
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(auxCanvas, 0, 0);
        } else {
          ctx.save();
          ctx.globalAlpha = 1 - amt;
          const keep = makeCanvas(w, h);
          keep.getContext('2d')?.drawImage(subjectCanvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(keep, 0, 0);
          ctx.globalAlpha = amt;
          ctx.drawImage(auxCanvas, 0, 0);
          ctx.restore();
        }
        break;
      }

      default:
        break;
    }
  }
}

/**
 * STAGE 2: Kinetic Typography & Generative Pattern Composition onto the stage.
 */
export function renderComposedIdentity(
  ctx: CanvasRenderingContext2D,
  subjectCanvas: HTMLCanvasElement,
  w: number,
  h: number,
  cx: number,
  cy: number,
  baseZoom: number,
  baseRad: number,
  composeLayers: EffectLayer[],
  phase: number,
  seed: number
): void {
  const active = composeLayers.filter((l) => l.enabled && l.intensity > 0);

  // Extract elastic stretch modifier if present (stacks cleanly with any other composition!)
  let stretchX = 1;
  let stretchY = 1;
  const layoutLayers: EffectLayer[] = [];

  for (const layer of active) {
    if (layer.type === 'text_stretch') {
      const amt = (layer.intensity / 100) * 0.55;
      const wave = Math.sin(TAU * phase * layer.speed);
      const axisBias = layer.param / 100; // 0 = horizontal stretch, 1 = vertical squash/stretch
      const sx = 1 + wave * amt * (1 - axisBias * 0.65) - wave * amt * axisBias * 0.35;
      const sy = 1 - wave * amt * (0.45 - axisBias * 0.9);
      stretchX *= Math.max(0.35, sx);
      stretchY *= Math.max(0.35, sy);
    } else {
      layoutLayers.push(layer);
    }
  }

  const drawSingle = (
    x: number,
    y: number,
    sx: number,
    sy: number,
    rot: number,
    alpha: number
  ) => {
    if (alpha <= 0.004) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(x, y);
    if (Math.abs(rot) > 1e-5) ctx.rotate(rot);
    if (Math.abs(sx - 1) > 1e-5 || Math.abs(sy - 1) > 1e-5) ctx.scale(sx, sy);
    ctx.drawImage(subjectCanvas, -subjectCanvas.width / 2, -subjectCanvas.height / 2);
    ctx.restore();
  };

  if (layoutLayers.length === 0) {
    drawSingle(cx, cy, baseZoom * stretchX, baseZoom * stretchY, baseRad, 1);
    return;
  }

  for (const layer of layoutLayers) {
    const amt = layer.intensity / 100;
    const pNorm = layer.param / 100;
    const q = TAU * phase * layer.speed;
    const sw = subjectCanvas.width;
    const sh = subjectCanvas.height;

    switch (layer.type) {
      case 'text_repeat':
      case 'grid_repeat': {
        const isGrid = layer.type === 'grid_repeat';
        const cols = isGrid ? Math.round(2 + pNorm * 4) : Math.round(2 + pNorm * 3);
        const rows = isGrid ? Math.round(2 + pNorm * 4) : Math.round(3 + pNorm * 4);
        const cellW = w / cols;
        const cellH = h / rows;
        const fit = Math.min((cellW * 0.86) / sw, (cellH * 0.82) / sh) * baseZoom;
        const driftX = (phase * layer.speed) % 1;

        for (let r = -1; r <= rows + 1; r++) {
          const dir = r % 2 === 0 ? 1 : -1;
          for (let c = -1; c <= cols + 1; c++) {
            const x = (c + 0.5 + dir * driftX * (isGrid ? 1 : 0.5)) * cellW;
            const y = (r + 0.5 + (isGrid ? 0 : Math.sin(q + c * 0.7) * 0.12)) * cellH;
            const pulse = 0.72 + 0.28 * Math.sin(q + (r + c) * 0.8);
            drawSingle(x, y, fit * stretchX, fit * stretchY, baseRad, amt * pulse);
          }
        }
        break;
      }

      case 'text_stacking': {
        const copies = Math.round(3 + pNorm * 5);
        const spread = sh * (0.38 + pNorm * 0.45) * (0.85 + 0.15 * Math.sin(q));
        for (let i = copies; i >= 1; i--) {
          const falloff = (1 - i / (copies + 1)) * amt * 0.85;
          const sc = baseZoom * (1 - i * 0.05);
          drawSingle(cx, cy - i * spread * 0.55, sc * stretchX, sc * stretchY, baseRad, falloff);
          drawSingle(cx, cy + i * spread * 0.55, sc * stretchX, sc * stretchY, baseRad, falloff);
        }
        drawSingle(cx, cy, baseZoom * stretchX, baseZoom * stretchY, baseRad, 1);
        break;
      }

      case 'text_tunnel': {
        const rings = Math.round(4 + pNorm * 8);
        for (let i = rings; i >= 0; i--) {
          const t = ((i / rings) + phase * layer.speed) % 1;
          const sc = baseZoom * (0.18 + t * 1.95);
          const alpha = Math.sin(t * Math.PI) * amt;
          const twist = Math.sin(q + t * Math.PI) * 0.06 * amt;
          drawSingle(cx, cy, sc * stretchX, sc * stretchY, baseRad + twist, alpha);
        }
        drawSingle(cx, cy, baseZoom * stretchX, baseZoom * stretchY, baseRad, 0.9);
        break;
      }

      case 'infinite_zoom': {
        const layersCount = Math.round(5 + pNorm * 7);
        for (let i = 0; i < layersCount; i++) {
          const t = ((i / layersCount) + phase * layer.speed) % 1;
          const sc = baseZoom * 0.12 * Math.pow(15, t);
          // Smooth bell curve so smallest & largest layers vanish cleanly with zero pop
          const fadeIn = Math.min(1, t * 4);
          const fadeOut = Math.min(1, (1 - t) * 3.5);
          const alpha = fadeIn * fadeOut * amt;
          drawSingle(cx, cy, sc * stretchX, sc * stretchY, baseRad, alpha);
        }
        break;
      }

      case 'text_wave': {
        const slices = 36;
        const sliceW = sw / slices;
        const freq = 1.5 + pNorm * 4.5;
        const amp = sh * 0.18 * amt;

        ctx.save();
        ctx.translate(cx, cy);
        if (Math.abs(baseRad) > 1e-5) ctx.rotate(baseRad);
        ctx.scale(baseZoom * stretchX, baseZoom * stretchY);
        for (let i = 0; i < slices; i++) {
          const sx = i * sliceW;
          const normX = i / slices;
          const dy = Math.sin(normX * TAU * freq + q) * amp;
          ctx.drawImage(
            subjectCanvas,
            sx,
            0,
            sliceW + 0.6,
            sh,
            -sw / 2 + sx,
            -sh / 2 + dy,
            sliceW + 0.6,
            sh
          );
        }
        ctx.restore();
        break;
      }

      case 'text_echo': {
        const count = Math.round(4 + pNorm * 8);
        const radiusX = w * 0.09 * amt;
        const radiusY = h * 0.08 * amt;
        for (let i = count; i >= 1; i--) {
          const lag = i / (count + 1);
          const a = q - lag * 1.4;
          const ex = cx + Math.sin(a) * radiusX * lag;
          const ey = cy + Math.cos(a) * radiusY * lag;
          const sc = baseZoom * (1 - lag * 0.22);
          drawSingle(ex, ey, sc * stretchX, sc * stretchY, baseRad, (1 - lag) * 0.68 * amt);
        }
        drawSingle(cx, cy, baseZoom * stretchX, baseZoom * stretchY, baseRad, 1);
        break;
      }

      case 'text_marquee': {
        const rows = Math.round(2 + pNorm * 4);
        const rowH = h / rows;
        const fit = Math.min((rowH * 0.72) / sh, (w * 0.65) / sw) * baseZoom;
        const tileW = sw * fit * 1.25;
        const travel = ((phase * layer.speed) % 1) * tileW;

        for (let r = 0; r < rows; r++) {
          const dir = r % 2 === 0 ? -1 : 1;
          const y = (r + 0.5) * rowH;
          const alpha = (r === Math.floor(rows / 2) ? 1 : 0.65) * amt + (1 - amt) * 0.25;
          for (let x = -tileW; x < w + tileW * 2; x += tileW) {
            drawSingle(x + dir * travel, y, fit * stretchX, fit * stretchY, baseRad, alpha);
          }
        }
        break;
      }

      case 'text_explosion': {
        const gridCols = Math.round(5 + pNorm * 7);
        const gridRows = Math.round(4 + pNorm * 5);
        const cellW = sw / gridCols;
        const cellH = sh / gridRows;
        // Exact periodic burst envelope: 0 at phase 0 & 1, peaks at 0.5
        const burst = ((1 - Math.cos(q)) / 2) * amt;
        const rng = createPrng(seed + 31337);

        ctx.save();
        ctx.translate(cx, cy);
        if (Math.abs(baseRad) > 1e-5) ctx.rotate(baseRad);
        ctx.scale(baseZoom * stretchX, baseZoom * stretchY);
        for (let r = 0; r < gridRows; r++) {
          for (let c = 0; c < gridCols; c++) {
            const tx = -sw / 2 + c * cellW + cellW / 2;
            const ty = -sh / 2 + r * cellH + cellH / 2;
            const dist = Math.hypot(tx, ty) + 1;
            const jitterA = (rng() - 0.5) * 1.4;
            const speedMul = 0.55 + rng() * 1.35;
            const spin = (rng() - 0.5) * 3.8 * burst;
            const outDist = (Math.max(sw, sh) * 0.45 * speedMul) * burst;
            const dirA = Math.atan2(ty, tx) + jitterA * burst;
            const dx = tx + Math.cos(dirA) * outDist * (0.4 + dist / Math.max(sw, sh));
            const dy = ty + Math.sin(dirA) * outDist * (0.4 + dist / Math.max(sw, sh));

            ctx.save();
            ctx.translate(dx, dy);
            ctx.rotate(spin);
            ctx.globalAlpha = Math.max(0.18, 1 - burst * 0.45);
            ctx.drawImage(
              subjectCanvas,
              c * cellW,
              r * cellH,
              cellW + 0.5,
              cellH + 0.5,
              -cellW / 2,
              -cellH / 2,
              cellW + 0.5,
              cellH + 0.5
            );
            ctx.restore();
          }
        }
        ctx.restore();
        break;
      }

      case 'radial_repeat': {
        const count = Math.round(5 + pNorm * 9);
        const radius = Math.min(w, h) * (0.24 + 0.08 * amt);
        const fit = Math.min((Math.min(w, h) * 0.28) / sw, (Math.min(w, h) * 0.16) / sh) * baseZoom;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + q;
          const x = cx + Math.cos(a) * radius;
          const y = cy + Math.sin(a) * radius;
          drawSingle(x, y, fit * stretchX, fit * stretchY, a + Math.PI / 2, amt);
        }
        drawSingle(cx, cy, baseZoom * 0.55 * stretchX, baseZoom * 0.55 * stretchY, baseRad, 0.9);
        break;
      }

      case 'spiral_text': {
        const count = Math.round(8 + pNorm * 14);
        const maxR = Math.min(w, h) * 0.42;
        for (let i = 0; i < count; i++) {
          const t = ((i / count) + phase * layer.speed) % 1;
          const a = t * TAU * (1.8 + pNorm * 1.4) + q;
          const r = t * maxR;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          const sc = baseZoom * (0.16 + t * 0.52);
          const alpha = Math.sin(t * Math.PI) * amt;
          drawSingle(x, y, sc * stretchX, sc * stretchY, a + Math.PI / 2, alpha);
        }
        drawSingle(cx, cy, baseZoom * 0.65 * stretchX, baseZoom * 0.65 * stretchY, baseRad, 0.95);
        break;
      }

      case 'text_orbit': {
        const count = Math.round(3 + pNorm * 5);
        const rx = w * 0.34;
        const ry = h * 0.14;
        const satellites: { x: number; y: number; depth: number }[] = [];
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + q;
          satellites.push({
            x: cx + Math.cos(a) * rx,
            y: cy + Math.sin(a) * ry,
            depth: Math.sin(a), // -1 = back, +1 = front
          });
        }
        satellites.sort((a, b) => a.depth - b.depth);
        // Back satellites
        for (const s of satellites) {
          if (s.depth >= 0) continue;
          const sc = baseZoom * (0.28 + (s.depth + 1) * 0.16);
          drawSingle(s.x, s.y, sc * stretchX, sc * stretchY, baseRad, (0.35 + (s.depth + 1) * 0.25) * amt);
        }
        // Center hero identity
        drawSingle(cx, cy, baseZoom * stretchX, baseZoom * stretchY, baseRad, 1);
        // Front satellites
        for (const s of satellites) {
          if (s.depth < 0) continue;
          const sc = baseZoom * (0.28 + (s.depth + 1) * 0.18);
          drawSingle(s.x, s.y, sc * stretchX, sc * stretchY, baseRad, (0.55 + s.depth * 0.35) * amt);
        }
        break;
      }

      default:
        drawSingle(cx, cy, baseZoom * stretchX, baseZoom * stretchY, baseRad, 1);
        break;
    }
  }
}

/**
 * STAGE 3: Post-Process Optical, Glitch, Liquid & Kaleidoscope passes on full frame.
 */
export function applyPostProcessEffects(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  postLayers: EffectLayer[],
  phase: number,
  seed: number,
  scratch: EffectScratchBuffers
): void {
  const sctx = scratch.stageCtx;
  const scanvas = scratch.stageCanvas;

  for (const layer of postLayers) {
    if (!layer.enabled || layer.intensity <= 0) continue;
    const amt = layer.intensity / 100;
    const pNorm = layer.param / 100;
    const q = TAU * phase * layer.speed;

    switch (layer.type) {
      case 'rgb_split':
      case 'anaglyph_3d': {
        const isAnaglyph = layer.type === 'anaglyph_3d';
        const srcImg = ctx.getImageData(0, 0, w, h);
        const dstImg = sctx.createImageData(w, h);
        const src = srcImg.data;
        const dst = dstImg.data;

        const baseOffset = Math.max(
          1,
          Math.round(w * (isAnaglyph ? 0.012 : 0.018) * amt * (isAnaglyph ? 0.6 + pNorm * 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(q))))
        );
        const dy = isAnaglyph ? 0 : Math.round(Math.sin(q * 2) * baseOffset * pNorm * 0.6);

        for (let y = 0; y < h; y++) {
          const yR = Math.max(0, Math.min(h - 1, y - dy));
          const yB = Math.max(0, Math.min(h - 1, y + dy));
          const row = y * w;
          const rowR = yR * w;
          const rowB = yB * w;
          for (let x = 0; x < w; x++) {
            const xR = Math.max(0, Math.min(w - 1, x - baseOffset));
            const xB = Math.max(0, Math.min(w - 1, x + baseOffset));
            const dstIdx = (row + x) * 4;
            dst[dstIdx] = src[(rowR + xR) * 4]; // Red shifted left
            dst[dstIdx + 1] = isAnaglyph ? src[(rowB + xB) * 4 + 1] : src[dstIdx + 1]; // Cyan or centered Green
            dst[dstIdx + 2] = src[(rowB + xB) * 4 + 2]; // Blue shifted right
            dst[dstIdx + 3] = 255;
          }
        }
        ctx.putImageData(dstImg, 0, 0);
        break;
      }

      case 'analog_glitch': {
        sctx.clearRect(0, 0, w, h);
        sctx.drawImage(ctx.canvas, 0, 0);

        const bands = Math.round(6 + pNorm * 16);
        const stepBucket = Math.floor(((phase * layer.speed) % 1) * 12);
        const rng = createPrng(seed + stepBucket * 997 + 17);
        const maxShift = w * 0.06 * amt;

        for (let i = 0; i < bands; i++) {
          const y = Math.floor(rng() * h);
          const bh = Math.max(2, Math.floor((0.008 + rng() * 0.035) * h));
          const dx = (rng() - 0.5) * 2 * maxShift;
          ctx.drawImage(scanvas, 0, y, w, bh, dx, y, w, bh);
        }

        // Periodic VHS tracking bar
        const barY = ((phase * layer.speed) % 1) * h;
        const barH = Math.max(4, h * 0.025);
        ctx.save();
        ctx.globalAlpha = 0.22 * amt;
        ctx.drawImage(scanvas, 0, barY, w, barH, maxShift * 0.4, barY, w, barH);
        ctx.fillStyle = `rgba(255,255,255,${(0.1 * amt).toFixed(3)})`;
        ctx.fillRect(0, barY, w, 2);
        ctx.restore();
        break;
      }

      case 'broken_text': {
        sctx.clearRect(0, 0, w, h);
        sctx.drawImage(ctx.canvas, 0, 0);

        const pieces = Math.round(6 + pNorm * 12);
        const pulse = Math.pow(Math.abs(Math.sin(q)), 1.4);
        const rng = createPrng(seed + 4219);
        const maxShift = w * 0.075 * amt * (0.25 + 0.75 * pulse);

        for (let i = 0; i < pieces; i++) {
          const bx = Math.floor((0.12 + rng() * 0.65) * w);
          const by = Math.floor((0.12 + rng() * 0.65) * h);
          const bw = Math.floor((0.08 + rng() * 0.22) * w);
          const bh = Math.floor((0.04 + rng() * 0.14) * h);
          const dx = (rng() - 0.5) * 2 * maxShift;
          const dy = (rng() - 0.5) * maxShift * 0.45;
          ctx.drawImage(scanvas, bx, by, bw, bh, bx + dx, by + dy, bw, bh);
        }
        break;
      }

      case 'scanlines': {
        const pitch = Math.max(2, Math.round(2 + (1 - pNorm) * 5));
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.45 * amt).toFixed(3)})`;
        for (let y = 0; y < h; y += pitch) {
          ctx.fillRect(0, y, w, Math.max(1, Math.floor(pitch * 0.45)));
        }
        // Subtle scrolling CRT phosphor refresh beam
        const beamY = ((phase * layer.speed) % 1) * h;
        const grad = ctx.createLinearGradient(0, beamY - h * 0.08, 0, beamY + h * 0.08);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, `rgba(210,255,245,${(0.08 * amt).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, beamY - h * 0.08, w, h * 0.16);
        ctx.restore();
        break;
      }

      case 'motion_blur': {
        sctx.clearRect(0, 0, w, h);
        sctx.drawImage(ctx.canvas, 0, 0);

        const dirRad = pNorm * Math.PI;
        const speedEnv = 0.35 + 0.65 * Math.abs(Math.cos(q));
        const maxDist = Math.max(3, w * 0.032 * amt * speedEnv);
        const taps = 6;

        ctx.save();
        for (let i = 1; i <= taps; i++) {
          const frac = i / taps;
          const dx = Math.cos(dirRad) * maxDist * frac;
          const dy = Math.sin(dirRad) * maxDist * frac;
          ctx.globalAlpha = (0.28 / taps) * (1 - frac * 0.4) * (1 + amt);
          ctx.drawImage(scanvas, dx, dy);
          ctx.drawImage(scanvas, -dx, -dy);
        }
        ctx.restore();
        break;
      }

      case 'moire': {
        const rings = Math.round(18 + pNorm * 34);
        const cx = w / 2;
        const cy = h / 2;
        const maxR = Math.hypot(w, h) * 0.65;
        const offX = Math.cos(q) * w * 0.07;
        const offY = Math.sin(q) * h * 0.07;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.22 * amt).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, h / 420);

        for (let i = 1; i <= rings; i++) {
          const r = (i / rings) * maxR;
          ctx.beginPath();
          ctx.arc(cx - offX, cy - offY, r, 0, TAU);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx + offX, cy + offY, r, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }

      case 'liquid_morph':
      case 'water_ripple':
      case 'kaleidoscope': {
        const srcImg = ctx.getImageData(0, 0, w, h);
        const dstImg = sctx.createImageData(w, h);
        const src32 = new Uint32Array(srcImg.data.buffer);
        const dst32 = new Uint32Array(dstImg.data.buffer);

        if (layer.type === 'liquid_morph') {
          const amp = Math.min(w, h) * 0.032 * amt;
          const freq = (2.5 + pNorm * 5.5) * TAU;
          const invW = 1 / w;
          const invH = 1 / h;
          for (let y = 0; y < h; y++) {
            const ny = y * invH;
            const row = y * w;
            const sinY = Math.sin(ny * freq + q);
            const cosY = Math.cos(ny * freq * 0.7 - q);
            for (let x = 0; x < w; x++) {
              const nx = x * invW;
              const dx = Math.sin(nx * freq * 0.8 + ny * freq * 0.6 + q) * amp + cosY * amp * 0.45;
              const dy = Math.cos(nx * freq * 0.6 - ny * freq * 0.9 - q) * amp + sinY * amp * 0.45;
              let sx = (x + dx) | 0;
              let sy = (y + dy) | 0;
              if (sx < 0) sx = 0;
              else if (sx >= w) sx = w - 1;
              if (sy < 0) sy = 0;
              else if (sy >= h) sy = h - 1;
              dst32[row + x] = src32[sy * w + sx];
            }
          }
        } else if (layer.type === 'water_ripple') {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const amp = Math.min(w, h) * 0.025 * amt;
          const freq = (8 + pNorm * 18) / Math.min(w, h);
          for (let y = 0; y < h; y++) {
            const dy0 = y - cy;
            const row = y * w;
            for (let x = 0; x < w; x++) {
              const dx0 = x - cx;
              const dist = Math.sqrt(dx0 * dx0 + dy0 * dy0) + 1e-4;
              const wave = Math.sin(dist * freq * TAU - q) * amp / (1 + dist * 0.002);
              let sx = (x + (dx0 / dist) * wave) | 0;
              let sy = (y + (dy0 / dist) * wave) | 0;
              if (sx < 0) sx = 0;
              else if (sx >= w) sx = w - 1;
              if (sy < 0) sy = 0;
              else if (sy >= h) sy = h - 1;
              dst32[row + x] = src32[sy * w + sx];
            }
          }
        } else {
          // Kaleidoscope polar mirror symmetry
          const segments = Math.max(4, Math.round(4 + pNorm * 8) * 2);
          const segAngle = TAU / segments;
          const cx = w * 0.5;
          const cy = h * 0.5;
          const rotOffset = q * 0.5;
          for (let y = 0; y < h; y++) {
            const dy0 = y - cy;
            const row = y * w;
            for (let x = 0; x < w; x++) {
              const dx0 = x - cx;
              const r = Math.sqrt(dx0 * dx0 + dy0 * dy0);
              let a = Math.atan2(dy0, dx0) + rotOffset;
              a = ((a % segAngle) + segAngle) % segAngle;
              if (a > segAngle * 0.5) a = segAngle - a;
              a += rotOffset * 0.5;
              let sx = (cx + Math.cos(a) * r) | 0;
              let sy = (cy + Math.sin(a) * r) | 0;
              if (sx < 0) sx = 0;
              else if (sx >= w) sx = w - 1;
              if (sy < 0) sy = 0;
              else if (sy >= h) sy = h - 1;
              dst32[row + x] = src32[sy * w + sx];
            }
          }
        }

        if (amt >= 0.96 || layer.type !== 'kaleidoscope') {
          ctx.putImageData(dstImg, 0, 0);
        } else {
          sctx.putImageData(dstImg, 0, 0);
          ctx.save();
          ctx.globalAlpha = amt;
          ctx.drawImage(scanvas, 0, 0);
          ctx.restore();
        }
        break;
      }

      default:
        break;
    }
  }
}
