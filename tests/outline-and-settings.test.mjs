import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const settingsLib = require('../src/core/settings.js');
const parser = require('../src/features/outline/heading-parser.js');

test('normalizeSettings provides clean defaults and migrates legacy flat drawio keys', () => {
  const defaults = settingsLib.normalizeSettings();
  assert.equal(defaults.drawio.enabled, true);
  assert.equal(defaults.drawio.ui, 'kennedy');
  assert.equal(defaults.outline.enabled, true);
  assert.equal(defaults.outline.width, 240);
  assert.equal(defaults.pageWidth.enabled, true);
  assert.equal(defaults.pageWidth.width, 960);

  // Legacy flat keys from v0.1 notion-drawio-studio migrate seamlessly
  const migrated = settingsLib.normalizeSettings({
    ui: 'simple',
    lang: 'en',
    background: 'adaptive',
    border: 24,
  });
  assert.equal(migrated.drawio.ui, 'simple');
  assert.equal(migrated.drawio.lang, 'en');
  assert.equal(migrated.drawio.background, 'adaptive');
  assert.equal(migrated.drawio.border, 24);

  // Clamping out-of-range values
  const clamped = settingsLib.normalizeSettings({
    pageWidth: { enabled: true, width: 5000 },
    outline: { enabled: true, width: 99, maxLevel: 9 },
  });
  assert.equal(clamped.pageWidth.width, 1800);
  assert.equal(clamped.outline.width, 180);
  assert.equal(clamped.outline.maxLevel, 3);
});

test('buildHeadingTree nests H1/H2/H3 cleanly including skipped levels and maxLevel filtering', () => {
  const flat = [
    { id: '1', level: 1, text: '输入法机制' },
    { id: '2', level: 2, text: '输入法框架设计' },
    { id: '3', level: 3, text: '核心数据' },
    { id: '4', level: 3, text: 'IMMS 初始化' },
    { id: '5', level: 1, text: '实现' },
    { id: '6', level: 3, text: '跳过 H2 的子节点' },
    { id: '7', level: 2, text: '   ' }, // empty should be ignored
  ];

  const tree3 = parser.buildHeadingTree(flat, 3);
  assert.equal(tree3.length, 2);
  assert.equal(tree3[0].id, '1');
  assert.equal(tree3[0].children.length, 1);
  assert.equal(tree3[0].children[0].id, '2');
  assert.equal(tree3[0].children[0].children.length, 2);
  assert.equal(tree3[1].id, '5');
  assert.equal(tree3[1].children.length, 1);
  assert.equal(tree3[1].children[0].id, '6');

  const tree2 = parser.buildHeadingTree(flat, 2);
  assert.equal(tree2.length, 2);
  assert.equal(tree2[0].children[0].children.length, 0);
  assert.equal(tree2[1].children.length, 0);
});

test('filterHeadingTree preserves matching nodes and ancestor context', () => {
  const tree = parser.buildHeadingTree([
    { id: '1', level: 1, text: '设计' },
    { id: '2', level: 2, text: '输入法框架' },
    { id: '3', level: 3, text: 'IMMS 初始化' },
    { id: '4', level: 3, text: '应用发起请求' },
    { id: '5', level: 1, text: '实现细节' },
  ]);

  const filtered = parser.filterHeadingTree(tree, 'imms');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, '1');
  assert.equal(filtered[0].children.length, 1);
  assert.equal(filtered[0].children[0].children.length, 1);
  assert.equal(filtered[0].children[0].children[0].id, '3');
});

test('computeActiveHeadingId selects last heading above threshold or first when above all', () => {
  const positions = [
    { id: 'h1', top: -200 },
    { id: 'h2', top: 40 },
    { id: 'h3', top: 115 },
    { id: 'h4', top: 380 },
  ];
  assert.equal(parser.computeActiveHeadingId(positions, 120), 'h3');
  assert.equal(parser.computeActiveHeadingId(positions, 120, { atBottom: true }), 'h4');
  assert.equal(
    parser.computeActiveHeadingId(
      [
        { id: 'h1', top: 200 },
        { id: 'h2', top: 450 },
      ],
      120
    ),
    'h1'
  );
  assert.equal(parser.computeActiveHeadingId([], 120), null);
});

test('computeOutlineLayout picks hidden, collapsed, float, or push accurately', () => {
  // No headings -> hidden
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 1600,
      contentRight: 1100,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: false,
    }),
    { mode: 'hidden', pushPx: 0 }
  );

  // Plenty of blank right margin -> float without pushing
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 1600,
      contentRight: 1180,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: true,
    }),
    { mode: 'float', pushPx: 0 }
  );

  // Full-width / wide custom width encroaching on right edge -> push content left
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 1440,
      contentRight: 1360,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: true,
    }),
    { mode: 'push', pushPx: 264 }
  );

  // Narrow viewport auto-collapses unless manually opened
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 980,
      contentRight: 920,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: true,
      manualOverride: false,
    }),
    { mode: 'collapsed', pushPx: 0 }
  );

  // Narrow viewport with manualOverride=true expands in push mode
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 980,
      contentRight: 920,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: true,
      manualOverride: true,
    }),
    { mode: 'push', pushPx: 264 }
  );
});
