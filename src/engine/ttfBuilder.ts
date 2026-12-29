/**
 * Grid-based TrueType (.ttf) display font compiler (16x20 cells per glyph).
 * Pure TypeScript port of font_builder.py using opentype.js.
 */
import opentype from 'opentype.js';

export const COLS = 16;
export const ROWS = 20;
export const CELL_COUNT = COLS * ROWS;
export const CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÁÉÍÓÚÜÑáéíóúüñ .,:;!?¡¿-+&/@#()';

export type GlyphMap = Record<string, string>;

export function emptyGlyph(): string {
  return '0'.repeat(CELL_COUNT);
}

export function createEmptyGlyphMap(): GlyphMap {
  const map: GlyphMap = {};
  for (const ch of CHARS) {
    map[ch] = emptyGlyph();
  }
  return map;
}

export function sanitizeFontName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 40);
  return cleaned || 'Stage Custom';
}

export function validateGlyphMap(grids: GlyphMap): void {
  if (!grids || typeof grids !== 'object') {
    throw new Error('Mapa de glifos inválido.');
  }
  for (const [ch, bits] of Object.entries(grids)) {
    if (!CHARS.includes(ch)) {
      throw new Error(`Carácter no soportado en glifo: ${ch}`);
    }
    if (typeof bits !== 'string' || bits.length !== CELL_COUNT || /[^01]/.test(bits)) {
      throw new Error(`Glifo inválido para "${ch}" (se requieren ${CELL_COUNT} bits 0/1).`);
    }
  }
}

export type FontStudioStyle = 'block' | 'outline' | 'stencil' | 'shadow';

export function shiftGlyph(bits: string, dx: number, dy: number): string {
  const out = new Array<string>(CELL_COUNT).fill('0');
  for (let r = 0; r < ROWS; r++) {
    const sr = r - dy;
    if (sr < 0 || sr >= ROWS) continue;
    for (let c = 0; c < COLS; c++) {
      const sc = c - dx;
      if (sc < 0 || sc >= COLS) continue;
      out[r * COLS + c] = bits[sr * COLS + sc] ?? '0';
    }
  }
  return out.join('');
}

export function mirrorGlyphH(bits: string): string {
  const out = new Array<string>(CELL_COUNT).fill('0');
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      out[r * COLS + (COLS - 1 - c)] = bits[r * COLS + c] ?? '0';
    }
  }
  return out.join('');
}

export function dilateGlyph(bits: string): string {
  const out = new Array<string>(CELL_COUNT).fill('0');
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      let on = bits[r * COLS + c] === '1';
      if (!on && c > 0 && bits[r * COLS + c - 1] === '1') on = true;
      if (!on && c + 1 < COLS && bits[r * COLS + c + 1] === '1') on = true;
      if (!on && r > 0 && bits[(r - 1) * COLS + c] === '1') on = true;
      if (!on && r + 1 < ROWS && bits[(r + 1) * COLS + c] === '1') on = true;
      out[r * COLS + c] = on ? '1' : '0';
    }
  }
  return out.join('');
}

export function transformGlyphStyle(bits: string, style: FontStudioStyle): string {
  if (style === 'block') return bits;
  if (style === 'outline') {
    const out = new Array<string>(CELL_COUNT).fill('0');
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (bits[r * COLS + c] !== '1') continue;
        const inner =
          r > 0 &&
          r < ROWS - 1 &&
          c > 0 &&
          c < COLS - 1 &&
          bits[(r - 1) * COLS + c] === '1' &&
          bits[(r + 1) * COLS + c] === '1' &&
          bits[r * COLS + c - 1] === '1' &&
          bits[r * COLS + c + 1] === '1';
        out[r * COLS + c] = inner ? '0' : '1';
      }
    }
    return out.join('');
  }
  if (style === 'stencil') {
    const out = Array.from(bits);
    // Clean industrial stencil cut across middle band
    const cutRow = Math.floor(ROWS * 0.48);
    for (let c = 0; c < COLS; c++) {
      out[cutRow * COLS + c] = '0';
    }
    return out.join('');
  }
  // 'shadow': drop shadow shifted (+1, +1) with checkerboard dither separation
  const out = Array.from(bits);
  for (let r = 1; r < ROWS; r++) {
    for (let c = 1; c < COLS; c++) {
      if (out[r * COLS + c] === '0' && bits[(r - 1) * COLS + (c - 1)] === '1') {
        if ((r + c) % 2 === 0) {
          out[r * COLS + c] = '1';
        }
      }
    }
  }
  return out.join('');
}

export function applyGlyphStyleToMap(map: GlyphMap, style: FontStudioStyle): GlyphMap {
  const out: GlyphMap = {};
  for (const ch of CHARS) {
    out[ch] = ch === ' ' ? emptyGlyph() : transformGlyphStyle(map[ch] ?? emptyGlyph(), style);
  }
  return out;
}

/**
 * Sample an editable 16x20 bitmap starter template in the browser using an offscreen canvas.
 */
export function buildBrowserStarterGlyphs(style: FontStudioStyle = 'block'): GlyphMap {
  const result: GlyphMap = {};
  const scale = 8;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * scale;
  canvas.height = ROWS * scale;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return createEmptyGlyphMap();

  const small = document.createElement('canvas');
  small.width = COLS;
  small.height = ROWS;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  if (!sctx) return createEmptyGlyphMap();

  for (const ch of CHARS) {
    if (ch === ' ') {
      result[ch] = emptyGlyph();
      continue;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 108px "Archivo Black", "Outfit", Arial, sans-serif';
    ctx.fillText(ch, canvas.width / 2, canvas.height / 2 + 6);

    sctx.clearRect(0, 0, COLS, ROWS);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, 0, 0, COLS, ROWS);
    const data = sctx.getImageData(0, 0, COLS, ROWS).data;

    let bits = '';
    for (let i = 0; i < CELL_COUNT; i++) {
      bits += data[i * 4 + 3] > 95 ? '1' : '0';
    }
    result[ch] = transformGlyphStyle(bits, style);
  }

  return result;
}

/**
 * Compile a 16x20 glyph map into a genuine TrueType (.ttf) ArrayBuffer.
 */
export function buildTTFBuffer(
  grids: GlyphMap,
  rawName: string,
  spacing: number
): ArrayBuffer {
  const familyName = sanitizeFontName(rawName);
  if (!Number.isInteger(spacing) || spacing < 0 || spacing > 200) {
    throw new Error('Espaciado inválido (debe ser un entero entre 0 y 200).');
  }
  validateGlyphMap(grids);

  const cell = 40;
  const glyphs: opentype.Glyph[] = [];

  const notdefPath = new opentype.Path();
  notdefPath.moveTo(80, 0);
  notdefPath.lineTo(80, 720);
  notdefPath.lineTo(560, 720);
  notdefPath.lineTo(560, 0);
  notdefPath.close();
  glyphs.push(
    new opentype.Glyph({
      name: '.notdef',
      unicode: 0,
      advanceWidth: 640,
      path: notdefPath,
    })
  );

  for (const ch of CHARS) {
    const bits = grids[ch] ?? emptyGlyph();
    const path = new opentype.Path();

    for (let r = 0; r < ROWS; r++) {
      let col = 0;
      while (col < COLS) {
        if (bits[r * COLS + col] === '0') {
          col++;
          continue;
        }
        const start = col;
        while (col < COLS && bits[r * COLS + col] === '1') {
          col++;
        }
        const x0 = start * cell;
        const x1 = col * cell;
        const y0 = (ROWS - 1 - r) * cell;
        const y1 = y0 + cell;
        // Clockwise outer contour for TrueType
        path.moveTo(x0, y0);
        path.lineTo(x0, y1);
        path.lineTo(x1, y1);
        path.lineTo(x1, y0);
        path.close();
      }
    }

    const code = ch.charCodeAt(0);
    const advanceWidth = ch === ' ' ? 320 + spacing : 640 + spacing;
    glyphs.push(
      new opentype.Glyph({
        name: `uni${code.toString(16).toUpperCase().padStart(4, '0')}`,
        unicode: code,
        advanceWidth,
        path,
      })
    );
  }

  const font = new opentype.Font({
    familyName,
    styleName: 'Regular',
    unitsPerEm: 1000,
    ascender: 850,
    descender: -150,
    glyphs,
  });

  return font.toArrayBuffer();
}
