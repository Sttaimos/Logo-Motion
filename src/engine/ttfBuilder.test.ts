import test from 'node:test';
import assert from 'node:assert/strict';
import opentype from 'opentype.js';
import {
  CELL_COUNT,
  COLS,
  ROWS,
  buildTTFBuffer,
  createEmptyGlyphMap,
  dilateGlyph,
  emptyGlyph,
  mirrorGlyphH,
  sanitizeFontName,
  shiftGlyph,
  transformGlyphStyle,
} from './ttfBuilder';

test('buildTTFBuffer compiles a spec-valid TrueType font with custom glyphs', () => {
  const glyphs = createEmptyGlyphMap();
  glyphs['A'] = '1'.repeat(CELL_COUNT);
  glyphs['Ñ'] = '1'.repeat(CELL_COUNT);

  const buf = buildTTFBuffer(glyphs, 'Escenario Custom!', 60);
  assert.ok(buf.byteLength > 1000, 'TTF buffer should have non-trivial size');

  // Parse back with opentype.js to confirm valid TrueType tables & Unicode cmap
  const parsed = opentype.parse(buf);
  const namesAny = parsed.names as unknown as {
    fontFamily?: { en?: string };
    windows?: { fontFamily?: { en?: string } };
  };
  const family = namesAny.windows?.fontFamily?.en ?? namesAny.fontFamily?.en;
  assert.equal(family, 'Escenario Custom');
  assert.ok(parsed.charToGlyph('A').unicode === 'A'.charCodeAt(0));
  assert.ok(parsed.charToGlyph('Ñ').unicode === 'Ñ'.charCodeAt(0));
  assert.ok(parsed.charToGlyph('A').path.commands.length > 0);
});

test('buildTTFBuffer validates spacing and glyph bitmap length', () => {
  const glyphs = createEmptyGlyphMap();
  assert.throws(() => buildTTFBuffer(glyphs, 'Test', 250), /Espaciado/);
  assert.throws(() => buildTTFBuffer({ ...glyphs, A: '101' }, 'Test', 40), /Glifo inválido/);
  assert.equal(sanitizeFontName('***'), 'Stage Custom');
});

test('glyph transforms (shift, mirror, dilate, and style presets) preserve 16x20 grid bounds', () => {
  // Build a 6x6 solid square inside the 16x20 grid
  const arr = Array.from(emptyGlyph());
  for (let r = 6; r < 12; r++) {
    for (let c = 4; c < 10; c++) {
      arr[r * COLS + c] = '1';
    }
  }
  const square = arr.join('');

  const shifted = shiftGlyph(square, 2, 1);
  assert.equal(shifted.length, CELL_COUNT);
  assert.equal(shifted[7 * COLS + 6], '1');
  assert.equal(shifted[6 * COLS + 4], '0');

  const mirrored = mirrorGlyphH(square);
  assert.equal(mirrored.length, CELL_COUNT);
  assert.equal(mirrored[6 * COLS + (COLS - 1 - 4)], '1');

  const dilated = dilateGlyph(square);
  assert.equal(dilated[5 * COLS + 5], '1');

  const outlined = transformGlyphStyle(square, 'outline');
  // Center interior pixel (8, 6) should be hollowed out while border (6, 4) stays solid
  assert.equal(outlined[8 * COLS + 6], '0');
  assert.equal(outlined[6 * COLS + 4], '1');

  const stenciled = transformGlyphStyle(square, 'stencil');
  const cutRow = Math.floor(ROWS * 0.48);
  assert.equal(stenciled[cutRow * COLS + 5], '0');

  const shadowed = transformGlyphStyle(square, 'shadow');
  assert.equal(shadowed.length, CELL_COUNT);
  assert.ok(shadowed.split('1').length >= square.split('1').length);
});

