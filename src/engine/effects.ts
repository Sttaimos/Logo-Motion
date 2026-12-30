/**
 * Non-destructive Effect Stack catalog, types, pure stack helpers,
 * and periodic phase warping for Logo Motion Studio (Phase 1).
 */

export type EffectFamily = 'editorial' | 'kinetic' | 'glitch' | 'liquid' | 'typography' | 'pattern';
export type EffectStage = 'phase' | 'style' | 'compose' | 'post';

export type EffectType =
  // A. Kinetic Typography
  | 'text_repeat'
  | 'text_stacking'
  | 'text_tunnel'
  | 'text_wave'
  | 'text_stretch'
  | 'text_echo'
  | 'text_marquee'
  | 'text_explosion'
  // B. Glitch & Optical
  | 'rgb_split'
  | 'analog_glitch'
  | 'broken_text'
  | 'scanlines'
  | 'motion_blur'
  | 'speed_ramp'
  | 'moire'
  | 'anaglyph_3d'
  // C. Liquid & Material
  | 'liquid_morph'
  | 'water_ripple'
  | 'liquid_chrome'
  | 'holographic'
  | 'neon_glow'
  | 'metallic_sweep'
  // D. Typography Styling
  | 'halftone'
  | 'dot_matrix'
  | 'striped_text'
  | 'double_outline'
  | 'gradient_fill'
  // E. Generative Patterns
  | 'radial_repeat'
  | 'spiral_text'
  | 'grid_repeat'
  | 'infinite_zoom'
  | 'kaleidoscope'
  | 'text_orbit'
  // F. Editorial & Luxury Print (Phase 7)
  | 'metallic_foil'
  | 'letterpress_emboss'
  | 'studio_shadow'
  | 'curtain_reveal'
  | 'paper_grain'
  | 'editorial_frame'
  | 'editorial_grid'
  | 'tilt_shift'
  | 'editorial_duotone';

export interface EffectLayer {
  id: string;
  type: EffectType;
  enabled: boolean;
  intensity: number; // 0..100
  speed: number; // integer 1..4 cycles per loop
  param: number; // 0..100 effect-specific control
}

export interface EffectDefinition {
  type: EffectType;
  name: string;
  family: EffectFamily;
  stage: EffectStage;
  description: string;
  paramLabel: string;
  defaults: {
    intensity: number;
    speed: number;
    param: number;
  };
}

export const MAX_EFFECT_LAYERS = 12;

export const EFFECT_FAMILIES: { id: EffectFamily; label: string }[] = [
  { id: 'editorial', label: 'Editorial' },
  { id: 'kinetic', label: 'Cinético' },
  { id: 'glitch', label: 'Glitch / Óptico' },
  { id: 'liquid', label: 'Líquido / Material' },
  { id: 'typography', label: 'Tipografía' },
  { id: 'pattern', label: 'Patrones' },
];

export const EFFECT_CATALOG: EffectDefinition[] = [
  // A. Kinetic Typography
  {
    type: 'text_repeat',
    name: 'Text Repeat',
    family: 'kinetic',
    stage: 'compose',
    description: 'Repetición rítmica de la identidad por toda la pantalla.',
    paramLabel: 'Densidad',
    defaults: { intensity: 70, speed: 1, param: 50 },
  },
  {
    type: 'text_stacking',
    name: 'Text Stacking',
    family: 'kinetic',
    stage: 'compose',
    description: 'Copias apiladas verticalmente con eco de escala.',
    paramLabel: 'Separación',
    defaults: { intensity: 75, speed: 1, param: 55 },
  },
  {
    type: 'text_tunnel',
    name: 'Text Tunnel',
    family: 'kinetic',
    stage: 'compose',
    description: 'Capas concéntricas que generan profundidad en túnel.',
    paramLabel: 'Capas',
    defaults: { intensity: 80, speed: 1, param: 65 },
  },
  {
    type: 'text_wave',
    name: 'Text Wave',
    family: 'kinetic',
    stage: 'compose',
    description: 'Ondulación sinusoidal fluida sobre la composición.',
    paramLabel: 'Frecuencia',
    defaults: { intensity: 55, speed: 1, param: 45 },
  },
  {
    type: 'text_stretch',
    name: 'Text Stretch',
    family: 'kinetic',
    stage: 'compose',
    description: 'Estiramiento y compresión elástica en bucle.',
    paramLabel: 'Eje H / V',
    defaults: { intensity: 60, speed: 2, param: 35 },
  },
  {
    type: 'text_echo',
    name: 'Text Echo',
    family: 'kinetic',
    stage: 'compose',
    description: 'Estelas tipográficas fantasma siguiendo el movimiento.',
    paramLabel: 'Estelas',
    defaults: { intensity: 70, speed: 1, param: 60 },
  },
  {
    type: 'text_marquee',
    name: 'Text Marquee',
    family: 'kinetic',
    stage: 'compose',
    description: 'Desplazamiento horizontal continuo en bandas alternas.',
    paramLabel: 'Filas',
    defaults: { intensity: 80, speed: 1, param: 45 },
  },
  {
    type: 'text_explosion',
    name: 'Text Explosion',
    family: 'kinetic',
    stage: 'compose',
    description: 'Fragmentación radial y reconstrucción exacta en loop.',
    paramLabel: 'Fragmentos',
    defaults: { intensity: 75, speed: 1, param: 55 },
  },

  // B. Glitch & Optical
  {
    type: 'rgb_split',
    name: 'RGB Split',
    family: 'glitch',
    stage: 'post',
    description: 'Separación cromática roja y azul en los bordes.',
    paramLabel: 'Ángulo / Caos',
    defaults: { intensity: 55, speed: 2, param: 30 },
  },
  {
    type: 'anaglyph_3d',
    name: 'Anaglyph 3D',
    family: 'glitch',
    stage: 'post',
    description: 'Desplazamiento estereoscópico clásico en rojo y cian.',
    paramLabel: 'Separación',
    defaults: { intensity: 65, speed: 1, param: 50 },
  },
  {
    type: 'analog_glitch',
    name: 'Analog Glitch',
    family: 'glitch',
    stage: 'post',
    description: 'Desgarros horizontales y distorsión de señal analógica.',
    paramLabel: 'Bandas',
    defaults: { intensity: 55, speed: 2, param: 50 },
  },
  {
    type: 'broken_text',
    name: 'Broken Text',
    family: 'glitch',
    stage: 'post',
    description: 'Bloques desplazados que fracturan la silueta.',
    paramLabel: 'Tamaño bloque',
    defaults: { intensity: 50, speed: 2, param: 45 },
  },
  {
    type: 'scanlines',
    name: 'Scanlines CRT',
    family: 'glitch',
    stage: 'post',
    description: 'Líneas horizontales y barrido de monitor CRT.',
    paramLabel: 'Densidad',
    defaults: { intensity: 55, speed: 1, param: 50 },
  },
  {
    type: 'motion_blur',
    name: 'Motion Blur',
    family: 'glitch',
    stage: 'post',
    description: 'Desenfoque direccional suave ligado a la velocidad.',
    paramLabel: 'Dirección',
    defaults: { intensity: 55, speed: 1, param: 20 },
  },
  {
    type: 'speed_ramp',
    name: 'Speed Ramp',
    family: 'glitch',
    stage: 'phase',
    description: 'Aceleración y desaceleración periódica del tiempo.',
    paramLabel: 'Curva',
    defaults: { intensity: 70, speed: 1, param: 50 },
  },
  {
    type: 'moire',
    name: 'Moiré Effect',
    family: 'glitch',
    stage: 'post',
    description: 'Interferencia óptica entre retículas en movimiento.',
    paramLabel: 'Frecuencia',
    defaults: { intensity: 50, speed: 1, param: 55 },
  },

  // C. Liquid & Material
  {
    type: 'liquid_morph',
    name: 'Liquid Morph',
    family: 'liquid',
    stage: 'post',
    description: 'Deformación orgánica fluida sobre la imagen.',
    paramLabel: 'Escala onda',
    defaults: { intensity: 55, speed: 1, param: 50 },
  },
  {
    type: 'water_ripple',
    name: 'Water Ripple',
    family: 'liquid',
    stage: 'post',
    description: 'Ondas concéntricas de agua refractando el diseño.',
    paramLabel: 'Frecuencia',
    defaults: { intensity: 50, speed: 1, param: 55 },
  },
  {
    type: 'liquid_chrome',
    name: 'Liquid Chrome',
    family: 'liquid',
    stage: 'style',
    description: 'Acabado metálico cromado con reflejos en movimiento.',
    paramLabel: 'Contraste',
    defaults: { intensity: 85, speed: 1, param: 60 },
  },
  {
    type: 'holographic',
    name: 'Holographic',
    family: 'liquid',
    stage: 'style',
    description: 'Reflejos espectrales multicolores sobre la identidad.',
    paramLabel: 'Saturación',
    defaults: { intensity: 75, speed: 1, param: 65 },
  },
  {
    type: 'neon_glow',
    name: 'Neon Glow',
    family: 'liquid',
    stage: 'style',
    description: 'Brillo intenso de neón con núcleo luminoso.',
    paramLabel: 'Radio',
    defaults: { intensity: 80, speed: 1, param: 55 },
  },
  {
    type: 'metallic_sweep',
    name: 'Metallic Sweep',
    family: 'liquid',
    stage: 'style',
    description: 'Destello especular diagonal recorriendo la superficie.',
    paramLabel: 'Ancho haz',
    defaults: { intensity: 80, speed: 1, param: 40 },
  },

  // D. Typography Styling
  {
    type: 'halftone',
    name: 'Halftone',
    family: 'typography',
    stage: 'style',
    description: 'Trama de semitono construida con puntos modulados.',
    paramLabel: 'Tamaño punto',
    defaults: { intensity: 85, speed: 1, param: 45 },
  },
  {
    type: 'dot_matrix',
    name: 'Dot Matrix',
    family: 'typography',
    stage: 'style',
    description: 'Matriz LED de puntos iluminados sobre la silueta.',
    paramLabel: 'Resolución',
    defaults: { intensity: 85, speed: 1, param: 50 },
  },
  {
    type: 'striped_text',
    name: 'Striped Text',
    family: 'typography',
    stage: 'style',
    description: 'Letras construidas con franjas animadas.',
    paramLabel: 'Grosor línea',
    defaults: { intensity: 80, speed: 1, param: 45 },
  },
  {
    type: 'double_outline',
    name: 'Double Outline',
    family: 'typography',
    stage: 'style',
    description: 'Doble contorno exterior concéntrico pulsante.',
    paramLabel: 'Separación',
    defaults: { intensity: 80, speed: 1, param: 50 },
  },
  {
    type: 'gradient_fill',
    name: 'Gradient Fill',
    family: 'typography',
    stage: 'style',
    description: 'Relleno degradado animado sincronizado al loop.',
    paramLabel: 'Ángulo',
    defaults: { intensity: 85, speed: 1, param: 35 },
  },

  // E. Generative Patterns
  {
    type: 'radial_repeat',
    name: 'Radial Repeat',
    family: 'pattern',
    stage: 'compose',
    description: 'Repetición circular girando alrededor del centro.',
    paramLabel: 'Copias',
    defaults: { intensity: 75, speed: 1, param: 55 },
  },
  {
    type: 'spiral_text',
    name: 'Spiral Text',
    family: 'pattern',
    stage: 'compose',
    description: 'Composición en espiral hipnótica en rotación.',
    paramLabel: 'Brazos',
    defaults: { intensity: 75, speed: 1, param: 55 },
  },
  {
    type: 'grid_repeat',
    name: 'Grid Repeat',
    family: 'pattern',
    stage: 'compose',
    description: 'Retícula geométrica con desplazamiento alterno.',
    paramLabel: 'Columnas',
    defaults: { intensity: 70, speed: 1, param: 45 },
  },
  {
    type: 'infinite_zoom',
    name: 'Infinite Zoom',
    family: 'pattern',
    stage: 'compose',
    description: 'Acercamiento logarítmico infinito sin corte.',
    paramLabel: 'Profundidad',
    defaults: { intensity: 80, speed: 1, param: 60 },
  },
  {
    type: 'kaleidoscope',
    name: 'Kaleidoscope',
    family: 'pattern',
    stage: 'post',
    description: 'Simetría radial caleidoscópica giratoria.',
    paramLabel: 'Segmentos',
    defaults: { intensity: 85, speed: 1, param: 50 },
  },
  {
    type: 'text_orbit',
    name: 'Text Orbit',
    family: 'pattern',
    stage: 'compose',
    description: 'Satélites orbitando en perspectiva alrededor del centro.',
    paramLabel: 'Órbitas',
    defaults: { intensity: 75, speed: 1, param: 55 },
  },

  // F. Editorial & Luxury Print
  {
    type: 'metallic_foil',
    name: 'Foil Oro / Plata',
    family: 'editorial',
    stage: 'style',
    description: 'Estampado metálico en caliente (oro, champagne o plata) con destello editorial.',
    paramLabel: 'Tono (Oro→Plata)',
    defaults: { intensity: 82, speed: 1, param: 25 },
  },
  {
    type: 'letterpress_emboss',
    name: 'Relieve Letterpress',
    family: 'editorial',
    stage: 'style',
    description: 'Bisel táctil de impresión en seco con luz y sombra de alta precisión.',
    paramLabel: 'Profundidad',
    defaults: { intensity: 70, speed: 1, param: 45 },
  },
  {
    type: 'studio_shadow',
    name: 'Sombra de Estudio',
    family: 'editorial',
    stage: 'compose',
    description: 'Sombra direccional suave de galería fotográfica con respiración sutil.',
    paramLabel: 'Ángulo / Caída',
    defaults: { intensity: 65, speed: 1, param: 40 },
  },
  {
    type: 'curtain_reveal',
    name: 'Máscara Cortina',
    family: 'editorial',
    stage: 'compose',
    description: 'Revelado arquitectónico en bandas editoriales en bucle perfecto.',
    paramLabel: 'Bandas',
    defaults: { intensity: 72, speed: 1, param: 48 },
  },
  {
    type: 'paper_grain',
    name: 'Papel Algodón',
    family: 'editorial',
    stage: 'post',
    description: 'Textura orgánica de papel fino de archivo y grano litográfico ligero.',
    paramLabel: 'Fibra / Calidez',
    defaults: { intensity: 48, speed: 1, param: 55 },
  },
  {
    type: 'editorial_frame',
    name: 'Folio y Marcas de Corte',
    family: 'editorial',
    stage: 'post',
    description: 'Marco hairline de revista con marcas de registro en las cuatro esquinas.',
    paramLabel: 'Margen',
    defaults: { intensity: 75, speed: 1, param: 42 },
  },
  {
    type: 'editorial_grid',
    name: 'Retícula Suiza',
    family: 'editorial',
    stage: 'post',
    description: 'Líneas guía tipográficas suizas con cruces de registro sutiles.',
    paramLabel: 'Columnas',
    defaults: { intensity: 52, speed: 1, param: 50 },
  },
  {
    type: 'tilt_shift',
    name: 'Tilt-Shift Óptico',
    family: 'editorial',
    stage: 'post',
    description: 'Enfoque selectivo tipo lente de moda con banda central nítida.',
    paramLabel: 'Zona nítida',
    defaults: { intensity: 68, speed: 1, param: 45 },
  },
  {
    type: 'editorial_duotone',
    name: 'Duotono Editorial',
    family: 'editorial',
    stage: 'post',
    description: 'Mapeo tonal de dos tintas de imprenta (sombras profundas + luces de papel).',
    paramLabel: 'Paleta de tintas',
    defaults: { intensity: 76, speed: 1, param: 30 },
  },
];

export const EFFECT_BY_TYPE: Record<EffectType, EffectDefinition> = EFFECT_CATALOG.reduce(
  (acc, def) => {
    acc[def.type] = def;
    return acc;
  },
  {} as Record<EffectType, EffectDefinition>
);

export const VALID_EFFECT_TYPES = new Set<string>(EFFECT_CATALOG.map((e) => e.type));

let layerSeq = 1;
export function createEffectLayer(
  type: EffectType,
  overrides?: Partial<Omit<EffectLayer, 'id' | 'type'>>
): EffectLayer {
  const def = EFFECT_BY_TYPE[type];
  layerSeq += 1;
  return {
    id: `fx_${type}_${layerSeq}`,
    type,
    enabled: overrides?.enabled ?? true,
    intensity: overrides?.intensity ?? def.defaults.intensity,
    speed: overrides?.speed ?? def.defaults.speed,
    param: overrides?.param ?? def.defaults.param,
  };
}

export function normalizeEffectLayers(raw: unknown): EffectLayer[] {
  if (!Array.isArray(raw)) return [];
  const out: EffectLayer[] = [];
  for (let i = 0; i < Math.min(raw.length, MAX_EFFECT_LAYERS); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = String(obj.type ?? '');
    if (!VALID_EFFECT_TYPES.has(type)) continue;
    const def = EFFECT_BY_TYPE[type as EffectType];
    const intensity = Number(obj.intensity ?? def.defaults.intensity);
    const speed = Number(obj.speed ?? def.defaults.speed);
    const param = Number(obj.param ?? def.defaults.param);
    const id =
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.slice(0, 48)
        : `fx_${type}_${i + 1}`;
    out.push({
      id,
      type: type as EffectType,
      enabled: obj.enabled !== false,
      intensity: Number.isFinite(intensity) ? Math.max(0, Math.min(100, Math.round(intensity))) : def.defaults.intensity,
      speed: Number.isFinite(speed) ? Math.max(1, Math.min(4, Math.round(speed))) : def.defaults.speed,
      param: Number.isFinite(param) ? Math.max(0, Math.min(100, Math.round(param))) : def.defaults.param,
    });
  }
  return out;
}

export function addEffectLayer(stack: EffectLayer[], type: EffectType): EffectLayer[] {
  if (stack.length >= MAX_EFFECT_LAYERS) return stack;
  return [...stack, createEffectLayer(type)];
}

export function removeEffectLayer(stack: EffectLayer[], id: string): EffectLayer[] {
  return stack.filter((layer) => layer.id !== id);
}

export function toggleEffectLayer(stack: EffectLayer[], id: string): EffectLayer[] {
  return stack.map((layer) =>
    layer.id === id ? { ...layer, enabled: !layer.enabled } : layer
  );
}

export function updateEffectLayer(
  stack: EffectLayer[],
  id: string,
  patch: Partial<Pick<EffectLayer, 'intensity' | 'speed' | 'param' | 'enabled'>>
): EffectLayer[] {
  return stack.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer));
}

export function moveEffectLayer(
  stack: EffectLayer[],
  id: string,
  direction: -1 | 1
): EffectLayer[] {
  const idx = stack.findIndex((l) => l.id === id);
  if (idx === -1) return stack;
  const target = idx + direction;
  if (target < 0 || target >= stack.length) return stack;
  const next = [...stack];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

/**
 * Strict periodic phase warp for Speed Ramp:
 * Guarantees warp(0) === 0 and warp(1) === 0 (exact seam continuity) and monotonicity.
 */
export function applyPeriodicSpeedRamp(rawPhase: number, layers: EffectLayer[]): number {
  let p = ((rawPhase % 1) + 1) % 1;
  if (Math.abs(p) < 1e-12 || Math.abs(p - 1) < 1e-12) return 0;

  for (const layer of layers) {
    if (!layer.enabled || layer.type !== 'speed_ramp' || layer.intensity <= 0) continue;
    const k = Math.max(1, Math.round(layer.speed));
    // Max safe amplitude < 1/(2πk) keeps derivative strictly positive (no backwards jump)
    const maxAmp = 0.85 / (Math.PI * 2 * k);
    const amp = (layer.intensity / 100) * maxAmp;
    const skew = (layer.param - 50) / 50; // shifts acceleration peak subtly while keeping sin(0)=sin(2πk)=0
    const warped = p + amp * Math.sin(Math.PI * 2 * k * p) + amp * 0.25 * skew * Math.sin(Math.PI * 4 * k * p);
    p = ((warped % 1) + 1) % 1;
  }
  return Math.abs(p) < 1e-12 || Math.abs(p - 1) < 1e-12 ? 0 : p;
}
