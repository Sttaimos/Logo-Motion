/**
 * Pure Typographic Art & Calligram engine (OBJ-06).
 * Generates deterministic vector silhouettes (guitar, vinyl, heart, star, skull,
 * crown, lightning, diamond, circle, wave ribbon) and renders user words into
 * horizontal calligram fills, perimeter contours, or concentric rings.
 */

export type TypoShape =
  | 'none'
  | 'circle'
  | 'heart'
  | 'star'
  | 'guitar'
  | 'vinyl'
  | 'lightning'
  | 'crown'
  | 'wave_ribbon'
  | 'diamond'
  | 'skull';

export type TypoFillMode = 'fill' | 'contour' | 'rings';

export interface TypoShapeDefinition {
  id: TypoShape;
  label: string;
  category: 'none' | 'music' | 'symbol' | 'geometry';
  aspect: number; // width / height ratio of the canonical silhouette
}

export const TYPO_SHAPES: TypoShapeDefinition[] = [
  { id: 'none', label: 'Texto clásico', category: 'none', aspect: 1.6 },
  { id: 'guitar', label: 'Guitarra', category: 'music', aspect: 0.72 },
  { id: 'vinyl', label: 'Vinilo', category: 'music', aspect: 1.0 },
  { id: 'heart', label: 'Corazón', category: 'symbol', aspect: 1.08 },
  { id: 'star', label: 'Estrella', category: 'symbol', aspect: 1.05 },
  { id: 'lightning', label: 'Rayo', category: 'symbol', aspect: 0.72 },
  { id: 'crown', label: 'Corona', category: 'symbol', aspect: 1.35 },
  { id: 'skull', label: 'Calavera', category: 'symbol', aspect: 0.88 },
  { id: 'circle', label: 'Círculo', category: 'geometry', aspect: 1.0 },
  { id: 'diamond', label: 'Diamante', category: 'geometry', aspect: 0.92 },
  { id: 'wave_ribbon', label: 'Arco monumental', category: 'geometry', aspect: 1.65 },
];

export const VALID_TYPO_SHAPES = new Set<string>(TYPO_SHAPES.map((s) => s.id));
export const VALID_TYPO_FILL_MODES: readonly TypoFillMode[] = ['fill', 'contour', 'rings'];

export interface Point2D {
  x: number;
  y: number;
}

export interface HorizontalSpan {
  x0: number;
  x1: number;
}

/**
 * Compute canonical normalized outline points in [-1, 1] x [-1, 1]
 * for any TypoShape. Used for both mask rasterization and contour path typesetting.
 */
export function getShapeContourPoints(shape: Exclude<TypoShape, 'none'>, samples = 140): Point2D[] {
  const pts: Point2D[] = [];
  const TAU = Math.PI * 2;

  switch (shape) {
    case 'circle':
    case 'vinyl': {
      for (let i = 0; i < samples; i++) {
        const a = (i / samples) * TAU - Math.PI / 2;
        pts.push({ x: Math.cos(a) * 0.94, y: Math.sin(a) * 0.94 });
      }
      return pts;
    }

    case 'heart': {
      for (let i = 0; i < samples; i++) {
        const t = (i / samples) * TAU;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        pts.push({ x: x / 17.2, y: (y + 1.5) / 16.5 });
      }
      return pts;
    }

    case 'star': {
      const spikes = 5;
      const outer = 0.95;
      const inner = 0.42;
      const vertices: Point2D[] = [];
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i / (spikes * 2)) * TAU - Math.PI / 2;
        vertices.push({ x: Math.cos(a) * r, y: Math.sin(a) * r + 0.05 });
      }
      return resamplePolygon(vertices, samples);
    }

    case 'diamond': {
      const vertices: Point2D[] = [
        { x: 0, y: -0.94 },
        { x: 0.9, y: -0.15 },
        { x: 0.56, y: -0.94 },
        { x: 0, y: -0.94 },
      ];
      // Classic faceted gem silhouette
      void vertices;
      const gem: Point2D[] = [
        { x: -0.52, y: -0.82 },
        { x: 0.52, y: -0.82 },
        { x: 0.94, y: -0.22 },
        { x: 0, y: 0.94 },
        { x: -0.94, y: -0.22 },
      ];
      return resamplePolygon(gem, samples);
    }

    case 'lightning': {
      const bolt: Point2D[] = [
        { x: 0.14, y: -0.96 },
        { x: 0.66, y: -0.96 },
        { x: 0.16, y: -0.12 },
        { x: 0.68, y: -0.12 },
        { x: -0.34, y: 0.96 },
        { x: -0.12, y: 0.1 },
        { x: -0.66, y: 0.1 },
      ];
      return resamplePolygon(bolt, samples);
    }

    case 'crown': {
      const crown: Point2D[] = [
        { x: -0.9, y: 0.72 },
        { x: -0.96, y: -0.52 },
        { x: -0.46, y: 0.05 },
        { x: 0, y: -0.82 },
        { x: 0.46, y: 0.05 },
        { x: 0.96, y: -0.52 },
        { x: 0.9, y: 0.72 },
      ];
      return resamplePolygon(crown, samples);
    }

    case 'wave_ribbon': {
      // Thick arched monumental banner
      const top: Point2D[] = [];
      const bot: Point2D[] = [];
      const half = Math.max(20, Math.floor(samples / 2));
      for (let i = 0; i <= half; i++) {
        const u = i / half; // 0..1
        const x = -0.95 + u * 1.9;
        const arch = -Math.sin(u * Math.PI) * 0.48 + Math.sin(u * TAU) * 0.08;
        top.push({ x, y: arch - 0.3 });
        bot.unshift({ x, y: arch + 0.44 });
      }
      return resamplePolygon([...top, ...bot], samples);
    }

    case 'guitar': {
      // Iconic symmetrical acoustic/electric stage guitar silhouette (headstock + neck + double bout body)
      const rightSide: Point2D[] = [
        { x: 0.18, y: -0.96 }, // headstock top-right
        { x: 0.22, y: -0.74 }, // headstock bottom-right
        { x: 0.11, y: -0.68 }, // neck top-right
        { x: 0.13, y: -0.14 }, // neck heel
        { x: 0.56, y: -0.18 }, // upper bout outer-top
        { x: 0.68, y: 0.02 },  // upper bout widest
        { x: 0.42, y: 0.22 },  // waist indent
        { x: 0.84, y: 0.46 },  // lower bout upper-wide
        { x: 0.82, y: 0.76 },  // lower bout bottom-wide
        { x: 0.46, y: 0.95 },  // bottom curve
        { x: 0, y: 0.97 },     // bottom center
      ];
      const leftSide = rightSide
        .slice(0, -1)
        .reverse()
        .map((p) => ({ x: -p.x, y: p.y }));
      const full: Point2D[] = [{ x: 0, y: -0.97 }, ...rightSide, ...leftSide];
      return smoothClosedLoop(resamplePolygon(full, samples), 2);
    }

    case 'skull': {
      // Bold rock/metal skull silhouette (cranium + cheekbones + jaw)
      const rightHalf: Point2D[] = [
        { x: 0, y: -0.95 },
        { x: 0.52, y: -0.88 },
        { x: 0.86, y: -0.52 },
        { x: 0.92, y: -0.08 },
        { x: 0.76, y: 0.24 },
        { x: 0.56, y: 0.42 },
        { x: 0.52, y: 0.82 },
        { x: 0.34, y: 0.95 },
        { x: 0, y: 0.95 },
      ];
      const leftHalf = rightHalf
        .slice(1, -1)
        .reverse()
        .map((p) => ({ x: -p.x, y: p.y }));
      return smoothClosedLoop(resamplePolygon([...rightHalf, ...leftHalf], samples), 2);
    }
  }
}

/**
 * Resample a closed polygon into evenly spaced points along its perimeter.
 */
export function resamplePolygon(vertices: Point2D[], count: number): Point2D[] {
  if (vertices.length < 3 || count < 3) return vertices;
  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segLens.push(len);
    totalLen += len;
  }
  if (totalLen <= 1e-6) return vertices;

  const out: Point2D[] = [];
  const step = totalLen / count;
  let segIdx = 0;
  let segStartDist = 0;

  for (let i = 0; i < count; i++) {
    const targetDist = i * step;
    while (segIdx < segLens.length - 1 && segStartDist + segLens[segIdx] < targetDist) {
      segStartDist += segLens[segIdx];
      segIdx++;
    }
    const a = vertices[segIdx];
    const b = vertices[(segIdx + 1) % vertices.length];
    const segLen = Math.max(1e-6, segLens[segIdx]);
    const t = Math.max(0, Math.min(1, (targetDist - segStartDist) / segLen));
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
  }
  return out;
}

function smoothClosedLoop(pts: Point2D[], iterations: number): Point2D[] {
  let cur = pts;
  const n = cur.length;
  for (let it = 0; it < iterations; it++) {
    const next: Point2D[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = cur[(i - 1 + n) % n];
      const curr = cur[i];
      const after = cur[(i + 1) % n];
      next[i] = {
        x: prev.x * 0.25 + curr.x * 0.5 + after.x * 0.25,
        y: prev.y * 0.25 + curr.y * 0.5 + after.y * 0.25,
      };
    }
    cur = next;
  }
  return cur;
}

/**
 * Extract contiguous horizontal filled spans from an alpha mask row.
 * Pure & unit-testable: ignores tiny sub-threshold slivers.
 */
export function extractRowSpans(
  alphaData: Uint8ClampedArray,
  width: number,
  y: number,
  minSpanPx = 12
): HorizontalSpan[] {
  const spans: HorizontalSpan[] = [];
  const rowOffset = y * width * 4;
  let inSpan = false;
  let startX = 0;

  for (let x = 0; x < width; x++) {
    const filled = alphaData[rowOffset + x * 4 + 3] > 128;
    if (filled && !inSpan) {
      inSpan = true;
      startX = x;
    } else if (!filled && inSpan) {
      inSpan = false;
      if (x - startX >= minSpanPx) {
        spans.push({ x0: startX, x1: x });
      }
    }
  }
  if (inSpan && width - startX >= minSpanPx) {
    spans.push({ x0: startX, x1: width });
  }
  return spans;
}

/**
 * Build a clean continuous repeating token stream from multiline user input.
 */
export function buildCalligramPhrase(rawText: string, textCase: 'none' | 'upper' | 'lower'): string {
  const collapsed = rawText
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');
  const base = collapsed || 'STAGE';
  if (textCase === 'upper') return base.toUpperCase();
  if (textCase === 'lower') return base.toLowerCase();
  return base;
}

function drawSilhouetteMask(
  ctx: CanvasRenderingContext2D,
  shape: Exclude<TypoShape, 'none'>,
  w: number,
  h: number
): Point2D[] {
  const pts = getShapeContourPoints(shape, 180);
  const cx = w / 2;
  const cy = h / 2;
  const rx = w * 0.46;
  const ry = h * 0.46;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const px = cx + pts[i].x * rx;
    const py = cy + pts[i].y * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Inner cutout details for recognizable silhouettes
  ctx.globalCompositeOperation = 'destination-out';
  if (shape === 'vinyl') {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(rx, ry) * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'guitar') {
    // Soundhole on body
    ctx.beginPath();
    ctx.arc(cx, cy + ry * 0.3, Math.min(rx, ry) * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'skull') {
    // Eye sockets & nasal cavity
    const eyeR = Math.min(rx, ry) * 0.17;
    ctx.beginPath();
    ctx.arc(cx - rx * 0.31, cy - ry * 0.08, eyeR, 0, Math.PI * 2);
    ctx.arc(cx + rx * 0.31, cy - ry * 0.08, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy + ry * 0.14);
    ctx.lineTo(cx - rx * 0.11, cy + ry * 0.36);
    ctx.lineTo(cx + rx * 0.11, cy + ry * 0.36);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return pts.map((p) => ({ x: cx + p.x * rx, y: cy + p.y * ry }));
}

function drawTextAlongClosedLoop(
  ctx: CanvasRenderingContext2D,
  loopPts: Point2D[],
  phrase: string,
  fontSize: number,
  fontSpec: string,
  trackingPx: number
): void {
  if (loopPts.length < 3) return;
  ctx.save();
  ctx.font = fontSpec;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Compute cumulative arc length
  const cumLen: number[] = [0];
  let totalLen = 0;
  for (let i = 0; i < loopPts.length; i++) {
    const a = loopPts[i];
    const b = loopPts[(i + 1) % loopPts.length];
    totalLen += Math.hypot(b.x - a.x, b.y - a.y);
    cumLen.push(totalLen);
  }
  if (totalLen < fontSize * 2) {
    ctx.restore();
    return;
  }

  const stream = `${phrase} · `;
  const sampleAt = (dist: number): { x: number; y: number; angle: number } => {
    const d = ((dist % totalLen) + totalLen) % totalLen;
    let lo = 0;
    let hi = loopPts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cumLen[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    const a = loopPts[lo];
    const b = loopPts[(lo + 1) % loopPts.length];
    const segLen = Math.max(1e-5, cumLen[lo + 1] - cumLen[lo]);
    const t = (d - cumLen[lo]) / segLen;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  };

  let cursor = 0;
  let charIdx = 0;
  const maxChars = 480;
  while (cursor < totalLen - fontSize * 0.4 && charIdx < maxChars) {
    const ch = stream[charIdx % stream.length];
    const chW = Math.max(fontSize * 0.32, ctx.measureText(ch).width) + trackingPx;
    const pos = sampleAt(cursor + chW * 0.5);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(pos.angle);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    cursor += chW;
    charIdx++;
  }
  ctx.restore();
}

export interface TypoArtRenderOptions {
  text: string;
  shape: Exclude<TypoShape, 'none'>;
  fillMode: TypoFillMode;
  density: number; // 10..100
  showOutline: boolean;
  fontFamily: string;
  fontWeight: number;
  textCase: 'none' | 'upper' | 'lower';
  textSlant: number; // -20..20 deg
  tracking: number;
  stageW: number;
  stageH: number;
  scale: number; // 10..95
}

/**
 * Render the complete Typographic Art silhouette mask canvas.
 * Returned white-on-transparent mask integrates natively with MotionRenderer's
 * outline-to-solid, glow, depth, Effect Stack, and MP4/GIF export pipeline.
 */
export function renderTypoArtMask(opts: TypoArtRenderOptions): HTMLCanvasElement {
  const def = TYPO_SHAPES.find((s) => s.id === opts.shape) ?? TYPO_SHAPES[1];
  const maxW = Math.max(64, Math.floor((opts.stageW * opts.scale) / 100));
  const maxH = Math.max(64, Math.floor((opts.stageH * opts.scale) / 100));

  let boxW = maxW;
  let boxH = Math.round(boxW / def.aspect);
  if (boxH > maxH) {
    boxH = maxH;
    boxW = Math.round(boxH * def.aspect);
  }
  boxW = Math.max(64, boxW);
  boxH = Math.max(64, boxH);

  // 1. Rasterize silhouette mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = boxW;
  maskCanvas.height = boxH;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true })!;
  const contourPts = drawSilhouetteMask(mctx, opts.shape, boxW, boxH);

  // 2. Output calligram canvas
  const out = document.createElement('canvas');
  out.width = boxW;
  out.height = boxH;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;

  const phrase = buildCalligramPhrase(opts.text, opts.textCase);
  const densityNorm = Math.max(0.1, Math.min(1, opts.density / 100));
  const slantTan = Math.tan((-opts.textSlant * Math.PI) / 180);

  if (opts.fillMode === 'fill') {
    const rowCount = Math.max(5, Math.round(6 + densityNorm * 16));
    const rowH = boxH / rowCount;
    const fontSize = Math.max(9, Math.round(rowH * 0.88));
    const fontSpec = `${opts.fontWeight} ${fontSize}px ${opts.fontFamily}`;
    const maskData = mctx.getImageData(0, 0, boxW, boxH).data;

    ctx.save();
    ctx.font = fontSpec;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const repeatStream = `${phrase}   `;
    const unitWidth = Math.max(12, ctx.measureText(repeatStream).width);

    for (let r = 0; r < rowCount; r++) {
      const yCenter = Math.min(boxH - 1, Math.max(0, Math.round((r + 0.5) * rowH)));
      const spans = extractRowSpans(maskData, boxW, yCenter, Math.max(10, fontSize * 0.65));

      for (const span of spans) {
        const spanW = span.x1 - span.x0;
        if (spanW < fontSize * 0.6) continue;

        ctx.save();
        ctx.beginPath();
        ctx.rect(span.x0, yCenter - rowH * 0.52, spanW, rowH * 1.04);
        ctx.clip();

        // Stagger word offset per row for organic typographic texture
        const offsetPx = ((r * 0.37) % 1) * unitWidth;
        if (Math.abs(slantTan) > 1e-4) {
          ctx.translate(span.x0, yCenter);
          ctx.transform(1, 0, slantTan, 1, 0, 0);
          ctx.translate(-span.x0, -yCenter);
        }

        // If a span is narrow, scale down slightly to keep full readable letters inside
        let drawX = span.x0 - offsetPx;
        while (drawX < span.x1 + unitWidth * 0.2) {
          ctx.fillText(repeatStream, drawX, yCenter);
          drawX += unitWidth;
        }
        ctx.restore();
      }
    }

    // Intersect strictly with silhouette mask for razor-clean edges
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.restore();
  } else if (opts.fillMode === 'contour') {
    const fontSize = Math.max(11, Math.round(Math.min(boxW, boxH) * (0.048 + (1 - densityNorm) * 0.055)));
    const fontSpec = `${opts.fontWeight} ${fontSize}px ${opts.fontFamily}`;
    const trackingPx = (opts.tracking * fontSize) / 140;
    drawTextAlongClosedLoop(ctx, contourPts, phrase, fontSize, fontSpec, trackingPx);
  } else {
    // 'rings': concentric text rings sculpting the figure inward
    const ringCount = Math.max(2, Math.round(2 + densityNorm * 5));
    const cx = boxW / 2;
    const cy = boxH / 2;
    for (let ring = 0; ring < ringCount; ring++) {
      const scaleF = 1 - (ring / ringCount) * 0.72;
      const fontSize = Math.max(9, Math.round(Math.min(boxW, boxH) * (0.068 - densityNorm * 0.028) * (0.65 + 0.35 * scaleF)));
      const fontSpec = `${opts.fontWeight} ${fontSize}px ${opts.fontFamily}`;
      const scaledPts = contourPts.map((p) => ({
        x: cx + (p.x - cx) * scaleF,
        y: cy + (p.y - cy) * scaleF,
      }));
      drawTextAlongClosedLoop(ctx, scaledPts, phrase, fontSize, fontSpec, (opts.tracking * fontSize) / 160);
    }
    // Keep inner cutouts crisp (vinyl center hole, skull eyes, guitar soundhole)
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.restore();
  }

  // Optional silhouette perimeter hairline so the object stays crystal clear
  if (opts.showOutline) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = Math.max(1.5, Math.min(boxW, boxH) * 0.008);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < contourPts.length; i++) {
      const p = contourPts[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  return out;
}
