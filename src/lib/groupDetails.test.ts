import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isImageCrop, moveImageCrop, parseStoredImageCrop } from './groupDetails';

test('crop gestures resize and move within the image bounds', () => {
  const full = { x: 0, y: 0, width: 1, height: 1 };
  const cropped = moveImageCrop(full, 'resize-se', -0.5, -0.25);
  assert.deepEqual(cropped, { x: 0, y: 0, width: 0.5, height: 0.75 });
  assert.deepEqual(moveImageCrop(cropped, 'move', 2, -1), { x: 0.5, y: 0, width: 0.5, height: 0.75 });
  assert.deepEqual(moveImageCrop(full, 'resize-nw', 0.25, 0.5), { x: 0.25, y: 0.5, width: 0.75, height: 0.5 });
  const smallest = moveImageCrop(full, 'resize-nw', 2, 2);
  assert.ok(smallest.width > 0 && smallest.height > 0 && isImageCrop(smallest));
});

test('stored crops validate their bounds and reject invalid data', () => {
  const crop = { x: 0.25, y: 0.2, width: 0.5, height: 0.8 };
  assert.deepEqual(parseStoredImageCrop(JSON.stringify(crop)), crop);
  assert.equal(parseStoredImageCrop(null), null);
  assert.equal(isImageCrop({ ...crop, width: 0.8 }), false);
  assert.equal(isImageCrop({ ...crop, height: 0 }), false);
  assert.throws(() => parseStoredImageCrop('{"x":0}'), /invalid/);
});
