/**
 * Pure configuration schema, validation, periodic motion math, presets,
 * and portable project serialization for Logo Motion Studio.
 */

import { EffectLayer, EffectType, createEffectLayer, normalizeEffectLayers } from './effects';
import {
  TypoFillMode,
  TypoShape,
  VALID_TYPO_FILL_MODES,
  VALID_TYPO_SHAPES,
} from './typoArt';
import {
  Material3D,
  Mode3D,
  VALID_MATERIALS_3D,
  VALID_MODES_3D,
} from './scene3dMath';
import {
  LogoLayerOrder,
  TextLayer,
  createTextLayer,
  normalizeTextLayers,
} from './layers';
import {
  ColorGradePreset,
  ExportQuality,
  SHADER_BACKGROUND_IDS,
  ShaderBackgroundMode,
  VALID_COLOR_GRADES,
  VALID_EXPORT_QUALITIES,
} from './hdMath';
import {
  AudioGroove,
  AudioMode,
  VALID_AUDIO_GROOVES,
  VALID_AUDIO_MODES,
} from './audioEngine';
import {
  BgImageFit,
  ImageBlendMode,
  ImageLayer,
  VALID_BG_IMAGE_FITS,
  VALID_IMAGE_BLENDS,
  normalizeImageLayers,
} from './editorialMedia';
import {
  TextMaskFit,
  TextMaskMode,
  TextMaskSource,
  VALID_TEXT_MASK_FITS,
  VALID_TEXT_MASK_MODES,
  VALID_TEXT_MASK_SOURCES,
} from './textMask';

export type SourceMode = 'text' | 'logo';
export type BuiltinFont =
  | 'bold'
  | 'condensed'
  | 'serif'
  | 'didone'
  | 'luxury'
  | 'mono'
  | 'wide'
  | 'retro'
  | 'brutalist'
  | 'cyber'
  | 'script'
  | 'pixel';
export type TextCase = 'none' | 'upper' | 'lower';
export type TextAlign = 'center' | 'left' | 'right';
export type BackgroundMode = 'tornasol' | 'gradient' | 'solid' | 'black' | ShaderBackgroundMode;
export type ExportFormat = 'mp4' | 'gif';
export type PresetCategory =
  | 'all'
  | 'editorial'
  | '3d'
  | 'classic'
  | 'glitch'
  | 'liquid'
  | 'kinetic'
  | 'pattern';

export const BUILTIN_FONTS: { value: BuiltinFont; label: string }[] = [
  { value: 'bold', label: 'Display Bold' },
  { value: 'condensed', label: 'Condensada' },
  { value: 'brutalist', label: 'Industrial Poster' },
  { value: 'wide', label: 'Extended Syne' },
  { value: 'didone', label: 'Editorial Didone' },
  { value: 'luxury', label: 'Lujo Cormorant' },
  { value: 'serif', label: 'Editorial Serif' },
  { value: 'mono', label: 'Monoespaciada' },
  { value: 'cyber', label: 'Tech Orbitron' },
  { value: 'retro', label: 'Retro Funk' },
  { value: 'script', label: 'Brush Escénico' },
  { value: 'pixel', label: 'Arcade Pixel' },
];

export interface StudioConfig {
  text: string;
  source: SourceMode;
  font: BuiltinFont;
  useCustomFont: boolean;
  customFontLabel: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  scale: number;
  tracking: number;
  line_gap: number;
  x: number;
  y: number;
  tilt: number;
  thickness: number;
  color: string;
  outline_color: string;
  fill_min: number;
  fill_max: number;
  fill_cycles: number;
  drift: number;
  pulse: number;
  cycles: number;
  glow: number;
  depth: number;
  bg_a: string;
  bg_b: string;
  bg_c: string;
  background: BackgroundMode;
  shimmer: number;
  light_speed: number;
  light: number;
  grain: number;
  particles: number;
  vignette: number;
  logo_remove_bg: boolean;
  logo_threshold: number;
  logo_tint: boolean;
  seed: number;
  text_case: TextCase;
  text_align: TextAlign;
  text_slant: number;
  text_weight: number;
  typo_shape: TypoShape;
  typo_fill_mode: TypoFillMode;
  typo_density: number;
  typo_outline: boolean;
  mode_3d: Mode3D;
  material_3d: Material3D;
  spin_3d: number;
  tilt_3d: number;
  repeat_3d: number;
  scale_3d: number;
  text_layers: TextLayer[];
  logo_overlay_enabled: boolean;
  logo_x: number;
  logo_y: number;
  logo_scale: number;
  logo_rotation: number;
  logo_z: LogoLayerOrder;
  bloom: number;
  halation: number;
  color_grade: ColorGradePreset;
  export_quality: ExportQuality;
  audio_mode: AudioMode;
  audio_bpm: number;
  audio_groove: AudioGroove;
  audio_sensitivity: number;
  audio_smoothing: number;
  audio_target_scale: number;
  audio_target_glow: number;
  audio_target_effects: number;
  audio_offset: number;
  audio_include_in_mp4: boolean;
  bg_image_fit: BgImageFit;
  bg_image_x: number;
  bg_image_y: number;
  bg_image_scale: number;
  bg_image_rotation: number;
  bg_image_blur: number;
  bg_image_scrim: number;
  bg_image_opacity: number;
  bg_image_blend: ImageBlendMode;
  bg_image_motion: number;
  image_layers: ImageLayer[];
  text_mask_source: TextMaskSource;
  text_mask_mode: TextMaskMode;
  text_mask_fit: TextMaskFit;
  text_mask_scale: number;
  text_mask_x: number;
  text_mask_y: number;
  text_mask_rotation: number;
  text_mask_opacity: number;
  text_mask_motion: number;
  text_mask_matte_color: string;
  effects: EffectLayer[];
}

export const TAU = Math.PI * 2;

export const DEFAULT_CONFIG: StudioConfig = {
  text: 'NACHO\nQUIRARTE',
  source: 'text',
  font: 'bold',
  useCustomFont: false,
  customFontLabel: '',
  width: 1920,
  height: 1080,
  fps: 30,
  duration: 6,
  scale: 78,
  tracking: 0,
  line_gap: -8,
  x: 50,
  y: 50,
  tilt: 0,
  thickness: 3,
  color: '#f4e8d5',
  outline_color: '#fff3db',
  fill_min: 0,
  fill_max: 94,
  fill_cycles: 1,
  drift: 12,
  pulse: 1.5,
  cycles: 1,
  glow: 35,
  depth: 0,
  bg_a: '#171013',
  bg_b: '#a54e23',
  bg_c: '#47606e',
  background: 'tornasol',
  shimmer: 65,
  light_speed: 1,
  light: 30,
  grain: 9,
  particles: 12,
  vignette: 48,
  logo_remove_bg: false,
  logo_threshold: 35,
  logo_tint: false,
  seed: 19,
  text_case: 'none',
  text_align: 'center',
  text_slant: 0,
  text_weight: 700,
  typo_shape: 'none',
  typo_fill_mode: 'fill',
  typo_density: 55,
  typo_outline: false,
  mode_3d: 'none',
  material_3d: 'chrome',
  spin_3d: 1,
  tilt_3d: 18,
  repeat_3d: 2,
  scale_3d: 100,
  text_layers: [],
  logo_overlay_enabled: false,
  logo_x: 50,
  logo_y: 24,
  logo_scale: 28,
  logo_rotation: 0,
  logo_z: 'front',
  bloom: 0,
  halation: 0,
  color_grade: 'none',
  export_quality: 'standard',
  audio_mode: 'off',
  audio_bpm: 120,
  audio_groove: 'club',
  audio_sensitivity: 70,
  audio_smoothing: 45,
  audio_target_scale: 75,
  audio_target_glow: 65,
  audio_target_effects: 55,
  audio_offset: 0,
  audio_include_in_mp4: true,
  bg_image_fit: 'cover',
  bg_image_x: 50,
  bg_image_y: 50,
  bg_image_scale: 100,
  bg_image_rotation: 0,
  bg_image_blur: 0,
  bg_image_scrim: 28,
  bg_image_opacity: 100,
  bg_image_blend: 'source-over',
  bg_image_motion: 18,
  image_layers: [],
  text_mask_source: 'none',
  text_mask_mode: 'inside',
  text_mask_fit: 'cover',
  text_mask_scale: 115,
  text_mask_x: 50,
  text_mask_y: 50,
  text_mask_rotation: 0,
  text_mask_opacity: 100,
  text_mask_motion: 22,
  text_mask_matte_color: '#111012',
  effects: [],
};

type NumericConfigKey =
  | 'width'
  | 'height'
  | 'fps'
  | 'duration'
  | 'scale'
  | 'tracking'
  | 'line_gap'
  | 'x'
  | 'y'
  | 'tilt'
  | 'thickness'
  | 'fill_min'
  | 'fill_max'
  | 'fill_cycles'
  | 'drift'
  | 'pulse'
  | 'cycles'
  | 'glow'
  | 'depth'
  | 'shimmer'
  | 'light_speed'
  | 'light'
  | 'grain'
  | 'particles'
  | 'vignette'
  | 'logo_threshold'
  | 'seed'
  | 'text_slant'
  | 'text_weight'
  | 'typo_density'
  | 'spin_3d'
  | 'tilt_3d'
  | 'repeat_3d'
  | 'scale_3d'
  | 'logo_x'
  | 'logo_y'
  | 'logo_scale'
  | 'logo_rotation'
  | 'bloom'
  | 'halation'
  | 'audio_bpm'
  | 'audio_sensitivity'
  | 'audio_smoothing'
  | 'audio_target_scale'
  | 'audio_target_glow'
  | 'audio_target_effects'
  | 'audio_offset'
  | 'bg_image_x'
  | 'bg_image_y'
  | 'bg_image_scale'
  | 'bg_image_rotation'
  | 'bg_image_blur'
  | 'bg_image_scrim'
  | 'bg_image_opacity'
  | 'bg_image_motion'
  | 'text_mask_scale'
  | 'text_mask_x'
  | 'text_mask_y'
  | 'text_mask_rotation'
  | 'text_mask_opacity'
  | 'text_mask_motion';

export const RANGES: Record<NumericConfigKey, [number, number]> = {
  width: [320, 3840],
  height: [320, 3840],
  fps: [10, 60],
  duration: [1, 15],
  scale: [10, 95],
  tracking: [-12, 40],
  line_gap: [-30, 60],
  x: [10, 90],
  y: [10, 90],
  tilt: [-12, 12],
  thickness: [0, 12],
  fill_min: [0, 100],
  fill_max: [0, 100],
  fill_cycles: [1, 4],
  drift: [0, 50],
  pulse: [0, 6],
  cycles: [1, 4],
  glow: [0, 100],
  depth: [0, 24],
  shimmer: [0, 100],
  light_speed: [1, 4],
  light: [0, 100],
  grain: [0, 40],
  particles: [0, 80],
  vignette: [0, 100],
  logo_threshold: [0, 180],
  seed: [0, 999999],
  text_slant: [-20, 20],
  text_weight: [400, 900],
  typo_density: [10, 100],
  spin_3d: [1, 4],
  tilt_3d: [-45, 45],
  repeat_3d: [1, 6],
  scale_3d: [50, 160],
  logo_x: [5, 95],
  logo_y: [5, 95],
  logo_scale: [8, 95],
  logo_rotation: [-180, 180],
  bloom: [0, 100],
  halation: [0, 100],
  audio_bpm: [60, 180],
  audio_sensitivity: [0, 100],
  audio_smoothing: [0, 95],
  audio_target_scale: [0, 100],
  audio_target_glow: [0, 100],
  audio_target_effects: [0, 100],
  audio_offset: [0, 3600],
  bg_image_x: [0, 100],
  bg_image_y: [0, 100],
  bg_image_scale: [50, 220],
  bg_image_rotation: [-180, 180],
  bg_image_blur: [0, 30],
  bg_image_scrim: [0, 90],
  bg_image_opacity: [0, 100],
  bg_image_motion: [0, 100],
  text_mask_scale: [50, 250],
  text_mask_x: [0, 100],
  text_mask_y: [0, 100],
  text_mask_rotation: [-180, 180],
  text_mask_opacity: [0, 100],
  text_mask_motion: [0, 100],
};

const INT_KEYS = new Set<NumericConfigKey>([
  'width',
  'height',
  'fps',
  'duration',
  'fill_cycles',
  'cycles',
  'light_speed',
  'particles',
  'seed',
  'text_weight',
  'typo_density',
  'spin_3d',
  'repeat_3d',
  'scale_3d',
  'audio_bpm',
]);

const COLOR_KEYS = [
  'color',
  'outline_color',
  'bg_a',
  'bg_b',
  'bg_c',
  'text_mask_matte_color',
] as const;
const VALID_SOURCES: readonly SourceMode[] = ['text', 'logo'];
const VALID_BACKGROUNDS: readonly BackgroundMode[] = [
  'tornasol',
  'gradient',
  'solid',
  'black',
  ...SHADER_BACKGROUND_IDS,
];
const VALID_FONTS: readonly BuiltinFont[] = BUILTIN_FONTS.map((f) => f.value);
const VALID_TEXT_CASES: readonly TextCase[] = ['none', 'upper', 'lower'];
const VALID_TEXT_ALIGNS: readonly TextAlign[] = ['center', 'left', 'right'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function hexToRgb(hex: string): [number, number, number] {
  if (!HEX_COLOR_RE.test(hex)) {
    throw new Error(`Color inválido: ${hex}`);
  }
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

export function normalizeConfig(
  input: Partial<StudioConfig> | Record<string, unknown>
): StudioConfig {
  const raw = input as Record<string, unknown>;
  const out: StudioConfig = { ...DEFAULT_CONFIG };

  for (const key of Object.keys(RANGES) as NumericConfigKey[]) {
    const [lo, hi] = RANGES[key];
    const incoming = raw[key] !== undefined ? Number(raw[key]) : out[key];
    if (!Number.isFinite(incoming) || incoming < lo || incoming > hi) {
      throw new Error(`${key}: rango permitido ${lo}–${hi}`);
    }
    if (INT_KEYS.has(key)) {
      if (!Number.isInteger(incoming)) {
        throw new Error(`${key}: debe ser un número entero`);
      }
      out[key] = incoming;
    } else {
      out[key] = incoming;
    }
  }

  if (out.width % 2 !== 0 || out.height % 2 !== 0 || out.width * out.height > 3840 * 2160) {
    throw new Error('Resolución par obligatoria; máximo 8,294,400 píxeles (4K).');
  }

  if (out.fill_min > out.fill_max) {
    throw new Error('El relleno mínimo no puede superar al máximo.');
  }

  for (const ck of COLOR_KEYS) {
    const val = String(raw[ck] ?? out[ck]);
    if (!HEX_COLOR_RE.test(val)) {
      throw new Error(`${ck}: color hexadecimal inválido.`);
    }
    out[ck] = val.toLowerCase();
  }

  const src = (raw.source ?? out.source) as SourceMode;
  if (!VALID_SOURCES.includes(src)) {
    throw new Error('source: valor inválido.');
  }
  out.source = src;

  const bg = (raw.background ?? out.background) as BackgroundMode;
  if (!VALID_BACKGROUNDS.includes(bg)) {
    throw new Error('background: valor inválido.');
  }
  out.background = bg;

  const fnt = (raw.font ?? out.font) as BuiltinFont;
  if (!VALID_FONTS.includes(fnt)) {
    throw new Error('font: valor inválido.');
  }
  out.font = fnt;

  out.text = String(raw.text ?? out.text);
  out.text_layers = raw.text_layers !== undefined ? normalizeTextLayers(raw.text_layers) : [];
  const lineCount = out.text.split('\n').length;
  if (out.text.length > 160 || lineCount > 6) {
    throw new Error('Máximo 160 caracteres y 6 líneas de texto.');
  }
  if (out.source === 'text' && !out.text.trim() && out.text_layers.length === 0) {
    throw new Error('Escribe al menos un carácter de texto.');
  }

  out.logo_remove_bg = raw.logo_remove_bg !== undefined ? raw.logo_remove_bg === true : out.logo_remove_bg;
  out.logo_tint = raw.logo_tint !== undefined ? raw.logo_tint === true : out.logo_tint;
  out.logo_overlay_enabled =
    raw.logo_overlay_enabled !== undefined
      ? raw.logo_overlay_enabled === true
      : out.logo_overlay_enabled;
  out.logo_z = raw.logo_z === 'back' ? 'back' : 'front';
  out.useCustomFont = raw.useCustomFont !== undefined ? raw.useCustomFont === true : out.useCustomFont;
  out.customFontLabel = String(raw.customFontLabel ?? out.customFontLabel).slice(0, 48);

  const tc = (raw.text_case ?? out.text_case) as TextCase;
  if (!VALID_TEXT_CASES.includes(tc)) {
    throw new Error('text_case: valor inválido.');
  }
  out.text_case = tc;

  const ta = (raw.text_align ?? out.text_align) as TextAlign;
  if (!VALID_TEXT_ALIGNS.includes(ta)) {
    throw new Error('text_align: valor inválido.');
  }
  out.text_align = ta;

  const shape = String(raw.typo_shape ?? out.typo_shape);
  if (!VALID_TYPO_SHAPES.has(shape)) {
    throw new Error('typo_shape: figura tipográfica inválida.');
  }
  out.typo_shape = shape as TypoShape;

  const fillMode = (raw.typo_fill_mode ?? out.typo_fill_mode) as TypoFillMode;
  if (!VALID_TYPO_FILL_MODES.includes(fillMode)) {
    throw new Error('typo_fill_mode: modo inválido.');
  }
  out.typo_fill_mode = fillMode;

  out.typo_outline = raw.typo_outline !== undefined ? raw.typo_outline === true : out.typo_outline;

  const m3d = String(raw.mode_3d ?? out.mode_3d);
  if (!VALID_MODES_3D.has(m3d)) {
    throw new Error('mode_3d: objeto 3D inválido.');
  }
  out.mode_3d = m3d as Mode3D;

  const mat3d = String(raw.material_3d ?? out.material_3d);
  if (!VALID_MATERIALS_3D.has(mat3d)) {
    throw new Error('material_3d: material 3D inválido.');
  }
  out.material_3d = mat3d as Material3D;

  const grade = String(raw.color_grade ?? out.color_grade);
  if (!VALID_COLOR_GRADES.has(grade)) {
    throw new Error('color_grade: gradación de color inválida.');
  }
  out.color_grade = grade as ColorGradePreset;

  const expQuality = String(raw.export_quality ?? out.export_quality);
  if (!VALID_EXPORT_QUALITIES.has(expQuality)) {
    throw new Error('export_quality: calidad de exportación inválida.');
  }
  out.export_quality = expQuality as ExportQuality;

  const audioMode = String(raw.audio_mode ?? out.audio_mode);
  if (!VALID_AUDIO_MODES.has(audioMode)) {
    throw new Error('audio_mode: modo de audio inválido.');
  }
  out.audio_mode = audioMode as AudioMode;

  const audioGroove = String(raw.audio_groove ?? out.audio_groove);
  if (!VALID_AUDIO_GROOVES.has(audioGroove)) {
    throw new Error('audio_groove: ritmo de audio inválido.');
  }
  out.audio_groove = audioGroove as AudioGroove;

  out.audio_include_in_mp4 =
    raw.audio_include_in_mp4 !== undefined
      ? raw.audio_include_in_mp4 === true
      : out.audio_include_in_mp4;

  const bgFit = String(raw.bg_image_fit ?? out.bg_image_fit);
  out.bg_image_fit = VALID_BG_IMAGE_FITS.has(bgFit) ? (bgFit as BgImageFit) : 'cover';

  const bgBlend = String(raw.bg_image_blend ?? out.bg_image_blend);
  out.bg_image_blend = VALID_IMAGE_BLENDS.has(bgBlend) ? (bgBlend as ImageBlendMode) : 'source-over';

  out.image_layers = raw.image_layers !== undefined ? normalizeImageLayers(raw.image_layers) : [];

  const tmSource = String(raw.text_mask_source ?? out.text_mask_source);
  out.text_mask_source = VALID_TEXT_MASK_SOURCES.has(tmSource)
    ? (tmSource as TextMaskSource)
    : 'none';

  const tmMode = String(raw.text_mask_mode ?? out.text_mask_mode);
  out.text_mask_mode = VALID_TEXT_MASK_MODES.has(tmMode) ? (tmMode as TextMaskMode) : 'inside';

  const tmFit = String(raw.text_mask_fit ?? out.text_mask_fit);
  out.text_mask_fit = VALID_TEXT_MASK_FITS.has(tmFit) ? (tmFit as TextMaskFit) : 'cover';

  out.effects = raw.effects !== undefined ? normalizeEffectLayers(raw.effects) : [];

  return out;
}

export function validateExportSettings(
  cfg: StudioConfig,
  format: ExportFormat
): { ok: true; totalFrames: number } | { ok: false; error: string } {
  if (format !== 'mp4' && format !== 'gif') {
    return { ok: false, error: 'Formato inválido.' };
  }
  const pixels = cfg.width * cfg.height;
  const totalFrames = cfg.duration * cfg.fps;
  if (format === 'gif' && (pixels > 1280 * 720 || cfg.fps > 30)) {
    return {
      ok: false,
      error: 'GIF admite máximo 921,600 píxeles (720p) y 30 FPS. Reduce resolución/FPS o elige MP4.',
    };
  }
  if (pixels * totalFrames > 10_000_000_000) {
    return {
      ok: false,
      error: 'Render demasiado grande; reduce duración, FPS o resolución.',
    };
  }
  return { ok: true, totalFrames };
}

/**
 * Exact periodic frame parameters for any normalized phase in [0, 1].
 * Guarantees computeFrameState(cfg, 0) === computeFrameState(cfg, 1).
 */
export interface FrameMotionState {
  phase: number;
  fill: number;
  edgeOpacity: number;
  zoom: number;
  angleDeg: number;
  offsetX: number;
  offsetY: number;
  lightAngle: number;
}

export function computeFrameState(
  cfg: StudioConfig,
  rawPhase: number,
  renderHeight: number
): FrameMotionState {
  // Normalize into [0, 1) with exact periodic boundary at 0 and 1
  let p = ((rawPhase % 1) + 1) % 1;
  if (Math.abs(p - 1) < 1e-12 || Math.abs(p) < 1e-12) {
    p = 0;
  }
  const q = TAU * p * cfg.cycles;
  const mix = (1 - Math.cos(TAU * p * cfg.fill_cycles)) / 2;
  const fill = (cfg.fill_min + (cfg.fill_max - cfg.fill_min) * mix) / 100;
  const edgeOpacity = 1 - 0.28 * fill;
  const zoom = 1 + (cfg.pulse / 100) * Math.sin(q);
  const angleDeg = cfg.tilt * Math.sin(q);
  const offsetX = Math.sin(q) * cfg.drift * (renderHeight / 1800);
  const offsetY = Math.cos(q) * cfg.drift * (renderHeight / 1080);
  const lightAngle = TAU * p * cfg.light_speed;

  return {
    phase: p,
    fill,
    edgeOpacity,
    zoom,
    angleDeg,
    offsetX,
    offsetY,
    lightAngle,
  };
}

/** Deterministic PRNG (Mulberry32) so seeded noise & particles are identical across frames/exports. */
export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ParticleSeed {
  x0: number;
  y0: number;
  ph: number;
  r: number;
  op: number;
}

export function generateParticles(count: number, seed: number): ParticleSeed[] {
  const rng = createPrng(seed);
  const list: ParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x0: rng(),
      y0: rng(),
      ph: rng(),
      r: rng(),
      op: rng(),
    });
  }
  return list;
}

export interface StudioPreset {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<PresetCategory, 'all'>;
  swatches: [string, string, string];
  patch: Partial<StudioConfig>;
}

function fx(
  type: EffectType,
  intensity: number,
  speed = 1,
  param = 50
): EffectLayer {
  return createEffectLayer(type, { intensity, speed, param, enabled: true });
}

export const STUDIO_PRESETS: StudioPreset[] = [
  {
    id: 'orange_pulse',
    name: 'Orange Pulse',
    subtitle: 'Tornasol + flotación + Outline to Solid',
    category: 'classic',
    swatches: ['#171013', '#a54e23', '#47606e'],
    patch: {
      font: 'bold',
      color: '#f4e8d5',
      outline_color: '#fff3db',
      thickness: 3,
      fill_min: 0,
      fill_max: 94,
      fill_cycles: 1,
      drift: 12,
      pulse: 1.5,
      tilt: 0,
      cycles: 1,
      glow: 35,
      depth: 0,
      background: 'tornasol',
      bg_a: '#171013',
      bg_b: '#a54e23',
      bg_c: '#47606e',
      shimmer: 65,
      light_speed: 1,
      light: 30,
      grain: 9,
      particles: 12,
      vignette: 48,
      effects: [],
    },
  },
  {
    id: 'analog_rock',
    name: 'Analog Rock',
    subtitle: 'RGB Split + grano + Broken Text',
    category: 'glitch',
    swatches: ['#0d090c', '#c92a2a', '#2563eb'],
    patch: {
      font: 'condensed',
      color: '#f7f2ea',
      outline_color: '#ff6b6b',
      thickness: 3,
      fill_min: 35,
      fill_max: 100,
      fill_cycles: 2,
      drift: 8,
      pulse: 2.0,
      tilt: 1.5,
      cycles: 2,
      glow: 25,
      depth: 6,
      background: 'gradient',
      bg_a: '#0d090c',
      bg_b: '#3b151a',
      bg_c: '#182438',
      shimmer: 35,
      light_speed: 2,
      light: 22,
      grain: 24,
      particles: 10,
      vignette: 62,
      effects: [fx('broken_text', 45, 2, 50), fx('rgb_split', 65, 2, 35)],
    },
  },
  {
    id: 'infinite_identity',
    name: 'Infinite Identity',
    subtitle: 'Text Repeat + Infinite Zoom',
    category: 'pattern',
    swatches: ['#0b0d12', '#2f3a4f', '#e59938'],
    patch: {
      font: 'bold',
      color: '#f4efe6',
      outline_color: '#e59938',
      thickness: 2.5,
      fill_min: 15,
      fill_max: 95,
      fill_cycles: 1,
      drift: 4,
      pulse: 0.5,
      tilt: 0,
      cycles: 1,
      glow: 28,
      depth: 0,
      background: 'tornasol',
      bg_a: '#0b0d12',
      bg_b: '#263042',
      bg_c: '#5e3c1e',
      shimmer: 45,
      light_speed: 1,
      light: 25,
      grain: 6,
      particles: 14,
      vignette: 55,
      effects: [fx('infinite_zoom', 82, 1, 60)],
    },
  },
  {
    id: 'liquid_metal',
    name: 'Liquid Metal',
    subtitle: 'Liquid Morph + Liquid Chrome',
    category: 'liquid',
    swatches: ['#0b0d11', '#697585', '#e4ecf5'],
    patch: {
      font: 'bold',
      color: '#e5edf7',
      outline_color: '#ffffff',
      thickness: 2,
      fill_min: 80,
      fill_max: 100,
      fill_cycles: 1,
      drift: 10,
      pulse: 1.8,
      tilt: 1,
      cycles: 1,
      glow: 40,
      depth: 4,
      background: 'tornasol',
      bg_a: '#090b0f',
      bg_b: '#2c3340',
      bg_c: '#5c6678',
      shimmer: 55,
      light_speed: 1,
      light: 42,
      grain: 4,
      particles: 8,
      vignette: 50,
      effects: [fx('liquid_chrome', 90, 1, 65), fx('liquid_morph', 52, 1, 48)],
    },
  },
  {
    id: 'retro_television',
    name: 'Retro Television',
    subtitle: 'CRT + Scanlines + Analog Glitch',
    category: 'glitch',
    swatches: ['#081014', '#1e6b6e', '#d9a441'],
    patch: {
      font: 'mono',
      color: '#dffcf5',
      outline_color: '#6ef3d6',
      thickness: 2,
      fill_min: 70,
      fill_max: 100,
      fill_cycles: 1,
      drift: 4,
      pulse: 0.6,
      tilt: 0,
      cycles: 1,
      glow: 45,
      depth: 0,
      background: 'gradient',
      bg_a: '#070e12',
      bg_b: '#143942',
      bg_c: '#264653',
      shimmer: 25,
      light_speed: 1,
      light: 18,
      grain: 20,
      particles: 6,
      vignette: 72,
      effects: [
        fx('analog_glitch', 48, 2, 55),
        fx('rgb_split', 42, 2, 20),
        fx('scanlines', 68, 1, 55),
      ],
    },
  },
  {
    id: 'typographic_chaos',
    name: 'Typographic Chaos',
    subtitle: 'Text Stacking + Stretch + Echo',
    category: 'kinetic',
    swatches: ['#140d10', '#d9480f', '#f4e8d5'],
    patch: {
      font: 'condensed',
      color: '#fff4e6',
      outline_color: '#ff922b',
      thickness: 3,
      fill_min: 20,
      fill_max: 100,
      fill_cycles: 2,
      drift: 16,
      pulse: 2.2,
      tilt: -2,
      cycles: 2,
      glow: 30,
      depth: 0,
      background: 'tornasol',
      bg_a: '#120b0e',
      bg_b: '#6e2310',
      bg_c: '#2b1e36',
      shimmer: 60,
      light_speed: 2,
      light: 28,
      grain: 8,
      particles: 12,
      vignette: 50,
      effects: [
        fx('text_stacking', 78, 1, 55),
        fx('text_stretch', 50, 2, 35),
        fx('text_echo', 62, 2, 50),
      ],
    },
  },
  {
    id: 'neon_nights',
    name: 'Neon Nights',
    subtitle: 'Neon Glow + Text Orbit',
    category: 'liquid',
    swatches: ['#070918', '#2563eb', '#06b6d4'],
    patch: {
      font: 'bold',
      color: '#e0f7ff',
      outline_color: '#38bdf8',
      thickness: 3.5,
      fill_min: 10,
      fill_max: 85,
      fill_cycles: 2,
      drift: 10,
      pulse: 2.0,
      tilt: 0,
      cycles: 1,
      glow: 70,
      depth: 0,
      background: 'tornasol',
      bg_a: '#070918',
      bg_b: '#1d4ed8',
      bg_c: '#0891b2',
      shimmer: 75,
      light_speed: 2,
      light: 35,
      grain: 5,
      particles: 28,
      vignette: 45,
      effects: [fx('neon_glow', 85, 1, 60), fx('text_orbit', 72, 1, 50)],
    },
  },
  {
    id: 'broken_reality',
    name: 'Broken Reality',
    subtitle: 'Text Explosion + Broken Text + RGB',
    category: 'glitch',
    swatches: ['#100b14', '#9d174d', '#f59e0b'],
    patch: {
      font: 'bold',
      color: '#fdf2f8',
      outline_color: '#f472b6',
      thickness: 3,
      fill_min: 50,
      fill_max: 100,
      fill_cycles: 1,
      drift: 6,
      pulse: 1.5,
      tilt: 2,
      cycles: 1,
      glow: 36,
      depth: 4,
      background: 'tornasol',
      bg_a: '#100b14',
      bg_b: '#6b143b',
      bg_c: '#4a2c16',
      shimmer: 60,
      light_speed: 2,
      light: 30,
      grain: 12,
      particles: 20,
      vignette: 52,
      effects: [
        fx('text_explosion', 74, 1, 55),
        fx('broken_text', 42, 2, 40),
        fx('rgb_split', 48, 2, 40),
      ],
    },
  },
  {
    id: 'geometric_identity',
    name: 'Geometric Identity',
    subtitle: 'Double Outline + Metallic Sweep + Grid',
    category: 'pattern',
    swatches: ['#0c0e12', '#334155', '#f1f5f9'],
    patch: {
      font: 'condensed',
      color: '#f1f5f9',
      outline_color: '#cbd5e1',
      thickness: 2.5,
      fill_min: 20,
      fill_max: 95,
      fill_cycles: 1,
      drift: 8,
      pulse: 1.0,
      tilt: 0,
      cycles: 1,
      glow: 20,
      depth: 8,
      background: 'gradient',
      bg_a: '#0c0e12',
      bg_b: '#222b38',
      bg_c: '#3d4c63',
      shimmer: 30,
      light_speed: 1,
      light: 26,
      grain: 4,
      particles: 6,
      vignette: 54,
      effects: [
        fx('double_outline', 80, 1, 55),
        fx('metallic_sweep', 85, 1, 40),
        fx('grid_repeat', 55, 1, 40),
      ],
    },
  },
  {
    id: 'musical_calligram',
    name: 'Musical Calligram',
    subtitle: 'Silueta Guitarra + caligrama + Tornasol',
    category: 'classic',
    swatches: ['#14100d', '#b45309', '#3f6270'],
    patch: {
      font: 'brutalist',
      color: '#f7e7ce',
      outline_color: '#fbbf24',
      thickness: 2,
      fill_min: 70,
      fill_max: 100,
      fill_cycles: 1,
      drift: 8,
      pulse: 1.5,
      tilt: 1.5,
      cycles: 1,
      glow: 34,
      depth: 0,
      background: 'tornasol',
      bg_a: '#14100d',
      bg_b: '#8c4416',
      bg_c: '#31505e',
      shimmer: 70,
      light_speed: 1,
      light: 32,
      grain: 10,
      particles: 22,
      vignette: 48,
      typo_shape: 'guitar',
      typo_fill_mode: 'fill',
      typo_density: 62,
      typo_outline: true,
      effects: [fx('metallic_sweep', 65, 1, 40)],
    },
  },
  {
    id: 'optical_illusion',
    name: 'Optical Illusion',
    subtitle: 'Moiré + Radial Repeat',
    category: 'pattern',
    swatches: ['#090a0c', '#3f4452', '#ffffff'],
    patch: {
      font: 'bold',
      color: '#ffffff',
      outline_color: '#e2e8f0',
      thickness: 2,
      fill_min: 70,
      fill_max: 100,
      fill_cycles: 1,
      drift: 0,
      pulse: 1.2,
      tilt: 0,
      cycles: 1,
      glow: 15,
      depth: 0,
      background: 'solid',
      bg_a: '#090a0c',
      bg_b: '#1f232b',
      bg_c: '#3b4252',
      shimmer: 10,
      light_speed: 1,
      light: 12,
      grain: 3,
      particles: 0,
      vignette: 58,
      effects: [fx('radial_repeat', 78, 1, 60), fx('moire', 62, 1, 60)],
    },
  },
  {
    id: 'editorial_motion',
    name: 'Editorial Motion',
    subtitle: 'Marquee + Striped Text + Serif',
    category: 'kinetic',
    swatches: ['#12110f', '#785a3a', '#f2e4ce'],
    patch: {
      font: 'serif',
      color: '#f5e9d6',
      outline_color: '#e2c598',
      thickness: 2,
      fill_min: 75,
      fill_max: 100,
      fill_cycles: 1,
      drift: 4,
      pulse: 0.6,
      tilt: 0,
      cycles: 1,
      glow: 18,
      depth: 0,
      background: 'gradient',
      bg_a: '#12110f',
      bg_b: '#3b2d1f',
      bg_c: '#5e4730',
      shimmer: 30,
      light_speed: 1,
      light: 20,
      grain: 14,
      particles: 6,
      vignette: 56,
      effects: [fx('striped_text', 70, 1, 45), fx('text_marquee', 82, 1, 50)],
    },
  },
  {
    id: 'psychedelic_flow',
    name: 'Psychedelic Flow',
    subtitle: 'Kaleidoscope + Holographic + Ripple',
    category: 'liquid',
    swatches: ['#0f071f', '#9333ea', '#06b6d4'],
    patch: {
      font: 'bold',
      color: '#ffffff',
      outline_color: '#f0abfc',
      thickness: 3,
      fill_min: 45,
      fill_max: 100,
      fill_cycles: 2,
      drift: 14,
      pulse: 2.5,
      tilt: 3,
      cycles: 1,
      glow: 48,
      depth: 0,
      background: 'tornasol',
      bg_a: '#0f071f',
      bg_b: '#6d28d9',
      bg_c: '#0891b2',
      shimmer: 95,
      light_speed: 2,
      light: 45,
      grain: 4,
      particles: 26,
      vignette: 40,
      effects: [
        fx('holographic', 88, 2, 70),
        fx('water_ripple', 45, 1, 55),
        fx('kaleidoscope', 82, 1, 50),
      ],
    },
  },
  {
    id: 'digital_acceleration',
    name: 'Digital Acceleration',
    subtitle: 'Speed Ramp + Motion Blur + Tunnel',
    category: 'kinetic',
    swatches: ['#090d16', '#0284c7', '#e0f2fe'],
    patch: {
      font: 'condensed',
      color: '#e0f2fe',
      outline_color: '#38bdf8',
      thickness: 3,
      fill_min: 10,
      fill_max: 95,
      fill_cycles: 2,
      drift: 12,
      pulse: 3.0,
      tilt: 0,
      cycles: 2,
      glow: 42,
      depth: 0,
      background: 'tornasol',
      bg_a: '#090d16',
      bg_b: '#0c4a6e',
      bg_c: '#1e3a5f',
      shimmer: 55,
      light_speed: 2,
      light: 36,
      grain: 5,
      particles: 18,
      vignette: 52,
      effects: [
        fx('speed_ramp', 82, 1, 55),
        fx('text_tunnel', 80, 1, 65),
        fx('motion_blur', 60, 1, 25),
      ],
    },
  },
  {
    id: 'dot_universe',
    name: 'Dot Universe',
    subtitle: 'Halftone + Text Orbit + Partículas',
    category: 'classic',
    swatches: ['#0b0c10', '#d97706', '#fef3c7'],
    patch: {
      font: 'bold',
      color: '#fef3c7',
      outline_color: '#f59e0b',
      thickness: 2,
      fill_min: 65,
      fill_max: 100,
      fill_cycles: 1,
      drift: 10,
      pulse: 1.5,
      tilt: 0,
      cycles: 1,
      glow: 30,
      depth: 0,
      background: 'tornasol',
      bg_a: '#0b0c10',
      bg_b: '#78350f',
      bg_c: '#1e293b',
      shimmer: 50,
      light_speed: 1,
      light: 26,
      grain: 8,
      particles: 46,
      vignette: 54,
      effects: [fx('halftone', 85, 1, 45), fx('text_orbit', 68, 1, 60)],
    },
  },
  {
    id: 'chrome_sphere',
    name: 'Chrome Sphere',
    subtitle: 'Esfera 3D cromada + anillos orbitales',
    category: '3d',
    swatches: ['#090c14', '#4b6584', '#f5d0a9'],
    patch: {
      font: 'bold',
      color: '#f8fafc',
      outline_color: '#fbbf24',
      thickness: 3,
      fill_min: 75,
      fill_max: 100,
      fill_cycles: 1,
      drift: 10,
      pulse: 1.4,
      tilt: 0,
      cycles: 1,
      glow: 36,
      depth: 0,
      background: 'tornasol',
      bg_a: '#090c14',
      bg_b: '#2b4263',
      bg_c: '#7a4924',
      shimmer: 68,
      light_speed: 1,
      light: 35,
      grain: 6,
      particles: 18,
      vignette: 50,
      mode_3d: 'sphere',
      material_3d: 'chrome',
      spin_3d: 1,
      tilt_3d: 18,
      repeat_3d: 3,
      scale_3d: 105,
      effects: [fx('metallic_sweep', 70, 1, 45)],
    },
  },
  {
    id: 'stage_cube_3d',
    name: 'Stage Cube 3D',
    subtitle: 'Cubo escénico LED neón + RGB Split',
    category: '3d',
    swatches: ['#080a16', '#2563eb', '#38bdf8'],
    patch: {
      font: 'brutalist',
      color: '#e0f7ff',
      outline_color: '#38bdf8',
      thickness: 3,
      fill_min: 65,
      fill_max: 100,
      fill_cycles: 1,
      drift: 12,
      pulse: 1.6,
      tilt: 0,
      cycles: 1,
      glow: 58,
      depth: 0,
      background: 'tornasol',
      bg_a: '#080a16',
      bg_b: '#1d4ed8',
      bg_c: '#0e7490',
      shimmer: 60,
      light_speed: 1,
      light: 30,
      grain: 7,
      particles: 22,
      vignette: 52,
      mode_3d: 'cube',
      material_3d: 'neon',
      spin_3d: 1,
      tilt_3d: 22,
      repeat_3d: 2,
      scale_3d: 104,
      effects: [fx('neon_glow', 72, 1, 55), fx('rgb_split', 34, 1, 22)],
    },
  },
  {
    id: 'ribbon_orbit_3d',
    name: 'Ribbon Orbit 3D',
    subtitle: 'Cinta 3D holográfica envolvente',
    category: '3d',
    swatches: ['#10091c', '#9333ea', '#f59e0b'],
    patch: {
      font: 'wide',
      color: '#fff7ed',
      outline_color: '#f59e0b',
      thickness: 2.5,
      fill_min: 80,
      fill_max: 100,
      fill_cycles: 1,
      drift: 10,
      pulse: 1.2,
      tilt: 0,
      cycles: 1,
      glow: 44,
      depth: 0,
      background: 'tornasol',
      bg_a: '#10091c',
      bg_b: '#6d28d9',
      bg_c: '#9a3412',
      shimmer: 78,
      light_speed: 2,
      light: 34,
      grain: 6,
      particles: 20,
      vignette: 48,
      mode_3d: 'ribbon',
      material_3d: 'glass',
      spin_3d: 1,
      tilt_3d: 16,
      repeat_3d: 3,
      scale_3d: 106,
      effects: [fx('holographic', 78, 1, 60)],
    },
  },
  {
    id: 'editorial_poster',
    name: 'Editorial Poster',
    subtitle: '3 capas independientes + fuentes mixtas',
    category: 'classic',
    swatches: ['#110e10', '#d97706', '#f4e8d5'],
    patch: {
      font: 'brutalist',
      color: '#f4e8d5',
      outline_color: '#f59e0b',
      thickness: 3,
      fill_min: 10,
      fill_max: 100,
      fill_cycles: 1,
      drift: 10,
      pulse: 1.4,
      tilt: 0,
      cycles: 1,
      glow: 32,
      depth: 0,
      background: 'tornasol',
      bg_a: '#110e10',
      bg_b: '#8a3e18',
      bg_c: '#2d4756',
      shimmer: 64,
      light_speed: 1,
      light: 32,
      grain: 11,
      particles: 16,
      vignette: 52,
      text_layers: [
        createTextLayer(
          {
            id: 'ed_1',
            text: 'NACHO',
            x: 50,
            y: 28,
            scale: 46,
            font: 'brutalist',
            color: '#fff4e0',
            outlineColor: '#fbbf24',
            thickness: 3,
            tracking: 4,
            phaseOffset: 0,
          },
          0
        ),
        createTextLayer(
          {
            id: 'ed_2',
            text: 'QUIRARTE',
            x: 50,
            y: 57,
            scale: 38,
            font: 'serif',
            slant: -8,
            color: '#f59e0b',
            outlineColor: '#fff4e0',
            thickness: 2.5,
            tracking: 6,
            phaseOffset: 28,
          },
          1
        ),
        createTextLayer(
          {
            id: 'ed_3',
            text: 'LIVE SESSION · TOUR',
            x: 50,
            y: 80,
            scale: 15,
            font: 'mono',
            color: '#cbd5e1',
            outlineColor: '#f59e0b',
            thickness: 1.5,
            tracking: 22,
            opacity: 88,
            phaseOffset: 55,
          },
          2
        ),
      ],
      effects: [fx('metallic_sweep', 58, 1, 42)],
    },
  },
  {
    id: 'aurora_cinema_hd',
    name: 'Aurora Cinema HD',
    category: 'classic',
    subtitle: 'Fondo GPU aurora con bloom óptico HDR, halación 35mm y gradación cine.',
    swatches: ['#070b14', '#0f766e', '#f59e0b'],
    patch: {
      font: 'wide',
      scale: 78,
      tracking: 4,
      line_gap: -4,
      thickness: 3,
      color: '#fff6e6',
      outline_color: '#ffd089',
      fill_min: 18,
      fill_max: 98,
      fill_cycles: 1,
      drift: 10,
      pulse: 1.4,
      cycles: 1,
      glow: 44,
      depth: 0,
      background: 'aurora',
      bg_a: '#070b14',
      bg_b: '#0d5e58',
      bg_c: '#f59e0b',
      shimmer: 72,
      light_speed: 1,
      light: 30,
      grain: 11,
      particles: 22,
      vignette: 56,
      bloom: 56,
      halation: 32,
      color_grade: 'cinema',
      effects: [fx('metallic_sweep', 52, 1, 48)],
    },
  },
  {
    id: 'concert_laser_3d',
    name: 'Concert Laser 3D',
    category: '3d',
    subtitle: 'Monolito 3D cromado sobre haces láser GPU con bloom y oro escénico.',
    swatches: ['#09090d', '#e59938', '#38bdf8'],
    patch: {
      font: 'brutalist',
      scale: 76,
      thickness: 3,
      color: '#fff5e2',
      outline_color: '#f59e0b',
      fill_min: 35,
      fill_max: 100,
      fill_cycles: 1,
      drift: 6,
      pulse: 1,
      cycles: 1,
      glow: 48,
      depth: 0,
      background: 'laser',
      bg_a: '#09090d',
      bg_b: '#e59938',
      bg_c: '#38bdf8',
      shimmer: 82,
      light_speed: 1,
      light: 44,
      grain: 9,
      particles: 28,
      vignette: 56,
      mode_3d: 'monolith',
      material_3d: 'chrome',
      spin_3d: 1,
      tilt_3d: 16,
      repeat_3d: 1,
      scale_3d: 106,
      bloom: 72,
      halation: 26,
      color_grade: 'amber',
      effects: [],
    },
  },
  {
    id: 'liquid_obsidian',
    name: 'Liquid Obsidian',
    category: 'liquid',
    subtitle: 'Cromo líquido sobre seda GPU obsidiana con bloom HDR y terciopelo nocturno.',
    swatches: ['#0b0811', '#7c3aed', '#f59e0b'],
    patch: {
      font: 'bold',
      scale: 80,
      tracking: 2,
      thickness: 3,
      color: '#f5f0ff',
      outline_color: '#e9d5ff',
      fill_min: 22,
      fill_max: 98,
      fill_cycles: 1,
      drift: 11,
      pulse: 1.5,
      cycles: 1,
      glow: 42,
      depth: 0,
      background: 'silk',
      bg_a: '#0b0811',
      bg_b: '#7c3aed',
      bg_c: '#f59e0b',
      shimmer: 76,
      light_speed: 1,
      light: 34,
      grain: 10,
      particles: 18,
      vignette: 58,
      bloom: 55,
      halation: 30,
      color_grade: 'velvet',
      effects: [fx('liquid_chrome', 68, 1, 50)],
    },
  },
  {
    id: 'bass_shockwave',
    name: 'Bass Shockwave',
    category: 'glitch',
    subtitle: 'Audio-reactivo 124 BPM · Láser GPU + RGB Split + Bloom al golpe de bombo.',
    swatches: ['#09090f', '#f43f5e', '#38bdf8'],
    patch: {
      font: 'brutalist',
      scale: 80,
      tracking: 3,
      thickness: 3,
      color: '#fff5f7',
      outline_color: '#fb7185',
      fill_min: 30,
      fill_max: 100,
      fill_cycles: 1,
      drift: 6,
      pulse: 1,
      cycles: 1,
      glow: 44,
      depth: 0,
      background: 'laser',
      bg_a: '#09090f',
      bg_b: '#f43f5e',
      bg_c: '#38bdf8',
      shimmer: 78,
      light_speed: 1,
      light: 35,
      grain: 11,
      particles: 24,
      vignette: 54,
      bloom: 52,
      halation: 26,
      color_grade: 'cyber',
      audio_mode: 'bpm',
      audio_bpm: 124,
      audio_groove: 'club',
      audio_sensitivity: 82,
      audio_smoothing: 38,
      audio_target_scale: 85,
      audio_target_glow: 78,
      audio_target_effects: 75,
      effects: [fx('rgb_split', 42, 1, 55), fx('broken_text', 28, 1, 45)],
    },
  },
  {
    id: 'club_pulse_3d',
    name: 'Club Pulse 3D',
    category: '3d',
    subtitle: 'Audio-reactivo 128 BPM · Toroide 3D cromado + Prisma GPU + pulso musical.',
    swatches: ['#080a14', '#8b5cf6', '#f59e0b'],
    patch: {
      font: 'wide',
      scale: 76,
      thickness: 3,
      color: '#fff8ec',
      outline_color: '#f59e0b',
      fill_min: 40,
      fill_max: 100,
      fill_cycles: 1,
      drift: 5,
      pulse: 1,
      cycles: 1,
      glow: 40,
      depth: 0,
      background: 'prism',
      bg_a: '#080a14',
      bg_b: '#8b5cf6',
      bg_c: '#f59e0b',
      shimmer: 80,
      light_speed: 1,
      light: 32,
      grain: 8,
      particles: 22,
      vignette: 50,
      mode_3d: 'torus',
      material_3d: 'chrome',
      spin_3d: 1,
      tilt_3d: 18,
      repeat_3d: 2,
      scale_3d: 104,
      bloom: 48,
      halation: 22,
      color_grade: 'velvet',
      audio_mode: 'bpm',
      audio_bpm: 128,
      audio_groove: 'club',
      audio_sensitivity: 78,
      audio_smoothing: 42,
      audio_target_scale: 80,
      audio_target_glow: 75,
      audio_target_effects: 55,
      effects: [fx('metallic_sweep', 45, 1, 40)],
    },
  },
  // Phase 7 — Modern Editorial Pro Presets
  {
    id: 'haute_couture',
    name: 'Haute Couture',
    category: 'editorial',
    subtitle: 'Editorial Didone + Foil Oro + Papel Algodón + Folio de revista.',
    swatches: ['#12100e', '#d8b474', '#f7f2e8'],
    patch: {
      font: 'didone',
      text_weight: 800,
      text_case: 'upper',
      tracking: 8,
      line_gap: -4,
      scale: 74,
      thickness: 1,
      color: '#f5ecdc',
      outline_color: '#d8b474',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 4,
      pulse: 0.6,
      cycles: 1,
      glow: 18,
      depth: 0,
      background: 'silk',
      bg_a: '#100e0d',
      bg_b: '#2b221a',
      bg_c: '#6e5638',
      shimmer: 42,
      light_speed: 1,
      light: 22,
      grain: 6,
      particles: 0,
      vignette: 42,
      bloom: 24,
      halation: 14,
      color_grade: 'alabaster_warm',
      effects: [
        fx('metallic_foil', 86, 1, 22),
        fx('studio_shadow', 55, 1, 45),
        fx('paper_grain', 44, 1, 58),
        fx('editorial_frame', 74, 1, 42),
      ],
    },
  },
  {
    id: 'vogue_noir',
    name: 'Vogue Noir',
    category: 'editorial',
    subtitle: 'Plata-gelatina B&N + Tilt-Shift óptico + Relieve Letterpress + Halación.',
    swatches: ['#09090b', '#e5e5e7', '#71717a'],
    patch: {
      font: 'luxury',
      text_weight: 700,
      text_case: 'upper',
      tracking: 12,
      line_gap: 2,
      scale: 76,
      thickness: 0,
      color: '#f6f6f7',
      outline_color: '#ffffff',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 5,
      pulse: 0.8,
      cycles: 1,
      glow: 14,
      depth: 0,
      background: 'gradient',
      bg_a: '#070709',
      bg_b: '#1f2025',
      bg_c: '#0b0b0e',
      shimmer: 28,
      light_speed: 1,
      light: 28,
      grain: 11,
      particles: 0,
      vignette: 56,
      bloom: 28,
      halation: 26,
      color_grade: 'vogue_mono',
      effects: [
        fx('letterpress_emboss', 76, 1, 48),
        fx('tilt_shift', 64, 1, 46),
        fx('paper_grain', 38, 1, 35),
        fx('editorial_frame', 62, 1, 36),
      ],
    },
  },
  {
    id: 'galeria_suiza',
    name: 'Galería Suiza',
    category: 'editorial',
    subtitle: 'Retícula Suiza + capas asimétricas + Sombra de Estudio + Alabastro.',
    swatches: ['#f4efe6', '#1c1917', '#b45309'],
    patch: {
      font: 'bold',
      text_case: 'upper',
      scale: 72,
      thickness: 0,
      color: '#191716',
      outline_color: '#9a3412',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 3,
      pulse: 0.4,
      cycles: 1,
      glow: 0,
      depth: 0,
      background: 'solid',
      bg_a: '#efe9de',
      bg_b: '#d6ccbc',
      bg_c: '#9a3412',
      shimmer: 12,
      light_speed: 1,
      light: 10,
      grain: 5,
      particles: 0,
      vignette: 18,
      bloom: 0,
      halation: 0,
      color_grade: 'alabaster_warm',
      text_layers: [
        createTextLayer({
          id: 'ed_swiss_1',
          text: 'VOL. 07 · COLECCIÓN',
          x: 50,
          y: 23,
          scale: 14,
          font: 'mono',
          weight: 500,
          tracking: 16,
          color: '#78350f',
          outlineColor: '#78350f',
          thickness: 0,
          phaseOffset: 0,
        }),
        createTextLayer({
          id: 'ed_swiss_2',
          text: 'ATELIER',
          x: 50,
          y: 50,
          scale: 66,
          font: 'didone',
          weight: 800,
          tracking: 4,
          color: '#181615',
          outlineColor: '#181615',
          thickness: 0,
          phaseOffset: 12,
        }),
        createTextLayer({
          id: 'ed_swiss_3',
          text: 'EDICIÓN ESPECIAL',
          x: 50,
          y: 77,
          scale: 16,
          font: 'condensed',
          weight: 700,
          tracking: 18,
          color: '#9a3412',
          outlineColor: '#9a3412',
          thickness: 0,
          phaseOffset: 24,
        }),
      ],
      effects: [
        fx('studio_shadow', 42, 1, 35),
        fx('editorial_grid', 56, 1, 55),
        fx('paper_grain', 52, 1, 65),
        fx('editorial_frame', 78, 1, 40),
      ],
    },
  },
  {
    id: 'revista_milan',
    name: 'Revista Milán',
    category: 'editorial',
    subtitle: 'Máscara Cortina + Foil Plata + Seda GPU + Editorial Chrome.',
    swatches: ['#0c0f15', '#d9dee6', '#94a3b8'],
    patch: {
      font: 'didone',
      text_weight: 800,
      text_case: 'upper',
      tracking: 10,
      scale: 76,
      thickness: 1,
      color: '#eef2f7',
      outline_color: '#cbd5e1',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 4,
      pulse: 0.6,
      cycles: 1,
      glow: 20,
      depth: 0,
      background: 'silk',
      bg_a: '#090c12',
      bg_b: '#1f2937',
      bg_c: '#64748b',
      shimmer: 52,
      light_speed: 1,
      light: 26,
      grain: 6,
      particles: 0,
      vignette: 44,
      bloom: 26,
      halation: 10,
      color_grade: 'editorial_chrome',
      effects: [
        fx('metallic_foil', 88, 1, 88),
        fx('curtain_reveal', 68, 1, 44),
        fx('paper_grain', 34, 1, 32),
        fx('editorial_frame', 66, 1, 45),
      ],
    },
  },
  {
    id: 'monografia_3d',
    name: 'Monografía 3D',
    category: 'editorial',
    subtitle: 'Monolito 3D cristal/cromo de galería + Papel Algodón + Folio.',
    swatches: ['#151210', '#e5c89b', '#a89f91'],
    patch: {
      font: 'luxury',
      text_weight: 700,
      text_case: 'upper',
      tracking: 8,
      scale: 74,
      thickness: 1,
      color: '#f8f2e6',
      outline_color: '#d8b474',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 3,
      pulse: 0.5,
      cycles: 1,
      glow: 16,
      depth: 0,
      background: 'gradient',
      bg_a: '#12100f',
      bg_b: '#2e2620',
      bg_c: '#171412',
      shimmer: 35,
      light_speed: 1,
      light: 22,
      grain: 7,
      particles: 0,
      vignette: 46,
      mode_3d: 'monolith',
      material_3d: 'chrome',
      spin_3d: 1,
      tilt_3d: 12,
      repeat_3d: 1,
      scale_3d: 102,
      bloom: 22,
      halation: 12,
      color_grade: 'alabaster_warm',
      effects: [
        fx('metallic_foil', 65, 1, 30),
        fx('paper_grain', 40, 1, 55),
        fx('editorial_frame', 72, 1, 38),
      ],
    },
  },
  {
    id: 'poster_bienal',
    name: 'Póster Bienal',
    category: 'editorial',
    subtitle: 'Duotono Editorial terracota/tinta + Letterpress + Retícula Suiza.',
    swatches: ['#1c1412', '#c85a32', '#f3e5d0'],
    patch: {
      font: 'brutalist',
      text_case: 'upper',
      tracking: 4,
      line_gap: -10,
      scale: 82,
      thickness: 2,
      color: '#f5e7d3',
      outline_color: '#d97745',
      fill_min: 92,
      fill_max: 100,
      fill_cycles: 1,
      drift: 6,
      pulse: 0.8,
      cycles: 1,
      glow: 12,
      depth: 0,
      background: 'aurora',
      bg_a: '#160f0d',
      bg_b: '#7c2d12',
      bg_c: '#d97745',
      shimmer: 48,
      light_speed: 1,
      light: 24,
      grain: 9,
      particles: 0,
      vignette: 40,
      bloom: 18,
      halation: 16,
      color_grade: 'none',
      effects: [
        fx('letterpress_emboss', 72, 1, 50),
        fx('editorial_grid', 48, 1, 45),
        fx('editorial_duotone', 78, 1, 28),
        fx('paper_grain', 46, 1, 60),
        fx('editorial_frame', 70, 1, 42),
      ],
    },
  },
  {
    id: 'editorial_cutout',
    name: 'Calado Editorial',
    category: 'editorial',
    subtitle: 'Máscara de texto calada (Knockout) sobre placa alabastro con aurora viva.',
    swatches: ['#f1ebe0', '#c26d2d', '#1c3d4a'],
    patch: {
      font: 'brutalist',
      text_case: 'upper',
      tracking: 3,
      line_gap: -10,
      scale: 84,
      thickness: 1.5,
      color: '#f7f2e8',
      outline_color: '#1b1917',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 4,
      pulse: 0.6,
      cycles: 1,
      glow: 0,
      depth: 0,
      background: 'aurora',
      bg_a: '#0b141c',
      bg_b: '#c85a2a',
      bg_c: '#2a7f8e',
      shimmer: 86,
      light_speed: 1,
      light: 42,
      grain: 8,
      particles: 16,
      vignette: 26,
      bloom: 14,
      halation: 10,
      color_grade: 'alabaster_warm',
      text_mask_source: 'backdrop',
      text_mask_mode: 'knockout',
      text_mask_matte_color: '#f1ebe0',
      text_mask_opacity: 96,
      text_mask_motion: 20,
      effects: [fx('paper_grain', 42, 1, 60), fx('editorial_frame', 76, 1, 42)],
    },
  },
  {
    id: 'prism_mask',
    name: 'Máscara Cromática',
    category: 'editorial',
    subtitle: 'Clipping Mask de flujo cromático animado dentro de letras Didone.',
    swatches: ['#0c0c10', '#d8a35d', '#6388a8'],
    patch: {
      font: 'didone',
      text_weight: 800,
      text_case: 'upper',
      tracking: 8,
      line_gap: -6,
      scale: 80,
      thickness: 1.5,
      color: '#f5ecdc',
      outline_color: '#e6c896',
      fill_min: 100,
      fill_max: 100,
      fill_cycles: 1,
      drift: 6,
      pulse: 0.8,
      cycles: 1,
      glow: 20,
      depth: 0,
      background: 'gradient',
      bg_a: '#0b0b0e',
      bg_b: '#c98842',
      bg_c: '#4c7596',
      shimmer: 35,
      light_speed: 1,
      light: 20,
      grain: 7,
      particles: 0,
      vignette: 52,
      bloom: 24,
      halation: 16,
      color_grade: 'editorial_chrome',
      text_mask_source: 'gradient_flow',
      text_mask_mode: 'inside',
      text_mask_scale: 120,
      text_mask_rotation: 28,
      text_mask_opacity: 100,
      text_mask_motion: 65,
      effects: [fx('studio_shadow', 52, 1, 42), fx('editorial_frame', 66, 1, 40)],
    },
  },
];

export interface ResolutionOption {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const RESOLUTION_PRESETS: ResolutionOption[] = [
  { id: '1080p', label: 'Full HD 16:9 (1920×1080)', width: 1920, height: 1080 },
  { id: '720p', label: 'HD 16:9 (1280×720)', width: 1280, height: 720 },
  { id: '4k', label: '4K UHD (3840×2160)', width: 3840, height: 2160 },
  { id: 'square', label: 'Cuadrado 1:1 (1080×1080)', width: 1080, height: 1080 },
  { id: 'vertical', label: 'Vertical 9:16 (1080×1920)', width: 1080, height: 1920 },
  { id: 'gif_fast', label: 'Compacto GIF (640×360)', width: 640, height: 360 },
];

export interface PortableProject {
  schema: 1;
  name: string;
  config: StudioConfig;
  assets: {
    logoDataUrl?: string;
    logoName?: string;
    fontDataUrl?: string;
    fontName?: string;
    bgImageDataUrl?: string;
    bgImageName?: string;
    textMaskDataUrl?: string;
    textMaskName?: string;
    imageLayerAssets?: Record<string, string>;
  };
}

export function serializeProject(project: PortableProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseProjectJson(text: string): PortableProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no contiene JSON válido.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estructura de proyecto inválida.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== 1) {
    throw new Error('Versión de esquema de proyecto no soportada (se espera schema: 1).');
  }
  if (!obj.config || typeof obj.config !== 'object') {
    throw new Error('El proyecto no incluye configuración.');
  }
  const normalized = normalizeConfig(obj.config as Record<string, unknown>);
  const rawAssets = (obj.assets && typeof obj.assets === 'object' ? obj.assets : {}) as Record<string, unknown>;

  const assets: PortableProject['assets'] = {};
  if (typeof rawAssets.logoDataUrl === 'string' && rawAssets.logoDataUrl.startsWith('data:image/')) {
    assets.logoDataUrl = rawAssets.logoDataUrl;
    assets.logoName = typeof rawAssets.logoName === 'string' ? rawAssets.logoName.slice(0, 80) : 'logo.png';
  }
  if (typeof rawAssets.fontDataUrl === 'string' && rawAssets.fontDataUrl.startsWith('data:')) {
    assets.fontDataUrl = rawAssets.fontDataUrl;
    assets.fontName = typeof rawAssets.fontName === 'string' ? rawAssets.fontName.slice(0, 80) : 'custom.ttf';
  }
  if (
    typeof rawAssets.bgImageDataUrl === 'string' &&
    rawAssets.bgImageDataUrl.startsWith('data:image/')
  ) {
    assets.bgImageDataUrl = rawAssets.bgImageDataUrl;
    assets.bgImageName =
      typeof rawAssets.bgImageName === 'string' ? rawAssets.bgImageName.slice(0, 80) : 'fondo.jpg';
  }
  if (
    typeof rawAssets.textMaskDataUrl === 'string' &&
    rawAssets.textMaskDataUrl.startsWith('data:image/')
  ) {
    assets.textMaskDataUrl = rawAssets.textMaskDataUrl;
    assets.textMaskName =
      typeof rawAssets.textMaskName === 'string' ? rawAssets.textMaskName.slice(0, 80) : 'mascara.jpg';
  }
  if (rawAssets.imageLayerAssets && typeof rawAssets.imageLayerAssets === 'object') {
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawAssets.imageLayerAssets as Record<string, unknown>)) {
      if (typeof v === 'string' && v.startsWith('data:image/')) {
        map[k.slice(0, 48)] = v;
      }
    }
    if (Object.keys(map).length > 0) {
      assets.imageLayerAssets = map;
    }
  }

  return {
    schema: 1,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 60) : 'Proyecto importado',
    config: normalized,
    assets,
  };
}

export function fontStackForBuiltin(font: BuiltinFont): string {
  switch (font) {
    case 'condensed':
      return '"Oswald", "Arial Narrow", sans-serif';
    case 'serif':
      return '"Playfair Display", Georgia, serif';
    case 'didone':
      return '"Bodoni Moda", "Playfair Display", Georgia, serif';
    case 'luxury':
      return '"Cormorant Garamond", "Playfair Display", Georgia, serif';
    case 'mono':
      return '"JetBrains Mono", "Courier New", monospace';
    case 'wide':
      return '"Syne", "Outfit", sans-serif';
    case 'retro':
      return '"Bungee", "Archivo Black", sans-serif';
    case 'brutalist':
      return '"Anton", "Oswald", sans-serif';
    case 'cyber':
      return '"Orbitron", "JetBrains Mono", sans-serif';
    case 'script':
      return '"Pacifico", Georgia, cursive';
    case 'pixel':
      return '"Press Start 2P", "JetBrains Mono", monospace';
    case 'bold':
    default:
      return '"Archivo Black", "Outfit", Arial, sans-serif';
  }
}
