/**
 * Pure HD visual engine definitions, supersampling math, and cinematic color grading LUTs (Phase 5).
 * Kept DOM-free so all math and LUT curves can be unit tested directly in Node.
 */

export type ShaderBackgroundMode = 'aurora' | 'nebula' | 'prism' | 'laser' | 'silk';
export type ColorGradePreset =
  | 'none'
  | 'cinema'
  | 'amber'
  | 'cyber'
  | 'noir'
  | 'velvet'
  | 'vogue_mono'
  | 'alabaster_warm'
  | 'editorial_chrome';
export type ExportQuality = 'standard' | 'hd2x';

export const SHADER_BACKGROUND_IDS: readonly ShaderBackgroundMode[] = [
  'aurora',
  'nebula',
  'prism',
  'laser',
  'silk',
] as const;

export const VALID_SHADER_BACKGROUNDS = new Set<string>(SHADER_BACKGROUND_IDS);

export const VALID_COLOR_GRADES = new Set<string>([
  'none',
  'cinema',
  'amber',
  'cyber',
  'noir',
  'velvet',
  'vogue_mono',
  'alabaster_warm',
  'editorial_chrome',
]);

export const VALID_EXPORT_QUALITIES = new Set<string>(['standard', 'hd2x']);

export interface ShaderBackgroundMeta {
  id: ShaderBackgroundMode;
  modeIndex: number;
  label: string;
}

export const SHADER_BACKGROUNDS: ShaderBackgroundMeta[] = [
  { id: 'aurora', modeIndex: 0, label: 'Aurora HD (GPU)' },
  { id: 'nebula', modeIndex: 1, label: 'Nebulosa HD (GPU)' },
  { id: 'prism', modeIndex: 2, label: 'Prisma HD (GPU)' },
  { id: 'laser', modeIndex: 3, label: 'Escenario Láser (GPU)' },
  { id: 'silk', modeIndex: 4, label: 'Seda Líquida (GPU)' },
];

export interface ColorGradeMeta {
  id: ColorGradePreset;
  label: string;
}

export const COLOR_GRADES: ColorGradeMeta[] = [
  { id: 'none', label: 'Natural (sin gradación)' },
  { id: 'cinema', label: 'Cine Teal & Ámbar' },
  { id: 'amber', label: 'Oro Escénico' },
  { id: 'cyber', label: 'Cyber Neón' },
  { id: 'noir', label: 'Noir Plata' },
  { id: 'velvet', label: 'Terciopelo Nocturno' },
  { id: 'vogue_mono', label: 'Vogue Mono (Plata-Gelatina)' },
  { id: 'alabaster_warm', label: 'Alabastro Warm (Editorial)' },
  { id: 'editorial_chrome', label: 'Editorial Chrome (Moda)' },
];

export function isShaderBackground(mode: string): mode is ShaderBackgroundMode {
  return VALID_SHADER_BACKGROUNDS.has(mode);
}

export function shaderModeIndex(mode: ShaderBackgroundMode): number {
  const found = SHADER_BACKGROUNDS.find((m) => m.id === mode);
  return found ? found.modeIndex : 0;
}

export interface SupersampleDimensions {
  renderW: number;
  renderH: number;
  factor: number;
}

/**
 * Computes internal supersampled render dimensions for crisp anti-aliased export.
 * Caps safely at 3840x2160 (4K UHD) while preserving exact aspect ratio and even dimensions.
 */
export function computeSupersampledSize(
  targetW: number,
  targetH: number,
  quality: ExportQuality
): SupersampleDimensions {
  const w = Math.max(2, Math.floor(targetW / 2) * 2);
  const h = Math.max(2, Math.floor(targetH / 2) * 2);
  if (quality !== 'hd2x') {
    return { renderW: w, renderH: h, factor: 1 };
  }

  const maxW = 3840;
  const maxH = 2160;
  const scale = Math.min(2, maxW / w, maxH / h);
  if (scale <= 1.05) {
    return { renderW: w, renderH: h, factor: 1 };
  }

  const renderW = Math.max(w, Math.floor((w * scale) / 2) * 2);
  const renderH = Math.max(h, Math.floor((h * scale) / 2) * 2);
  return {
    renderW,
    renderH,
    factor: Math.round((renderW / w) * 100) / 100,
  };
}

export interface ColorGradeLut {
  r: Uint8Array;
  g: Uint8Array;
  b: Uint8Array;
  saturation: number;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function smoothSCurve(t: number, strength: number): number {
  const s = t * t * (3 - 2 * t);
  return t + (s - t) * strength;
}

/**
 * Builds deterministic 256-entry RGB tone curves + saturation multiplier for studio color grading.
 */
export function buildColorGradeLut(grade: ColorGradePreset): ColorGradeLut | null {
  if (grade === 'none') return null;

  const r = new Uint8Array(256);
  const g = new Uint8Array(256);
  const b = new Uint8Array(256);

  let contrast = 0.25;
  let lift: [number, number, number] = [0, 0, 0];
  let gamma: [number, number, number] = [1, 1, 1];
  let gain: [number, number, number] = [1, 1, 1];
  let saturation = 1.0;

  switch (grade) {
    case 'cinema':
      // Classic teal shadows + warm amber highlights with filmic contrast
      contrast = 0.34;
      lift = [-0.015, 0.008, 0.028];
      gamma = [1.02, 1.0, 0.96];
      gain = [1.07, 1.01, 0.91];
      saturation = 1.08;
      break;
    case 'amber':
      // Rich warm concert gold highlights & deep obsidian blacks
      contrast = 0.32;
      lift = [0.005, -0.004, -0.016];
      gamma = [1.05, 1.0, 0.9];
      gain = [1.09, 1.02, 0.86];
      saturation = 1.12;
      break;
    case 'cyber':
      // Cool electric cyan/violet split tone with punchy highlights
      contrast = 0.38;
      lift = [0.014, -0.006, 0.036];
      gamma = [0.96, 1.02, 1.08];
      gain = [1.04, 1.03, 1.1];
      saturation = 1.18;
      break;
    case 'noir':
      // High-contrast monochrome silver-halide look
      contrast = 0.46;
      lift = [-0.01, -0.008, -0.004];
      gamma = [1.0, 1.0, 1.02];
      gain = [1.05, 1.05, 1.07];
      saturation = 0.14;
      break;
    case 'velvet':
      // Deep plum shadows with warm champagne specular roll-off
      contrast = 0.3;
      lift = [0.022, -0.006, 0.026];
      gamma = [1.03, 0.97, 1.02];
      gain = [1.06, 1.0, 0.94];
      saturation = 1.06;
      break;
    case 'vogue_mono':
      // Crisp high-fashion silver-gelatin B&W with velvet obsidian shadows & pearl highlights
      contrast = 0.56;
      lift = [-0.014, -0.014, -0.012];
      gamma = [1.03, 1.03, 1.03];
      gain = [1.08, 1.07, 1.06];
      saturation = 0.04;
      break;
    case 'alabaster_warm':
      // Archival cotton paper highlights with deep espresso editorial shadows
      contrast = 0.28;
      lift = [0.018, 0.008, -0.012];
      gamma = [1.04, 1.01, 0.94];
      gain = [1.07, 1.03, 0.93];
      saturation = 0.88;
      break;
    case 'editorial_chrome':
      // Fashion-print cool slate shadows with luminous pearlescent whites
      contrast = 0.36;
      lift = [-0.008, 0.004, 0.024];
      gamma = [0.99, 1.01, 1.04];
      gain = [1.05, 1.05, 1.07];
      saturation = 0.92;
      break;
  }

  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const curved = smoothSCurve(t, contrast);
    const rr = Math.pow(Math.max(0, curved + lift[0] * (1 - t)), 1 / gamma[0]) * gain[0];
    const gg = Math.pow(Math.max(0, curved + lift[1] * (1 - t)), 1 / gamma[1]) * gain[1];
    const bb = Math.pow(Math.max(0, curved + lift[2] * (1 - t)), 1 / gamma[2]) * gain[2];
    r[i] = clampByte(rr * 255);
    g[i] = clampByte(gg * 255);
    b[i] = clampByte(bb * 255);
  }

  return { r, g, b, saturation };
}
