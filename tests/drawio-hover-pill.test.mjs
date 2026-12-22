import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/features/drawio/index.js');
const { computeHoverPillPosition } = globalThis.NotionKitDrawioFeature;

const boundsRect = { left: 0, top: 0, width: 1200, height: 800 };
const imgRect = { left: 100, right: 700, top: 200, bottom: 500, width: 600, height: 300 };

test('computeHoverPillPosition centers pill left of native toolbar when space allows', () => {
  const pos = computeHoverPillPosition({
    imgRect,
    boundsRect,
    minTop: 60,
    pillWidth: 64,
    pillHeight: 28,
    toolbarRect: { left: 560, right: 690, top: 210, bottom: 242, width: 130, height: 32 },
  });
  assert.deepEqual(pos, { left: 490, top: 212 });
});

test('computeHoverPillPosition drops pill below toolbar when left space is insufficient', () => {
  const narrowImg = { left: 100, right: 240, top: 200, bottom: 400, width: 140, height: 200 };
  const pos = computeHoverPillPosition({
    imgRect: narrowImg,
    boundsRect,
    minTop: 60,
    pillWidth: 64,
    pillHeight: 28,
    toolbarRect: { left: 150, right: 230, top: 208, bottom: 240, width: 80, height: 32 },
  });
  assert.deepEqual(pos, { left: 166, top: 246 });
});

test('computeHoverPillPosition defaults to top-right inside image when no toolbar exists', () => {
  const pos = computeHoverPillPosition({
    imgRect,
    boundsRect,
    minTop: 60,
    pillWidth: 64,
    pillHeight: 28,
  });
  assert.deepEqual(pos, { left: 628, top: 208 });
});

test('computeHoverPillPosition clamps to minTop and viewport bounds', () => {
  const clamped = computeHoverPillPosition({
    imgRect: { left: 80, right: 190, top: 100, bottom: 140, width: 110, height: 40 },
    boundsRect: { left: 0, top: 0, width: 150, height: 120 },
    minTop: 60,
    pillWidth: 64,
    pillHeight: 28,
  });
  assert.deepEqual(clamped, { left: 78, top: 84 });

  const topClamped = computeHoverPillPosition({
    imgRect: { left: 100, right: 500, top: 10, bottom: 200, width: 400, height: 190 },
    boundsRect,
    minTop: 52,
    pillWidth: 64,
    pillHeight: 28,
  });
  assert.deepEqual(topClamped, { left: 428, top: 52 });
});

test('computeHoverPillPosition falls back to default pill size for invalid dimensions', () => {
  const pos = computeHoverPillPosition({
    imgRect: { left: 100, right: 500, top: 100, bottom: 300, width: 400, height: 200 },
    boundsRect,
    minTop: 8,
    pillWidth: 0,
    pillHeight: -1,
  });
  assert.deepEqual(pos, { left: 428, top: 108 });
});
