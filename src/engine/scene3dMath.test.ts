import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES_3D, Mode3D, compute3DTransform } from './scene3dMath';

const TAU = Math.PI * 2;

function modTau(v: number): number {
  const m = ((v % TAU) + TAU) % TAU;
  return Math.abs(m - TAU) < 1e-9 ? 0 : m;
}

test('compute3DTransform is strictly periodic at phase 0 and phase 1 for all 7 3D modes', () => {
  const activeModes = MODES_3D.filter((m) => m.id !== 'none').map(
    (m) => m.id as Exclude<Mode3D, 'none'>
  );
  assert.equal(activeModes.length, 7);

  for (const mode of activeModes) {
    for (const spinCycles of [1, 2, 3, 4]) {
      const s0 = compute3DTransform({ mode, spinCycles, tiltDeg: 18, drift: 20 }, 0);
      const s1 = compute3DTransform({ mode, spinCycles, tiltDeg: 18, drift: 20 }, 1);

      assert.ok(Math.abs(modTau(s0.rotX) - modTau(s1.rotX)) < 1e-9, `${mode} rotX mismatch`);
      assert.ok(Math.abs(modTau(s0.rotY) - modTau(s1.rotY)) < 1e-9, `${mode} rotY mismatch`);
      assert.ok(Math.abs(modTau(s0.rotZ) - modTau(s1.rotZ)) < 1e-9, `${mode} rotZ mismatch`);
      assert.ok(Math.abs(s0.posY - s1.posY) < 1e-9, `${mode} posY mismatch`);
      assert.ok(Math.abs(s0.uvOffsetX - s1.uvOffsetX) < 1e-9, `${mode} uvOffsetX mismatch`);
      assert.ok(Math.abs(s0.uvOffsetY - s1.uvOffsetY) < 1e-9, `${mode} uvOffsetY mismatch`);
    }
  }
});

test('compute3DTransform advances rotation smoothly across mid-loop phase', () => {
  const s0 = compute3DTransform({ mode: 'sphere', spinCycles: 1, tiltDeg: 15, drift: 12 }, 0);
  const sMid = compute3DTransform({ mode: 'sphere', spinCycles: 1, tiltDeg: 15, drift: 12 }, 0.5);
  assert.ok(Math.abs(sMid.rotY - s0.rotY - Math.PI) < 1e-6);
});
