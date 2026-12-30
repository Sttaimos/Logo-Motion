import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMaskGradientVector,
  computeTextMaskTransform,
  hasClippedImageLayers,
  isTextMaskActive,
} from './textMask';
import { createImageLayer, normalizeImageLayers, updateImageLayer } from './editorialMedia';
import {
  DEFAULT_CONFIG,
  STUDIO_PRESETS,
  normalizeConfig,
  parseProjectJson,
  serializeProject,
} from './config';

test('computeTextMaskTransform guarantees exact loop seam continuity (phase 0 === phase 1)', () => {
  const input = {
    text_mask_x: 62,
    text_mask_y: 41,
    text_mask_scale: 135,
    text_mask_rotation: 18,
    text_mask_motion: 75,
  };
  const t0 = computeTextMaskTransform(0, 1920, 1080, input);
  const t1 = computeTextMaskTransform(1, 1920, 1080, input);
  const tMid = computeTextMaskTransform(0.25, 1920, 1080, input);

  assert.equal(t0.offsetX, t1.offsetX);
  assert.equal(t0.offsetY, t1.offsetY);
  assert.equal(t0.scale, t1.scale);
  assert.equal(t0.rotationRad, t1.rotationRad);
  assert.notEqual(t0.offsetX, tMid.offsetX);
  assert.ok(tMid.scale > t0.scale, 'mid-loop zoom should breathe smoothly');
});

test('computeMaskGradientVector is periodic and respects rotation and motion', () => {
  const v0 = computeMaskGradientVector(0, 1280, 720, 30, 80, 120);
  const v1 = computeMaskGradientVector(1, 1280, 720, 30, 80, 120);
  const vQuarter = computeMaskGradientVector(0.25, 1280, 720, 30, 80, 120);

  assert.equal(v0.x0, v1.x0);
  assert.equal(v0.y0, v1.y0);
  assert.equal(v0.shift, v1.shift);
  assert.notEqual(v0.shift, vQuarter.shift);
});

test('isTextMaskActive and hasClippedImageLayers detect active masking cleanly', () => {
  assert.equal(isTextMaskActive({ text_mask_source: 'none', text_mask_opacity: 100 }), false);
  assert.equal(isTextMaskActive({ text_mask_source: 'custom', text_mask_opacity: 0 }), false);
  assert.equal(isTextMaskActive({ text_mask_source: 'backdrop', text_mask_opacity: 90 }), true);

  const layer = createImageLayer('Retrato', { z: 'front', visible: true, opacity: 100 });
  assert.equal(hasClippedImageLayers([layer]), false);

  const clipped = updateImageLayer([layer], layer.id, { z: 'clip_text' });
  assert.equal(clipped[0].z, 'clip_text');
  assert.equal(hasClippedImageLayers(clipped), true);

  const hidden = updateImageLayer(clipped, layer.id, { visible: false });
  assert.equal(hasClippedImageLayers(hidden), false);
});

test('normalizeImageLayers preserves clip_text z-plane and falls back safely', () => {
  const normalized = normalizeImageLayers([
    { id: 'a', name: 'Textura', z: 'clip_text', scale: 80, opacity: 90 },
    { id: 'b', name: 'Inválida', z: 'unknown_plane', scale: 50 },
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].z, 'clip_text');
  assert.equal(normalized[1].z, 'front');
});

test('normalizeConfig and portable project JSON preserve all text_mask_* fields and embedded asset', () => {
  const cfg = normalizeConfig({
    ...DEFAULT_CONFIG,
    text_mask_source: 'custom',
    text_mask_mode: 'knockout',
    text_mask_fit: 'contain',
    text_mask_scale: 150,
    text_mask_x: 34,
    text_mask_y: 68,
    text_mask_rotation: -25,
    text_mask_opacity: 88,
    text_mask_motion: 45,
    text_mask_matte_color: '#f2ece1',
    image_layers: [createImageLayer('Capa Clip', { z: 'clip_text' })],
  });

  assert.equal(cfg.text_mask_source, 'custom');
  assert.equal(cfg.text_mask_mode, 'knockout');
  assert.equal(cfg.text_mask_fit, 'contain');
  assert.equal(cfg.text_mask_matte_color, '#f2ece1');
  assert.equal(cfg.image_layers[0].z, 'clip_text');

  const json = serializeProject({
    schema: 1,
    name: 'Test Mask Project',
    config: cfg,
    assets: {
      textMaskDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      textMaskName: 'marmol.png',
    },
  });
  const parsed = parseProjectJson(json);
  assert.equal(parsed.config.text_mask_source, 'custom');
  assert.equal(parsed.config.text_mask_mode, 'knockout');
  assert.equal(parsed.config.text_mask_matte_color, '#f2ece1');
  assert.equal(parsed.assets.textMaskName, 'marmol.png');
  assert.equal(parsed.assets.textMaskDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
});

test('new editorial text-masking presets validate cleanly under normalizeConfig', () => {
  const cutout = STUDIO_PRESETS.find((p) => p.id === 'editorial_cutout');
  const prism = STUDIO_PRESETS.find((p) => p.id === 'prism_mask');
  assert.ok(cutout, 'editorial_cutout preset should exist');
  assert.ok(prism, 'prism_mask preset should exist');

  const normCutout = normalizeConfig({ ...DEFAULT_CONFIG, ...cutout!.patch });
  assert.equal(normCutout.text_mask_source, 'backdrop');
  assert.equal(normCutout.text_mask_mode, 'knockout');

  const normPrism = normalizeConfig({ ...DEFAULT_CONFIG, ...prism!.patch });
  assert.equal(normPrism.text_mask_source, 'gradient_flow');
  assert.equal(normPrism.text_mask_mode, 'inside');
});
