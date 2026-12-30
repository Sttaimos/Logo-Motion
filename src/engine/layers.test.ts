import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG } from './config';
import {
  MAX_TEXT_LAYERS,
  addTextLayer,
  duplicateTextLayer,
  moveTextLayer,
  normalizeTextLayers,
  removeTextLayer,
  snapPositionToGuides,
  splitTextIntoLayers,
  updateTextLayer,
} from './layers';

test('splitTextIntoLayers creates independent staggered layers from multiline text', () => {
  const layers = splitTextIntoLayers({
    ...DEFAULT_CONFIG,
    text: 'NACHO\nQUIRARTE\nLIVE',
    font: 'brutalist',
    color: '#ffe0b5',
  });
  assert.equal(layers.length, 3);
  assert.deepEqual(
    layers.map((l) => l.text),
    ['NACHO', 'QUIRARTE', 'LIVE']
  );
  assert.ok(layers[0].y < layers[1].y && layers[1].y < layers[2].y);
  assert.equal(layers[0].font, 'brutalist');
  assert.equal(layers[0].color, '#ffe0b5');
  assert.notEqual(layers[0].phaseOffset, layers[1].phaseOffset);
});

test('CRUD helpers add, update, duplicate, reorder, remove, and cap text layers', () => {
  let list = splitTextIntoLayers({ ...DEFAULT_CONFIG, text: 'ALPHA BETA' });
  assert.equal(list.length, 2);

  const added = addTextLayer(list, { text: 'GAMMA' });
  assert.ok(added.created);
  list = added.layers;
  assert.equal(list.length, 3);

  list = updateTextLayer(list, list[0].id, {
    x: 25,
    rotation: 15,
    scale: 62,
    tracking: 18,
    slant: -10,
    lineGap: 24,
    textAlign: 'left',
    text: 'LINE 1\nLINE 2',
  });
  assert.equal(list[0].x, 25);
  assert.equal(list[0].rotation, 15);
  assert.equal(list[0].scale, 62);
  assert.equal(list[0].tracking, 18);
  assert.equal(list[0].slant, -10);
  assert.equal(list[0].lineGap, 24);
  assert.equal(list[0].textAlign, 'left');
  assert.equal(list[0].text, 'LINE 1\nLINE 2');

  list = moveTextLayer(list, list[0].id, 1);
  assert.equal(list[1].text, 'LINE 1\nLINE 2');

  const dup = duplicateTextLayer(list, list[1].id);
  assert.ok(dup.created);
  list = dup.layers;
  assert.equal(list.length, 4);

  list = removeTextLayer(list, dup.created!.id);
  assert.equal(list.length, 3);

  for (let i = 0; i < MAX_TEXT_LAYERS + 3; i++) {
    list = addTextLayer(list).layers;
  }
  assert.equal(list.length, MAX_TEXT_LAYERS);
});

test('normalizeTextLayers drops blank entries and clamps bounds', () => {
  const clean = normalizeTextLayers([
    {
      id: 'a',
      text: 'HERO\nTWO',
      x: 140,
      y: -20,
      scale: 999,
      rotation: 400,
      opacity: 150,
      phaseOffset: 200,
      lineGap: 99,
      textAlign: 'right',
    },
    { id: 'b', text: '   ' },
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].text, 'HERO\nTWO');
  assert.equal(clean[0].x, 95);
  assert.equal(clean[0].y, 5);
  assert.equal(clean[0].scale, 95);
  assert.equal(clean[0].rotation, 180);
  assert.equal(clean[0].opacity, 100);
  assert.equal(clean[0].phaseOffset, 100);
  assert.equal(clean[0].lineGap, 60);
  assert.equal(clean[0].textAlign, 'right');
});

test('snapPositionToGuides snaps to stage center, thirds, and sibling layers', () => {
  const centerSnap = snapPositionToGuides(50.9, 49.2, []);
  assert.equal(centerSnap.x, 50);
  assert.equal(centerSnap.y, 50);
  assert.equal(centerSnap.guideX, 50);
  assert.equal(centerSnap.guideY, 50);

  const siblingSnap = snapPositionToGuides(28.7, 72.1, [{ x: 28, y: 72 }]);
  assert.equal(siblingSnap.x, 28);
  assert.equal(siblingSnap.y, 72);
  assert.equal(siblingSnap.guideX, 28);
  assert.equal(siblingSnap.guideY, 72);

  const freePos = snapPositionToGuides(22.4, 41.8, [{ x: 75, y: 80 }]);
  assert.equal(freePos.guideX, null);
  assert.equal(freePos.guideY, null);
  assert.equal(freePos.x, 22.4);
  assert.equal(freePos.y, 41.8);
});
