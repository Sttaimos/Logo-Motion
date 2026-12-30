import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOR_GRADES,
  SHADER_BACKGROUNDS,
  buildColorGradeLut,
  computeSupersampledSize,
  isShaderBackground,
  shaderModeIndex,
} from './hdMath';

test('shader background helpers identify GPU modes and assign unique indices', () => {
  const indices = new Set<number>();
  for (const bg of SHADER_BACKGROUNDS) {
    assert.equal(isShaderBackground(bg.id), true);
    indices.add(shaderModeIndex(bg.id));
  }
  assert.equal(indices.size, SHADER_BACKGROUNDS.length);
  assert.equal(isShaderBackground('tornasol'), false);
  assert.equal(isShaderBackground('black'), false);
});

test('computeSupersampledSize doubles dimensions up to 4K ceiling while keeping even numbers', () => {
  assert.deepEqual(computeSupersampledSize(1920, 1080, 'standard'), {
    renderW: 1920,
    renderH: 1080,
    factor: 1,
  });

  const hd1080 = computeSupersampledSize(1920, 1080, 'hd2x');
  assert.equal(hd1080.renderW, 3840);
  assert.equal(hd1080.renderH, 2160);
  assert.equal(hd1080.factor, 2);

  const hd720 = computeSupersampledSize(1280, 720, 'hd2x');
  assert.equal(hd720.renderW, 2560);
  assert.equal(hd720.renderH, 1440);
  assert.equal(hd720.factor, 2);

  // 4K already at cap should stay 4K safely
  const already4k = computeSupersampledSize(3840, 2160, 'hd2x');
  assert.equal(already4k.renderW, 3840);
  assert.equal(already4k.renderH, 2160);
  assert.equal(already4k.factor, 1);

  // Square 1080x1080 capped cleanly by height (2160)
  const sq = computeSupersampledSize(1080, 1080, 'hd2x');
  assert.equal(sq.renderW, 2160);
  assert.equal(sq.renderH, 2160);
  assert.equal(sq.renderW % 2, 0);
  assert.equal(sq.renderH % 2, 0);
});

test('buildColorGradeLut builds monotonic bounded 256-entry RGB curves for all non-none grades', () => {
  assert.equal(buildColorGradeLut('none'), null);

  for (const grade of COLOR_GRADES) {
    if (grade.id === 'none') continue;
    const lut = buildColorGradeLut(grade.id);
    assert.ok(lut, `Expected LUT for ${grade.id}`);
    assert.equal(lut.r.length, 256);
    assert.equal(lut.g.length, 256);
    assert.equal(lut.b.length, 256);
    assert.ok(lut.r[255] >= lut.r[0]);
    assert.ok(lut.g[255] >= lut.g[0]);
    assert.ok(lut.b[255] >= lut.b[0]);
  }

  // Cinema grade lifts cool shadows (B > R at dark end) and warms highlights (R > B at bright end)
  const cinema = buildColorGradeLut('cinema')!;
  assert.ok(cinema.b[20] > cinema.r[20], 'Cinema shadows should lean cool teal');
  assert.ok(cinema.r[235] > cinema.b[235], 'Cinema highlights should lean warm amber');
});
