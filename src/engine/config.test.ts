import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  STUDIO_PRESETS,
  computeFrameState,
  generateParticles,
  normalizeConfig,
  parseProjectJson,
  serializeProject,
  validateExportSettings,
} from './config';

test('normalizeConfig accepts default config and enforces even resolution & ranges', () => {
  const norm = normalizeConfig(DEFAULT_CONFIG);
  assert.deepEqual(norm, DEFAULT_CONFIG);

  assert.throws(() => normalizeConfig({ ...DEFAULT_CONFIG, width: 641 }), /Resolución par/);
  assert.throws(() => normalizeConfig({ ...DEFAULT_CONFIG, fill_min: 80, fill_max: 20 }), /mínimo/);
  assert.throws(() => normalizeConfig({ ...DEFAULT_CONFIG, color: 'red' }), /hexadecimal/);
  assert.throws(() => normalizeConfig({ ...DEFAULT_CONFIG, text: '   ', source: 'text' }), /carácter/);
  assert.throws(
    () => normalizeConfig({ ...DEFAULT_CONFIG, text: 'a\nb\nc\nd\ne\nf\ng' }),
    /6 líneas/
  );
});

test('computeFrameState has exact mathematical periodicity at phase 0 and phase 1', () => {
  const f0 = computeFrameState(DEFAULT_CONFIG, 0, 1080);
  const f1 = computeFrameState(DEFAULT_CONFIG, 1, 1080);
  const fHalf = computeFrameState(DEFAULT_CONFIG, 0.5, 1080);

  assert.deepEqual(f0, f1);
  assert.notEqual(f0.fill, fHalf.fill);
  assert.equal(Number(f0.fill.toFixed(4)), DEFAULT_CONFIG.fill_min / 100);
  assert.equal(Number(fHalf.fill.toFixed(4)), DEFAULT_CONFIG.fill_max / 100);
});

test('validateExportSettings enforces GIF pixel/FPS cap and max workload', () => {
  const fullHdGif = validateExportSettings({ ...DEFAULT_CONFIG, width: 1920, height: 1080, fps: 30 }, 'gif');
  assert.equal(fullHdGif.ok, false);

  const hdGif = validateExportSettings({ ...DEFAULT_CONFIG, width: 1280, height: 720, fps: 25, duration: 4 }, 'gif');
  assert.equal(hdGif.ok, true);
  if (hdGif.ok) assert.equal(hdGif.totalFrames, 100);

  const fullHdMp4 = validateExportSettings({ ...DEFAULT_CONFIG, width: 1920, height: 1080, fps: 30, duration: 6 }, 'mp4');
  assert.equal(fullHdMp4.ok, true);
  if (fullHdMp4.ok) assert.equal(fullHdMp4.totalFrames, 180);
});

test('seeded particles are deterministic and all presets normalize cleanly', () => {
  const pA = generateParticles(12, 19);
  const pB = generateParticles(12, 19);
  const pC = generateParticles(12, 42);
  assert.deepEqual(pA, pB);
  assert.notDeepEqual(pA, pC);

  for (const preset of STUDIO_PRESETS) {
    const merged = normalizeConfig({ ...DEFAULT_CONFIG, ...preset.patch });
    assert.equal(merged.background, preset.patch.background);
  }
});

test('portable project JSON roundtrips cleanly and rejects bad schemas', () => {
  const json = serializeProject({
    schema: 1,
    name: 'Gira Norte 2026',
    config: { ...DEFAULT_CONFIG, text: 'SOLARIS\nLIVE', glow: 60 },
    assets: {
      logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      logoName: 'solaris.png',
    },
  });
  const parsed = parseProjectJson(json);
  assert.equal(parsed.name, 'Gira Norte 2026');
  assert.equal(parsed.config.text, 'SOLARIS\nLIVE');
  assert.equal(parsed.config.glow, 60);
  assert.equal(parsed.assets.logoName, 'solaris.png');

  assert.throws(() => parseProjectJson('{"schema": 99, "config": {}}'), /esquema/);
  assert.throws(() => parseProjectJson('not json'), /JSON válido/);
});
