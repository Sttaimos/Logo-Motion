/**
 * Pure Text Masking & Clipping Mask model, validation, and periodic motion math.
 * Kept DOM-free so all transformations and loop seam continuity are unit-tested in Node.
 */

export type TextMaskSource = 'none' | 'custom' | 'bg_image' | 'backdrop' | 'gradient_flow';
export type TextMaskMode = 'inside' | 'knockout';
export type TextMaskFit = 'cover' | 'contain';

export const VALID_TEXT_MASK_SOURCES = new Set<string>([
  'none',
  'custom',
  'bg_image',
  'backdrop',
  'gradient_flow',
]);

export const VALID_TEXT_MASK_MODES = new Set<string>(['inside', 'knockout']);
export const VALID_TEXT_MASK_FITS = new Set<string>(['cover', 'contain']);

export const TEXT_MASK_SOURCE_OPTIONS: {
  id: TextMaskSource;
  label: string;
  description: string;
}[] = [
  {
    id: 'none',
    label: 'Desactivada',
    description: 'Relleno normal del texto o logotipo sin recorte.',
  },
  {
    id: 'custom',
    label: 'Imagen propia',
    description: 'Recorta una fotografía o textura dedicada dentro de las letras.',
  },
  {
    id: 'bg_image',
    label: 'Foto de fondo',
    description: 'Reutiliza tu imagen de fondo recortada con encuadre independiente.',
  },
  {
    id: 'backdrop',
    label: 'Ventana al fondo',
    description: 'Deja ver el fondo animado (shader, tornasol o foto) a través del texto.',
  },
  {
    id: 'gradient_flow',
    label: 'Flujo cromático',
    description: 'Degradado editorial animado en bucle dentro de la tipografía.',
  },
];

export const TEXT_MASK_MODE_OPTIONS: { id: TextMaskMode; label: string }[] = [
  { id: 'inside', label: 'Dentro del texto' },
  { id: 'knockout', label: 'Calado / Ventana' },
];

export interface TextMaskTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  rotationRad: number;
}

export interface TextMaskTransformInput {
  text_mask_x: number;
  text_mask_y: number;
  text_mask_scale: number;
  text_mask_rotation: number;
  text_mask_motion: number;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * Normalizes phase into [0, 1) with exact periodic boundary at 0 and 1.
 */
function normalizePhase(rawPhase: number): number {
  let p = ((rawPhase % 1) + 1) % 1;
  if (Math.abs(p) < 1e-12 || Math.abs(p - 1) < 1e-12) {
    p = 0;
  }
  return p;
}

/**
 * Deterministic periodic parallax & Ken Burns transform for media clipped inside text.
 * Guarantees exact seam continuity: phase=0 and phase=1 evaluate identically.
 */
export function computeTextMaskTransform(
  rawPhase: number,
  stageW: number,
  stageH: number,
  cfg: TextMaskTransformInput
): TextMaskTransform {
  const p = normalizePhase(rawPhase);
  const angle = Math.PI * 2 * p;
  const m = clamp(cfg.text_mask_motion, 0, 100) / 100;

  const driftZoom = 1 + m * 0.1 * (0.5 - 0.5 * Math.cos(angle));
  const driftX = m * stageW * 0.045 * Math.sin(angle);
  const driftY = m * stageH * 0.032 * Math.sin(angle * 2) * 0.5;
  const driftRot = m * 0.035 * Math.sin(angle);

  const userX = ((clamp(cfg.text_mask_x, 0, 100) - 50) / 50) * stageW * 0.4;
  const userY = ((clamp(cfg.text_mask_y, 0, 100) - 50) / 50) * stageH * 0.4;
  const userScale = clamp(cfg.text_mask_scale, 50, 250) / 100;
  const userRot = (clamp(cfg.text_mask_rotation, -180, 180) * Math.PI) / 180;

  return {
    offsetX: userX + driftX,
    offsetY: userY + driftY,
    scale: userScale * driftZoom,
    rotationRad: userRot + driftRot,
  };
}

export interface GradientFlowVector {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  shift: number;
}

/**
 * Computes periodic flowing linear gradient endpoints for zero-upload chromatic text masking.
 */
export function computeMaskGradientVector(
  rawPhase: number,
  stageW: number,
  stageH: number,
  rotationDeg: number,
  motion: number,
  scalePct = 100
): GradientFlowVector {
  const p = normalizePhase(rawPhase);
  const m = clamp(motion, 0, 100) / 100;
  const baseRad = (clamp(rotationDeg, -180, 180) * Math.PI) / 180;
  const angle = baseRad + Math.sin(Math.PI * 2 * p) * 0.45 * m;
  const span = (Math.hypot(stageW, stageH) * 0.55) / (clamp(scalePct, 50, 250) / 100);
  const shift = 0.5 + 0.35 * Math.sin(Math.PI * 2 * p) * m;

  const cx = stageW * 0.5;
  const cy = stageH * 0.5;
  const dx = Math.cos(angle) * span;
  const dy = Math.sin(angle) * span;

  return {
    x0: cx - dx,
    y0: cy - dy,
    x1: cx + dx,
    y1: cy + dy,
    shift,
  };
}

export function isTextMaskActive(cfg: {
  text_mask_source: TextMaskSource;
  text_mask_opacity: number;
}): boolean {
  return cfg.text_mask_source !== 'none' && cfg.text_mask_opacity > 0;
}

export function hasClippedImageLayers(
  layers: { visible: boolean; z: string; opacity: number }[] | undefined
): boolean {
  if (!layers || layers.length === 0) return false;
  return layers.some((l) => l.visible && l.z === 'clip_text' && l.opacity > 0);
}
