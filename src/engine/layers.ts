/**
 * Pure multi-layer text composition model, validation, splitting, and magnetic snap guides (Phase 4).
 * Kept DOM-free so all layer transforms and snapping logic can be unit tested in Node.
 */
import type { BuiltinFont, StudioConfig, TextAlign, TextCase } from './config';

export const MAX_TEXT_LAYERS = 10;

export interface TextLayer {
  id: string;
  text: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  font: BuiltinFont;
  useCustomFont: boolean;
  weight: number;
  slant: number;
  tracking: number;
  lineGap: number;
  textAlign: TextAlign;
  textCase: TextCase;
  color: string;
  outlineColor: string;
  thickness: number;
  opacity: number;
  phaseOffset: number;
  visible: boolean;
}

export type LogoLayerOrder = 'front' | 'back';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_FONTS = new Set<string>([
  'bold',
  'condensed',
  'serif',
  'didone',
  'luxury',
  'mono',
  'wide',
  'retro',
  'brutalist',
  'cyber',
  'script',
  'pixel',
]);
const VALID_CASES = new Set<string>(['none', 'upper', 'lower']);
const VALID_ALIGNS = new Set<string>(['left', 'center', 'right']);

function sanitizeLayerText(raw: string): string {
  return raw
    .replace(/\r/g, '')
    .split('\n')
    .slice(0, 4)
    .join('\n')
    .slice(0, 100);
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function makeLayerId(index = 0): string {
  return `tl_${Date.now().toString(36)}_${index}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createTextLayer(
  overrides?: Partial<TextLayer>,
  index = 0
): TextLayer {
  return {
    id: overrides?.id && overrides.id.trim() ? overrides.id.trim().slice(0, 48) : makeLayerId(index),
    text: sanitizeLayerText(overrides?.text ?? 'PALABRA'),
    x: clamp(overrides?.x ?? 50, 5, 95),
    y: clamp(overrides?.y ?? 50, 5, 95),
    scale: clamp(overrides?.scale ?? 48, 8, 95),
    rotation: clamp(overrides?.rotation ?? 0, -180, 180),
    font: VALID_FONTS.has(String(overrides?.font)) ? (overrides!.font as BuiltinFont) : 'bold',
    useCustomFont: overrides?.useCustomFont === true,
    weight: Math.round(clamp(overrides?.weight ?? 700, 400, 900)),
    slant: Math.round(clamp(overrides?.slant ?? 0, -20, 20)),
    tracking: Math.round(clamp(overrides?.tracking ?? 0, -12, 40)),
    lineGap: Math.round(clamp(overrides?.lineGap ?? -8, -30, 60)),
    textAlign: VALID_ALIGNS.has(String(overrides?.textAlign))
      ? (overrides!.textAlign as TextAlign)
      : 'center',
    textCase: VALID_CASES.has(String(overrides?.textCase))
      ? (overrides!.textCase as TextCase)
      : 'none',
    color:
      typeof overrides?.color === 'string' && HEX_COLOR_RE.test(overrides.color)
        ? overrides.color.toLowerCase()
        : '#f4e8d5',
    outlineColor:
      typeof overrides?.outlineColor === 'string' && HEX_COLOR_RE.test(overrides.outlineColor)
        ? overrides.outlineColor.toLowerCase()
        : '#fff3db',
    thickness: clamp(overrides?.thickness ?? 3, 0, 12),
    opacity: Math.round(clamp(overrides?.opacity ?? 100, 0, 100)),
    phaseOffset: Math.round(clamp(overrides?.phaseOffset ?? 0, 0, 100)),
    visible: overrides?.visible !== false,
  };
}

export function normalizeTextLayers(raw: unknown): TextLayer[] {
  if (!Array.isArray(raw)) return [];
  const out: TextLayer[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length && out.length < MAX_TEXT_LAYERS; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = sanitizeLayerText(String(obj.text ?? ''));
    if (!text.trim()) continue;

    let id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 48)
        : `layer_${i + 1}`;
    if (seenIds.has(id)) id = `${id}_${i + 1}`;
    seenIds.add(id);

    out.push(
      createTextLayer(
        {
          id,
          text,
          x: obj.x !== undefined ? Number(obj.x) : 50,
          y: obj.y !== undefined ? Number(obj.y) : 50,
          scale: obj.scale !== undefined ? Number(obj.scale) : 48,
          rotation: obj.rotation !== undefined ? Number(obj.rotation) : 0,
          font: obj.font as BuiltinFont,
          useCustomFont: obj.useCustomFont === true,
          weight: obj.weight !== undefined ? Number(obj.weight) : 700,
          slant: obj.slant !== undefined ? Number(obj.slant) : 0,
          tracking: obj.tracking !== undefined ? Number(obj.tracking) : 0,
          lineGap: obj.lineGap !== undefined ? Number(obj.lineGap) : -8,
          textAlign: obj.textAlign as TextAlign,
          textCase: obj.textCase as TextCase,
          color: typeof obj.color === 'string' ? obj.color : '#f4e8d5',
          outlineColor: typeof obj.outlineColor === 'string' ? obj.outlineColor : '#fff3db',
          thickness: obj.thickness !== undefined ? Number(obj.thickness) : 3,
          opacity: obj.opacity !== undefined ? Number(obj.opacity) : 100,
          phaseOffset: obj.phaseOffset !== undefined ? Number(obj.phaseOffset) : 0,
          visible: obj.visible !== false,
        },
        i
      )
    );
  }
  return out;
}

/**
 * Splits current stage text into independent per-word layers distributed cleanly
 * across the stage with staggered periodic phase offsets.
 */
export function splitTextIntoLayers(cfg: StudioConfig): TextLayer[] {
  const tokens = cfg.text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, MAX_TEXT_LAYERS);

  const words = tokens.length > 0 ? tokens : ['TEXTO'];
  const count = words.length;
  const span = count === 1 ? 0 : Math.min(54, 22 * (count - 1));
  const startY = 50 - span / 2;
  const stepY = count === 1 ? 0 : span / (count - 1);
  const baseScale = Math.round(
    clamp(cfg.scale * (count === 1 ? 0.95 : count === 2 ? 0.68 : Math.max(0.32, 1.15 / count)), 20, 76)
  );

  return words.map((word, idx) =>
    createTextLayer(
      {
        id: `word_${idx + 1}`,
        text: word,
        x: 50,
        y: Math.round((startY + idx * stepY) * 10) / 10,
        scale: baseScale,
        rotation: 0,
        font: cfg.font,
        useCustomFont: cfg.useCustomFont,
        weight: cfg.text_weight,
        slant: cfg.text_slant,
        tracking: cfg.tracking,
        lineGap: cfg.line_gap,
        textAlign: cfg.text_align,
        textCase: cfg.text_case,
        color: cfg.color,
        outlineColor: cfg.outline_color,
        thickness: cfg.thickness,
        opacity: 100,
        phaseOffset: Math.round((idx * 100) / Math.max(count, 2)) % 100,
        visible: true,
      },
      idx
    )
  );
}

export function addTextLayer(
  layers: TextLayer[],
  overrides?: Partial<TextLayer>
): { layers: TextLayer[]; created: TextLayer | null } {
  if (layers.length >= MAX_TEXT_LAYERS) {
    return { layers, created: null };
  }
  const offset = (layers.length % 5) * 6;
  const created = createTextLayer(
    {
      text: `CAPA ${layers.length + 1}`,
      x: 50,
      y: clamp(36 + offset, 15, 85),
      scale: 42,
      phaseOffset: (layers.length * 15) % 100,
      ...overrides,
    },
    layers.length
  );
  return { layers: [...layers, created], created };
}

export function updateTextLayer(
  layers: TextLayer[],
  id: string,
  patch: Partial<TextLayer>
): TextLayer[] {
  return layers.map((layer) => {
    if (layer.id !== id) return layer;
    return createTextLayer({ ...layer, ...patch, id: layer.id });
  });
}

export function removeTextLayer(layers: TextLayer[], id: string): TextLayer[] {
  return layers.filter((layer) => layer.id !== id);
}

export function duplicateTextLayer(
  layers: TextLayer[],
  id: string
): { layers: TextLayer[]; created: TextLayer | null } {
  if (layers.length >= MAX_TEXT_LAYERS) {
    return { layers, created: null };
  }
  const idx = layers.findIndex((l) => l.id === id);
  if (idx === -1) return { layers, created: null };
  const src = layers[idx];
  const created = createTextLayer(
    {
      ...src,
      id: makeLayerId(layers.length),
      y: clamp(src.y + 10, 10, 90),
      phaseOffset: (src.phaseOffset + 15) % 100,
    },
    layers.length
  );
  const next = [...layers];
  next.splice(idx + 1, 0, created);
  return { layers: next, created };
}

export function moveTextLayer(layers: TextLayer[], id: string, delta: -1 | 1): TextLayer[] {
  const idx = layers.findIndex((l) => l.id === id);
  const target = idx + delta;
  if (idx === -1 || target < 0 || target >= layers.length) return layers;
  const next = [...layers];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  return next;
}

export interface SnapGuideResult {
  x: number;
  y: number;
  guideX: number | null;
  guideY: number | null;
}

const STAGE_GUIDES = [50, 33.33, 66.67];

/**
 * Pure magnetic snapping against stage center, rule-of-thirds, and sibling layer positions.
 */
export function snapPositionToGuides(
  rawX: number,
  rawY: number,
  siblings: { x: number; y: number }[],
  threshold = 1.6
): SnapGuideResult {
  const cx = clamp(rawX, 5, 95);
  const cy = clamp(rawY, 5, 95);

  const xTargets = [...STAGE_GUIDES, ...siblings.map((s) => s.x)];
  const yTargets = [...STAGE_GUIDES, ...siblings.map((s) => s.y)];

  let bestX = cx;
  let bestDx = threshold + 0.001;
  let guideX: number | null = null;
  for (const tx of xTargets) {
    const d = Math.abs(cx - tx);
    if (d < bestDx) {
      bestDx = d;
      bestX = tx;
      guideX = tx;
    }
  }

  let bestY = cy;
  let bestDy = threshold + 0.001;
  let guideY: number | null = null;
  for (const ty of yTargets) {
    const d = Math.abs(cy - ty);
    if (d < bestDy) {
      bestDy = d;
      bestY = ty;
      guideY = ty;
    }
  }

  return {
    x: Math.round(bestX * 10) / 10,
    y: Math.round(bestY * 10) / 10,
    guideX,
    guideY,
  };
}
