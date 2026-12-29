import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPO_SHAPES,
  buildCalligramPhrase,
  extractRowSpans,
  getShapeContourPoints,
  resamplePolygon,
} from './typoArt';

test('all 10 Typographic Art shapes generate bounded finite contour points', () => {
  const activeShapes = TYPO_SHAPES.filter((s) => s.id !== 'none');
  assert.equal(activeShapes.length, 10);

  for (const shape of activeShapes) {
    const pts = getShapeContourPoints(shape.id as Exclude<typeof shape.id, 'none'>, 120);
    assert.ok(pts.length >= 60, `shape ${shape.id} should have dense contour points`);
    for (const p of pts) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      assert.ok(Math.abs(p.x) <= 1.25 && Math.abs(p.y) <= 1.25, `point out of bounds for ${shape.id}`);
    }
  }
});

test('resamplePolygon returns requested vertex count with continuous perimeter', () => {
  const square = [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
  ];
  const resampled = resamplePolygon(square, 80);
  assert.equal(resampled.length, 80);
  // Step length should be approximately 8 / 80 = 0.1
  const d0 = Math.hypot(resampled[1].x - resampled[0].x, resampled[1].y - resampled[0].y);
  assert.ok(Math.abs(d0 - 0.1) < 1e-4);
});

test('extractRowSpans detects multiple contiguous horizontal spans and ignores tiny slivers', () => {
  const width = 60;
  const height = 2;
  const data = new Uint8ClampedArray(width * height * 4);

  const fillRange = (y: number, x0: number, x1: number) => {
    for (let x = x0; x < x1; x++) {
      data[(y * width + x) * 4 + 3] = 255;
    }
  };
  // Row 1: two valid spans (5..20, 30..52) and one tiny sliver (23..26)
  fillRange(1, 5, 20);
  fillRange(1, 23, 26);
  fillRange(1, 30, 52);

  const spans = extractRowSpans(data, width, 1, 10);
  assert.deepEqual(spans, [
    { x0: 5, x1: 20 },
    { x0: 30, x1: 52 },
  ]);
});

test('buildCalligramPhrase collapses multiline text and applies case transforms', () => {
  assert.equal(buildCalligramPhrase('NACHO\n  Quirarte', 'none'), 'NACHO Quirarte');
  assert.equal(buildCalligramPhrase('Nacho\nQuirarte', 'upper'), 'NACHO QUIRARTE');
  assert.equal(buildCalligramPhrase('NACHO\nQUIRARTE', 'lower'), 'nacho quirarte');
  assert.equal(buildCalligramPhrase('   \n  ', 'upper'), 'STAGE');
});
