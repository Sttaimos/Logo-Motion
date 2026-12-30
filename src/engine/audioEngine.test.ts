import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePcmToEnvelope,
  computeAudioModulation,
  computePeriodicBeatCount,
  evaluateBpmEnvelope,
  sampleTrackEnvelope,
} from './audioEngine';

test('evaluateBpmEnvelope is strictly periodic at phase 0 and phase 1 across all grooves', () => {
  for (const groove of ['club', 'rock', 'synth'] as const) {
    const a = evaluateBpmEnvelope(0, 124, 6, groove, 45);
    const b = evaluateBpmEnvelope(1, 124, 6, groove, 45);
    assert.ok(Math.abs(a.bass - b.bass) < 1e-9, `${groove} bass must match at loop seam`);
    assert.ok(Math.abs(a.mid - b.mid) < 1e-9, `${groove} mid must match at loop seam`);
    assert.ok(Math.abs(a.treble - b.treble) < 1e-9, `${groove} treble must match at loop seam`);
    assert.ok(a.bass >= 0 && a.bass <= 1);
    assert.ok(a.mid >= 0 && a.mid <= 1);
    assert.ok(a.treble >= 0 && a.treble <= 1);
  }
  assert.equal(computePeriodicBeatCount(120, 6) % 2, 0);
});

test('analyzePcmToEnvelope separates low bass sine from high treble sine accurately', () => {
  const sr = 22050;
  const len = sr * 2;
  const bassTone = new Float32Array(len);
  const trebleTone = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    bassTone[i] = Math.sin(2 * Math.PI * 75 * t);
    trebleTone[i] = Math.sin(2 * Math.PI * 5500 * t);
  }

  const bassRes = analyzePcmToEnvelope(bassTone, sr, 0, 2, 40, 32);
  const trebleRes = analyzePcmToEnvelope(trebleTone, sr, 0, 2, 40, 32);

  assert.equal(bassRes.frames.length, 40);
  assert.equal(bassRes.waveform.length, 32);

  const midBass = bassRes.frames[20];
  const midTreble = trebleRes.frames[20];
  assert.ok(midBass.bass > midBass.treble * 2, '75Hz sine must register strongly in bass band');
  assert.ok(
    midTreble.treble > midTreble.bass * 2,
    '5500Hz sine must register strongly in treble band'
  );

  const s0 = sampleTrackEnvelope(bassRes, 0, 40);
  const s1 = sampleTrackEnvelope(bassRes, 1, 40);
  assert.ok(Math.abs(s0.bass - s1.bass) < 1e-9);
});

test('computeAudioModulation returns zero when off and bounded boosts when active', () => {
  const off = computeAudioModulation(
    {
      audio_mode: 'off',
      audio_bpm: 124,
      audio_groove: 'club',
      audio_sensitivity: 80,
      audio_smoothing: 40,
      audio_target_scale: 80,
      audio_target_glow: 70,
      audio_target_effects: 60,
      duration: 6,
    },
    0,
    null
  );
  assert.equal(off.active, false);
  assert.equal(off.scaleBoost, 0);
  assert.equal(off.bloomBoost, 0);

  const on = computeAudioModulation(
    {
      audio_mode: 'bpm',
      audio_bpm: 124,
      audio_groove: 'club',
      audio_sensitivity: 80,
      audio_smoothing: 40,
      audio_target_scale: 80,
      audio_target_glow: 70,
      audio_target_effects: 60,
      duration: 6,
    },
    0.01,
    null
  );
  assert.equal(on.active, true);
  assert.ok(on.scaleBoost > 0.05 && on.scaleBoost <= 0.22);
  assert.ok(on.bloomBoost > 0 && on.bloomBoost <= 48);
  assert.ok(on.effectBoost >= 0 && on.effectBoost <= 45);
});
