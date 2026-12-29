import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EFFECT_CATALOG,
  MAX_EFFECT_LAYERS,
  addEffectLayer,
  applyPeriodicSpeedRamp,
  createEffectLayer,
  moveEffectLayer,
  normalizeEffectLayers,
  removeEffectLayer,
  toggleEffectLayer,
  updateEffectLayer,
} from './effects';
import { DEFAULT_CONFIG, STUDIO_PRESETS, normalizeConfig } from './config';

test('effect catalog defines unique types and valid default ranges', () => {
  const seen = new Set<string>();
  for (const def of EFFECT_CATALOG) {
    assert.ok(!seen.has(def.type), `Duplicate effect type: ${def.type}`);
    seen.add(def.type);
    assert.ok(def.defaults.intensity >= 0 && def.defaults.intensity <= 100);
    assert.ok(Number.isInteger(def.defaults.speed) && def.defaults.speed >= 1 && def.defaults.speed <= 4);
    assert.ok(def.defaults.param >= 0 && def.defaults.param <= 100);
  }
  assert.ok(EFFECT_CATALOG.length >= 30);
});

test('all studio presets normalize cleanly with valid effect stacks and 3D settings', () => {
  assert.ok(STUDIO_PRESETS.length >= 18);
  const presets3d = STUDIO_PRESETS.filter((p) => p.category === '3d');
  assert.ok(presets3d.length >= 3);
  for (const preset of STUDIO_PRESETS) {
    const merged = normalizeConfig({ ...DEFAULT_CONFIG, ...preset.patch });
    assert.ok(Array.isArray(merged.effects));
    assert.ok(typeof merged.mode_3d === 'string');
    assert.ok(typeof merged.material_3d === 'string');
    for (const fx of merged.effects) {
      assert.ok(fx.id.length > 0);
      assert.ok(fx.intensity >= 0 && fx.intensity <= 100);
      assert.ok(fx.speed >= 1 && fx.speed <= 4);
    }
  }
});

test('pure stack helpers add, toggle, update, reorder, remove, and cap layers', () => {
  let stack = addEffectLayer([], 'rgb_split');
  stack = addEffectLayer(stack, 'scanlines');
  assert.equal(stack.length, 2);
  assert.equal(stack[0].type, 'rgb_split');
  assert.equal(stack[1].type, 'scanlines');

  const firstId = stack[0].id;
  stack = toggleEffectLayer(stack, firstId);
  assert.equal(stack[0].enabled, false);

  stack = updateEffectLayer(stack, firstId, { intensity: 88, speed: 3 });
  assert.equal(stack[0].intensity, 88);
  assert.equal(stack[0].speed, 3);

  stack = moveEffectLayer(stack, firstId, 1);
  assert.equal(stack[1].id, firstId);

  stack = removeEffectLayer(stack, firstId);
  assert.equal(stack.length, 1);
  assert.equal(stack[0].type, 'scanlines');

  for (let i = 0; i < MAX_EFFECT_LAYERS + 4; i++) {
    stack = addEffectLayer(stack, 'neon_glow');
  }
  assert.equal(stack.length, MAX_EFFECT_LAYERS);
});

test('applyPeriodicSpeedRamp preserves exact boundary periodicity at phase 0 and 1', () => {
  const ramp = [createEffectLayer('speed_ramp', { intensity: 85, speed: 2, param: 70 })];
  assert.equal(applyPeriodicSpeedRamp(0, ramp), 0);
  assert.equal(applyPeriodicSpeedRamp(1, ramp), 0);
  const mid = applyPeriodicSpeedRamp(0.25, ramp);
  assert.ok(mid > 0 && mid < 1);
});

test('normalizeEffectLayers filters unknown effect types and clamps bounds', () => {
  const clean = normalizeEffectLayers([
    { id: 'a', type: 'rgb_split', enabled: true, intensity: 140, speed: 9, param: -10 },
    { id: 'b', type: 'nonexistent_fx', enabled: true, intensity: 50, speed: 1, param: 50 },
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].intensity, 100);
  assert.equal(clean[0].speed, 4);
  assert.equal(clean[0].param, 0);
});
