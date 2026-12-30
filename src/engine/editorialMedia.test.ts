import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_IMAGE_LAYERS,
  addImageLayer,
  computeAdaptivePreviewPlan,
  computeBgImageTransform,
  computeImageLayerMotion,
  createImageLayer,
  duplicateImageLayer,
  normalizeImageLayers,
  removeImageLayer,
  reorderImageLayer,
  updateImageLayer,
} from './editorialMedia';

test('image layer CRUD helpers create, update, duplicate, reorder, remove, and cap at MAX_IMAGE_LAYERS', () => {
  let layers = [createImageLayer('Portada 1', { x: 40, y: 45, scale: 50, mask: 'arch' })];
  assert.equal(layers.length, 1);
  assert.equal(layers[0].mask, 'arch');

  layers = updateImageLayer(layers, layers[0].id, {
    x: 999,
    rotation: 32,
    blend: 'overlay',
    z: 'back',
  });
  assert.equal(layers[0].x, 95);
  assert.equal(layers[0].rotation, 32);
  assert.equal(layers[0].blend, 'overlay');
  assert.equal(layers[0].z, 'back');

  const dup = duplicateImageLayer(layers, layers[0].id);
  assert.ok(dup.createdId);
  assert.equal(dup.layers.length, 2);

  const reordered = reorderImageLayer(dup.layers, dup.layers[1].id, -1);
  assert.equal(reordered[0].id, dup.createdId);

  let full = reordered;
  for (let i = 0; i < MAX_IMAGE_LAYERS + 3; i++) {
    full = addImageLayer(full, createImageLayer(`Extra ${i}`));
  }
  assert.equal(full.length, MAX_IMAGE_LAYERS);

  const removed = removeImageLayer(full, full[0].id);
  assert.equal(removed.length, MAX_IMAGE_LAYERS - 1);
});

test('normalizeImageLayers sanitizes invalid values and preserves valid masks/blends', () => {
  const norm = normalizeImageLayers([
    {
      id: 'hero',
      name: 'Retrato Editorial',
      x: -20,
      y: 120,
      scale: 500,
      rotation: -999,
      opacity: 150,
      blend: 'multiply',
      mask: 'circle',
      z: 'back',
      motion: 40,
    },
    null,
    { id: 'bad_blend', blend: 'invalid', mask: 'invalid' },
  ]);

  assert.equal(norm.length, 2);
  assert.equal(norm[0].x, 5);
  assert.equal(norm[0].y, 95);
  assert.equal(norm[0].scale, 140);
  assert.equal(norm[0].rotation, -180);
  assert.equal(norm[0].opacity, 100);
  assert.equal(norm[0].blend, 'multiply');
  assert.equal(norm[0].mask, 'circle');
  assert.equal(norm[1].blend, 'source-over');
  assert.equal(norm[1].mask, 'none');
});

test('background Ken Burns and image layer motion are strictly periodic at phase 0 and phase 1', () => {
  const cfg = {
    bg_image_x: 54,
    bg_image_y: 46,
    bg_image_scale: 112,
    bg_image_rotation: 5,
    bg_image_motion: 65,
  };
  const t0 = computeBgImageTransform(0, 1920, 1080, cfg);
  const t1 = computeBgImageTransform(1, 1920, 1080, cfg);
  assert.ok(Math.abs(t0.offsetX - t1.offsetX) < 1e-9);
  assert.ok(Math.abs(t0.offsetY - t1.offsetY) < 1e-9);
  assert.ok(Math.abs(t0.scale - t1.scale) < 1e-9);
  assert.ok(Math.abs(t0.rotationRad - t1.rotationRad) < 1e-9);

  const m0 = computeImageLayerMotion(0, 1920, 1080, 50, 2);
  const m1 = computeImageLayerMotion(1, 1920, 1080, 50, 2);
  assert.ok(Math.abs(m0.dx - m1.dx) < 1e-9);
  assert.ok(Math.abs(m0.dy - m1.dy) < 1e-9);
  assert.ok(Math.abs(m0.scaleMult - m1.scaleMult) < 1e-9);
  assert.ok(Math.abs(m0.rotDeltaRad - m1.rotDeltaRad) < 1e-9);
});

test('computeAdaptivePreviewPlan scales down gracefully under heavy 12-layer/3D load while keeping even dimensions', () => {
  const heavyAuto = computeAdaptivePreviewPlan({
    stageW: 3840,
    stageH: 2160,
    fps: 60,
    quality: 'auto',
    activeEffects: 10,
    is3D: true,
    isShaderBg: true,
    hasCinemaPost: true,
    hasBgImage: true,
    imageLayerCount: 3,
  });
  const lightPlan = computeAdaptivePreviewPlan({
    stageW: 1920,
    stageH: 1080,
    fps: 30,
    quality: 'light',
    activeEffects: 6,
    is3D: false,
    isShaderBg: true,
    hasCinemaPost: true,
    hasBgImage: false,
    imageLayerCount: 0,
  });
  const fullPlan = computeAdaptivePreviewPlan({
    stageW: 1920,
    stageH: 1080,
    fps: 30,
    quality: 'full',
    activeEffects: 10,
    is3D: true,
    isShaderBg: true,
    hasCinemaPost: true,
    hasBgImage: false,
    imageLayerCount: 0,
  });

  assert.equal(heavyAuto.width % 2, 0);
  assert.equal(heavyAuto.height % 2, 0);
  assert.ok(heavyAuto.width <= 700);
  assert.ok(heavyAuto.targetFps <= 24);
  assert.ok(lightPlan.width < fullPlan.width);
  assert.equal(fullPlan.width, 1280);
});
