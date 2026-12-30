/**
 * Pure editorial media layers, custom background photo kinematics,
 * and adaptive lightweight preview planner (Phase 7).
 * Kept DOM-free so all logic is deterministic and unit-tested in Node.
 */

export type BgImageFit = 'cover' | 'contain';
export type ImageBlendMode = 'source-over' | 'screen' | 'multiply' | 'overlay' | 'difference';
export type ImageMaskShape = 'none' | 'rounded' | 'circle' | 'arch';
export type PreviewQuality = 'auto' | 'light' | 'full';

export const MAX_IMAGE_LAYERS = 6;

export const VALID_BG_IMAGE_FITS = new Set<string>(['cover', 'contain']);
export const VALID_IMAGE_BLENDS = new Set<string>([
  'source-over',
  'screen',
  'multiply',
  'overlay',
  'difference',
]);
export const VALID_IMAGE_MASKS = new Set<string>(['none', 'rounded', 'circle', 'arch']);
export const VALID_PREVIEW_QUALITIES = new Set<string>(['auto', 'light', 'full']);

export const IMAGE_BLEND_OPTIONS: { id: ImageBlendMode; label: string }[] = [
  { id: 'source-over', label: 'Normal' },
  { id: 'screen', label: 'Trama (Luz)' },
  { id: 'multiply', label: 'Multiplicar' },
  { id: 'overlay', label: 'Superponer' },
  { id: 'difference', label: 'Diferencia' },
];

export const IMAGE_MASK_OPTIONS: { id: ImageMaskShape; label: string }[] = [
  { id: 'none', label: 'Rectángulo' },
  { id: 'rounded', label: 'Editorial' },
  { id: 'circle', label: 'Círculo' },
  { id: 'arch', label: 'Arco' },
];

export const PREVIEW_QUALITY_OPTIONS: { id: PreviewQuality; label: string; title: string }[] = [
  { id: 'auto', label: 'Auto', title: 'Ajusta la vista previa automáticamente para máxima fluidez' },
  { id: 'light', label: 'Ligera', title: 'Vista previa ultraligera para editar sin tirones' },
  { id: 'full', label: 'Fiel', title: 'Vista previa de alta nitidez (la exportación siempre es 100%)' },
];

export type ImageLayerZ = 'back' | 'clip_text' | 'front';

export interface ImageLayer {
  id: string;
  name: string;
  visible: boolean;
  x: number; // 5..95 (% of stage width)
  y: number; // 5..95 (% of stage height)
  scale: number; // 8..140 (% of stage min dimension)
  rotation: number; // -180..180 degrees
  opacity: number; // 0..100
  blend: ImageBlendMode;
  mask: ImageMaskShape;
  z: ImageLayerZ;
  motion: number; // 0..100 subtle periodic drift/breathing
}

let imgSeq = 1;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeImageZ(z: unknown, fallback: ImageLayerZ = 'front'): ImageLayerZ {
  if (z === 'back' || z === 'clip_text' || z === 'front') return z;
  return fallback;
}

export function createImageLayer(
  name: string,
  overrides?: Partial<Omit<ImageLayer, 'id'>>
): ImageLayer {
  imgSeq += 1;
  const cleanName = (name || 'Imagen').trim().slice(0, 48) || 'Imagen';
  return {
    id: `img_${Date.now().toString(36)}_${imgSeq}`,
    name: cleanName,
    visible: overrides?.visible ?? true,
    x: clamp(overrides?.x ?? 50, 5, 95),
    y: clamp(overrides?.y ?? 50, 5, 95),
    scale: clamp(overrides?.scale ?? 42, 8, 140),
    rotation: clamp(overrides?.rotation ?? 0, -180, 180),
    opacity: clamp(overrides?.opacity ?? 100, 0, 100),
    blend:
      overrides?.blend && VALID_IMAGE_BLENDS.has(overrides.blend)
        ? overrides.blend
        : 'source-over',
    mask:
      overrides?.mask && VALID_IMAGE_MASKS.has(overrides.mask)
        ? overrides.mask
        : 'none',
    z: normalizeImageZ(overrides?.z, 'front'),
    motion: clamp(overrides?.motion ?? 12, 0, 100),
  };
}

export function addImageLayer(
  layers: ImageLayer[],
  layer: ImageLayer
): ImageLayer[] {
  if (layers.length >= MAX_IMAGE_LAYERS) return layers;
  return [...layers, layer];
}

export function updateImageLayer(
  layers: ImageLayer[],
  id: string,
  patch: Partial<Omit<ImageLayer, 'id'>>
): ImageLayer[] {
  return layers.map((l) => {
    if (l.id !== id) return l;
    return {
      ...l,
      ...patch,
      x: patch.x !== undefined ? clamp(patch.x, 5, 95) : l.x,
      y: patch.y !== undefined ? clamp(patch.y, 5, 95) : l.y,
      scale: patch.scale !== undefined ? clamp(patch.scale, 8, 140) : l.scale,
      rotation: patch.rotation !== undefined ? clamp(patch.rotation, -180, 180) : l.rotation,
      opacity: patch.opacity !== undefined ? clamp(patch.opacity, 0, 100) : l.opacity,
      motion: patch.motion !== undefined ? clamp(patch.motion, 0, 100) : l.motion,
      blend:
        patch.blend !== undefined && VALID_IMAGE_BLENDS.has(patch.blend)
          ? patch.blend
          : l.blend,
      mask:
        patch.mask !== undefined && VALID_IMAGE_MASKS.has(patch.mask)
          ? patch.mask
          : l.mask,
      z: patch.z !== undefined ? normalizeImageZ(patch.z, l.z) : l.z,
    };
  });
}

export function removeImageLayer(layers: ImageLayer[], id: string): ImageLayer[] {
  return layers.filter((l) => l.id !== id);
}

export function duplicateImageLayer(
  layers: ImageLayer[],
  id: string
): { layers: ImageLayer[]; createdId: string | null } {
  if (layers.length >= MAX_IMAGE_LAYERS) return { layers, createdId: null };
  const src = layers.find((l) => l.id === id);
  if (!src) return { layers, createdId: null };
  const copy = createImageLayer(`${src.name} copia`, {
    ...src,
    x: clamp(src.x + 4, 5, 95),
    y: clamp(src.y + 4, 5, 95),
  });
  return { layers: [...layers, copy], createdId: copy.id };
}

export function reorderImageLayer(
  layers: ImageLayer[],
  id: string,
  direction: -1 | 1
): ImageLayer[] {
  const idx = layers.findIndex((l) => l.id === id);
  if (idx === -1) return layers;
  const target = idx + direction;
  if (target < 0 || target >= layers.length) return layers;
  const next = [...layers];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  return next;
}

export function normalizeImageLayers(raw: unknown): ImageLayer[] {
  if (!Array.isArray(raw)) return [];
  const out: ImageLayer[] = [];
  for (let i = 0; i < Math.min(raw.length, MAX_IMAGE_LAYERS); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id =
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.trim().slice(0, 48)
        : `img_${i + 1}`;
    const name =
      typeof obj.name === 'string' && obj.name.trim().length > 0
        ? obj.name.trim().slice(0, 48)
        : `Imagen ${i + 1}`;
    const num = (v: unknown, fb: number, min: number, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? clamp(n, min, max) : fb;
    };
    out.push({
      id,
      name,
      visible: obj.visible !== false,
      x: Math.round(num(obj.x, 50, 5, 95) * 10) / 10,
      y: Math.round(num(obj.y, 50, 5, 95) * 10) / 10,
      scale: Math.round(num(obj.scale, 42, 8, 140)),
      rotation: Math.round(num(obj.rotation, 0, -180, 180)),
      opacity: Math.round(num(obj.opacity, 100, 0, 100)),
      blend: VALID_IMAGE_BLENDS.has(String(obj.blend ?? ''))
        ? (String(obj.blend) as ImageBlendMode)
        : 'source-over',
      mask: VALID_IMAGE_MASKS.has(String(obj.mask ?? ''))
        ? (String(obj.mask) as ImageMaskShape)
        : 'none',
      z: normalizeImageZ(obj.z, 'front'),
      motion: Math.round(num(obj.motion, 12, 0, 100)),
    });
  }
  return out;
}

export interface BgImageTransform {
  offsetX: number; // px offset from stage center
  offsetY: number; // px offset from stage center
  scale: number; // final multiplier on base fitted size
  rotationRad: number;
}

/**
 * Deterministic periodic Ken Burns motion for custom background photo.
 * Exact seam continuity: phase=0 and phase=1 evaluate identically.
 */
export function computeBgImageTransform(
  phase: number,
  stageW: number,
  stageH: number,
  cfg: {
    bg_image_x: number;
    bg_image_y: number;
    bg_image_scale: number;
    bg_image_rotation: number;
    bg_image_motion: number;
  }
): BgImageTransform {
  const angle = Math.PI * 2 * phase;
  const m = clamp(cfg.bg_image_motion, 0, 100) / 100;

  // Periodic figure-8 pan + gentle breathing zoom
  const kenZoom = 1 + m * 0.08 * (0.5 - 0.5 * Math.cos(angle));
  const kenPanX = m * stageW * 0.028 * Math.sin(angle);
  const kenPanY = m * stageH * 0.02 * Math.sin(angle * 2) * 0.5;
  const kenRot = m * 0.022 * Math.sin(angle);

  const userX = ((clamp(cfg.bg_image_x, 0, 100) - 50) / 50) * stageW * 0.35;
  const userY = ((clamp(cfg.bg_image_y, 0, 100) - 50) / 50) * stageH * 0.35;
  const userScale = clamp(cfg.bg_image_scale, 50, 220) / 100;
  const userRot = (clamp(cfg.bg_image_rotation, -180, 180) * Math.PI) / 180;

  return {
    offsetX: userX + kenPanX,
    offsetY: userY + kenPanY,
    scale: userScale * kenZoom,
    rotationRad: userRot + kenRot,
  };
}

export interface ImageLayerMotionDelta {
  dx: number;
  dy: number;
  scaleMult: number;
  rotDeltaRad: number;
}

/**
 * Deterministic periodic floating motion for manipulable image layers.
 */
export function computeImageLayerMotion(
  phase: number,
  stageW: number,
  stageH: number,
  motion: number,
  index: number
): ImageLayerMotionDelta {
  const m = clamp(motion, 0, 100) / 100;
  if (m <= 0.001) {
    return { dx: 0, dy: 0, scaleMult: 1, rotDeltaRad: 0 };
  }
  const offset = index * 1.15;
  const angle = Math.PI * 2 * phase + offset;
  return {
    dx: Math.sin(angle) * stageW * 0.012 * m,
    dy: Math.cos(angle) * stageH * 0.016 * m,
    scaleMult: 1 + Math.sin(angle) * 0.025 * m,
    rotDeltaRad: Math.sin(angle) * 0.03 * m,
  };
}

export interface AdaptivePreviewPlan {
  width: number;
  height: number;
  targetFps: number;
  complexityScore: number;
}

/**
 * Computes lightweight preview dimensions & FPS pacing while keeping
 * full export resolution untouched.
 */
export function computeAdaptivePreviewPlan(params: {
  stageW: number;
  stageH: number;
  fps: number;
  quality: PreviewQuality;
  activeEffects: number;
  is3D: boolean;
  isShaderBg: boolean;
  hasCinemaPost: boolean;
  hasBgImage: boolean;
  imageLayerCount: number;
}): AdaptivePreviewPlan {
  const {
    stageW,
    stageH,
    fps,
    quality,
    activeEffects,
    is3D,
    isShaderBg,
    hasCinemaPost,
    hasBgImage,
    imageLayerCount,
  } = params;

  const complexityScore =
    activeEffects * 1.0 +
    (is3D ? 3.5 : 0) +
    (isShaderBg ? 2.5 : 0) +
    (hasCinemaPost ? 2.0 : 0) +
    (hasBgImage ? 1.0 : 0) +
    imageLayerCount * 0.6;

  let maxDim = 960;
  let targetFps = clamp(Math.round(fps), 10, 60);

  if (quality === 'light') {
    maxDim = complexityScore >= 6 ? 600 : 680;
    targetFps = Math.min(targetFps, 24);
  } else if (quality === 'full') {
    maxDim = 1280;
    targetFps = Math.min(targetFps, 60);
  } else {
    // Auto adaptive budget: smooth editorial editing even with 12 effects + 3D + GPU shaders
    if (complexityScore >= 10) {
      maxDim = 700;
      targetFps = Math.min(targetFps, 24);
    } else if (complexityScore >= 6) {
      maxDim = 800;
      targetFps = Math.min(targetFps, 30);
    } else if (complexityScore >= 3) {
      maxDim = 900;
      targetFps = Math.min(targetFps, 30);
    } else {
      maxDim = 960;
    }
  }

  const ratio = Math.min(1, maxDim / Math.max(1, Math.max(stageW, stageH)));
  const width = Math.max(160, Math.round((stageW * ratio) / 2) * 2);
  const height = Math.max(160, Math.round((stageH * ratio) / 2) * 2);

  return { width, height, targetFps, complexityScore: Math.round(complexityScore * 10) / 10 };
}
