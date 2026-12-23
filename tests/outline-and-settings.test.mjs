import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const domUtils = require('../src/core/dom-utils.js');
const settingsLib = require('../src/core/settings.js');
const parser = require('../src/features/outline/heading-parser.js');
const outlineNav = require('../src/features/outline/navigation.js');
const imageViewer = require('../src/features/image-viewer/index.js');

test('normalizeSettings provides clean defaults and migrates legacy flat drawio keys', () => {
  const defaults = settingsLib.normalizeSettings();
  assert.equal(defaults.drawio.enabled, true);
  assert.equal(defaults.drawio.preload, true);
  assert.equal(defaults.drawio.ui, 'kennedy');
  assert.equal(defaults.imageViewer.enabled, true);
  assert.equal(defaults.outline.enabled, true);
  assert.equal(defaults.outline.width, 240);
  assert.equal(defaults.outline.maxLevel, 4);
  assert.equal(defaults.pageWidth.enabled, true);
  assert.equal(defaults.pageWidth.width, 960);
  assert.equal(defaults.typography.bodyFont, 'notion');
  assert.equal(defaults.typography.codeFont, 'notion');
  assert.equal(defaults.typography.codeSize, 0);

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
  assert.equal(migrated.drawio.preload, true);
  assert.equal(
    settingsLib.normalizeSettings({ drawio: { preload: false } }).drawio.preload,
    false
  );

  // Clamping out-of-range values
  const clamped = settingsLib.normalizeSettings({
    imageViewer: { enabled: false },
    pageWidth: { enabled: true, width: 5000 },
    outline: { enabled: true, width: 99, maxLevel: 9 },
    typography: { bodyFont: 'invalid', codeFont: 'hack', codeSize: 99 },
  });
  assert.equal(clamped.imageViewer.enabled, false);
  assert.equal(clamped.pageWidth.width, 1800);
  assert.equal(clamped.outline.width, 180);
  assert.equal(clamped.outline.maxLevel, 4);
  for (const level of [2, 4, 5, 6]) {
    assert.equal(settingsLib.normalizeSettings({ outline: { maxLevel: level } }).outline.maxLevel, level);
  }
  assert.equal(clamped.typography.bodyFont, 'notion');
  assert.equal(clamped.typography.codeFont, 'hack');
  assert.equal(clamped.typography.codeSize, 18);
});

test('legacy outline maxLevel 3 migrates to H1–H4 default while explicit modern 3 is preserved', () => {
  // Old storage payloads have no schemaVersion and persisted the old H1–H3 default.
  assert.equal(settingsLib.normalizeSettings({ outline: { maxLevel: 3 } }).outline.maxLevel, 4);
  // An explicit H1–H2 choice must survive migration.
  assert.equal(settingsLib.normalizeSettings({ outline: { maxLevel: 2 } }).outline.maxLevel, 2);

  const modern = settingsLib.normalizeSettings({
    schemaVersion: 2,
    outline: { maxLevel: 3 },
  });
  assert.equal(modern.schemaVersion, 2);
  assert.equal(modern.outline.maxLevel, 3);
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

test('buildHeadingTree supports H4–H6 nesting and filters by configurable maxLevel', () => {
  const flat = [
    { id: '1', level: 1, text: 'L1' },
    { id: '2', level: 2, text: 'L2' },
    { id: '3', level: 3, text: 'L3' },
    { id: '4', level: 4, text: 'L4' },
    { id: '5', level: 5, text: 'L5' },
    { id: '6', level: 6, text: 'L6' },
  ];

  const tree6 = parser.buildHeadingTree(flat, 6);
  let node = tree6[0];
  for (const expectedId of ['1', '2', '3', '4', '5', '6']) {
    assert.equal(node.id, expectedId);
    node = node.children[0];
  }
  assert.equal(node, undefined);

  const tree4 = parser.buildHeadingTree(flat, 4);
  const l4 = tree4[0].children[0].children[0].children[0];
  assert.equal(l4.id, '4');
  assert.equal(l4.children.length, 0);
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

test('computeOutlineLayout picks hidden, collapsed, or push accurately', () => {
  // No headings -> hidden
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 1600,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: false,
    }),
    { mode: 'hidden', pushPx: 0 }
  );

  // Wide viewport still pushes so main content stays centered between left sidebar and right outline
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 1920,
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: true,
    }),
    { mode: 'push', pushPx: 264 }
  );

  // Medium viewport with custom outline width pushes by outlineWidth + 24
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 1440,
      outlineWidth: 280,
      isOpen: true,
      hasHeadings: true,
    }),
    { mode: 'push', pushPx: 304 }
  );

  // Narrow viewport auto-collapses unless manually opened
  assert.deepEqual(
    parser.computeOutlineLayout({
      viewportWidth: 980,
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
      outlineWidth: 240,
      isOpen: true,
      hasHeadings: true,
      manualOverride: true,
    }),
    { mode: 'push', pushPx: 264 }
  );
});

test('extractPageIdFromUrl handles Notion slugs, bare IDs, hyphenated UUIDs, and ?p= params', () => {
  assert.equal(
    parser.extractPageIdFromUrl(
      'https://app.notion.com/p/Title-34d7344d42e78188b419d79ee3ce794b'
    ),
    '34d7344d-42e7-8188-b419-d79ee3ce794b'
  );
  assert.equal(
    parser.extractPageIdFromUrl(
      'https://www.notion.so/cloudy/34d7344d42e78188b419d79ee3ce794b?v=abc'
    ),
    '34d7344d-42e7-8188-b419-d79ee3ce794b'
  );
  assert.equal(
    parser.extractPageIdFromUrl(
      'https://www.notion.so/workspace?p=34d7344d42e78188b419d79ee3ce794b&pm=s'
    ),
    '34d7344d-42e7-8188-b419-d79ee3ce794b'
  );
  assert.equal(parser.extractPageIdFromUrl('https://www.notion.so/login'), null);
});

test('extractHeadingsFromRecordMap traverses v2/v3 blocks in DFS order and skips sub-pages/toggles', () => {
  const rootId = '00000000-0000-0000-0000-000000000001';
  const blocks = {
    [rootId]: {
      value: {
        value: {
          id: rootId,
          type: 'page',
          content: ['b-h1', 'b-col-list', 'b-toggle', 'b-subpage', 'b-h2-bottom'],
        },
        role: 'editor',
      },
    },
    'b-h1': {
      value: {
        id: 'b-h1',
        type: 'header',
        properties: { title: [['0. 一图看懂：'], ['frameworks/native', [['c']]]] },
      },
    },
    'b-col-list': {
      value: { id: 'b-col-list', type: 'column_list', content: ['b-col'] },
    },
    'b-col': {
      value: { id: 'b-col', type: 'column', content: ['b-h3-in-col'] },
    },
    'b-h3-in-col': {
      value: {
        value: {
          id: 'b-h3-in-col',
          type: 'sub_sub_header',
          properties: { title: [['核心维度速查对比']] },
        },
      },
    },
    'b-toggle': {
      value: { id: 'b-toggle', type: 'toggle', content: ['b-hidden-h2'] },
    },
    'b-hidden-h2': {
      value: { id: 'b-hidden-h2', type: 'sub_header', properties: { title: [['折叠里不该出现']] } },
    },
    'b-subpage': {
      value: { id: 'b-subpage', type: 'page', content: ['b-subpage-h1'] },
    },
    'b-subpage-h1': {
      value: { id: 'b-subpage-h1', type: 'header', properties: { title: [['子页面标题不该出现']] } },
    },
    'b-h2-bottom': {
      value: {
        id: 'b-h2-bottom',
        type: 'sub_header',
        properties: { title: [['6. 深度剖析（虚拟化底部章节）']] },
      },
    },
  };

  const res = parser.extractHeadingsFromRecordMap(blocks, rootId, 3);
  assert.deepEqual(
    res.headings.map((h) => [h.id, h.level, h.text]),
    [
      ['b-h1', 1, '0. 一图看懂：frameworks/native'],
      ['b-h3-in-col', 3, '核心维度速查对比'],
      ['b-h2-bottom', 2, '6. 深度剖析（虚拟化底部章节）'],
    ]
  );
  assert.ok(res.headings[0].orderIndex < res.headings[2].orderIndex);
  assert.ok(res.headings[2].ratio > res.headings[0].ratio);
  assert.equal(res.blockOrderMap['b-hidden-h2'], undefined);
  assert.equal(res.blockOrderMap['b-subpage-h1'], undefined);
});

test('extractHeadingsFromRecordMap recognizes Notion header_4 blocks and honors maxLevel 4–6', () => {
  const rootId = '00000000-0000-0000-0000-000000000002';
  const blocks = {
    [rootId]: { id: rootId, type: 'page', content: ['b-h3', 'b-h4', 'b-h5', 'b-h6'] },
    'b-h3': { id: 'b-h3', type: 'sub_sub_header', properties: { title: [['三级']] } },
    'b-h4': { id: 'b-h4', type: 'header_4', properties: { title: [['四级标题']] } },
    'b-h5': { id: 'b-h5', type: 'header_5', properties: { title: [['五级标题']] } },
    'b-h6': { id: 'b-h6', type: 'header_6', properties: { title: [['六级标题']] } },
  };

  assert.deepEqual(
    parser.extractHeadingsFromRecordMap(blocks, rootId, 3).headings.map((h) => [h.id, h.level]),
    [['b-h3', 3]]
  );
  assert.deepEqual(
    parser.extractHeadingsFromRecordMap(blocks, rootId, 4).headings.map((h) => [h.id, h.level]),
    [
      ['b-h3', 3],
      ['b-h4', 4],
    ]
  );
  assert.deepEqual(
    parser.extractHeadingsFromRecordMap(blocks, rootId, 6).headings.map((h) => [h.id, h.level, h.text]),
    [
      ['b-h3', 3, '三级'],
      ['b-h4', 4, '四级标题'],
      ['b-h5', 5, '五级标题'],
      ['b-h6', 6, '六级标题'],
    ]
  );
});

test('mergeOutlineHeadings preserves off-screen API headings while reflecting live DOM edits', () => {
  const apiHeadings = [
    { id: 'h1', level: 1, text: '旧标题', orderIndex: 1, ratio: 0.1, el: null },
    { id: 'h2', level: 2, text: '中段章节', orderIndex: 5, ratio: 0.5, el: null },
    { id: 'h3', level: 2, text: '底部虚拟化章节', orderIndex: 9, ratio: 0.9, el: null },
  ];
  const fakeEl1 = { id: 'el1' };
  const fakeElNew = { id: 'elNew' };
  const domHeadings = [
    { id: 'h1', level: 1, text: '实时编辑后的标题', el: fakeEl1 },
    { id: 'h-new', level: 2, text: '刚敲出来的新标题', el: fakeElNew },
  ];

  const merged = parser.mergeOutlineHeadings(apiHeadings, domHeadings);
  assert.deepEqual(
    merged.map((h) => [h.id, h.text, Boolean(h.el)]),
    [
      ['h1', '实时编辑后的标题', true],
      ['h-new', '刚敲出来的新标题', true],
      ['h2', '中段章节', false],
      ['h3', '底部虚拟化章节', false],
    ]
  );
});

test('DOM-only headings never pass off their list index as an API block order', () => {
  const live = { id: 'new', level: 1, text: 'New' };
  const api = { id: 'old', level: 1, text: 'Old', orderIndex: 95, ratio: 0.95 };
  for (const snapshot of [[], [api]]) {
    const item = parser.mergeOutlineHeadings(snapshot, [live]).find((h) => h.id === 'new');
    assert.equal(item.orderIndex, undefined);
    assert.equal(item.ratio, undefined);
  }
});

test('hydration follows list children and synced references but skips subpages and toggles', () => {
  for (const type of ['bulleted_list', 'numbered_list', 'to_do', 'paragraph']) {
    assert.deepEqual(parser.outlineChildren({ type, content: ['heading'] }, false), ['heading']);
  }
  const ref = { type: 'transclusion_reference', format: { transclusion_reference_pointer: { id: 'src' } } };
  assert.deepEqual(parser.outlineChildren(ref, false), ['src']);
  for (const type of ['page', 'toggle']) {
    assert.deepEqual(parser.outlineChildren({ type, content: ['hidden'] }, false), []);
  }
});

test('imageViewer computeFitScale fits large images inside padded viewport and caps small images at 1.0', () => {
  // Large 2400x1600 diagram in 1600x960 viewport (padX=64, padY=128 -> avail 1536x832)
  const largeFit = imageViewer.computeFitScale(2400, 1600, 1600, 960);
  assert.ok(Math.abs(largeFit - 832 / 1600) < 1e-6);

  // Small 400x300 raster image should not upscale past 100%
  const smallFit = imageViewer.computeFitScale(400, 300, 1600, 960);
  assert.equal(smallFit, 1);

  // Vector SVG with maxFit=1.6 scales up crisply so diagrams open larger than page width
  const svgFit = imageViewer.computeFitScale(700, 300, 1600, 960, 112, 148, 1.6);
  assert.equal(svgFit, 1.6);

  // Huge panoramic image clamps down cleanly to >= 0.25
  const ultraWideFit = imageViewer.computeFitScale(20000, 1000, 1200, 800);
  assert.equal(ultraWideFit, 0.25);
});

test('imageViewer computeZoomAroundPoint keeps cursor anchor point stationary and clamps scale', () => {
  // Image centered at (800, 480) with scale=1, tx=0, ty=0.
  // Zoom to 2x around cursor at (900, 530) -> dx=+100, dy=+50 -> next tx = 100 - 100*2 = -100, ty = 50 - 50*2 = -50
  const zoomed = imageViewer.computeZoomAroundPoint({
    scale: 1,
    tx: 0,
    ty: 0,
    nextScale: 2,
    cursorX: 900,
    cursorY: 530,
    centerX: 800,
    centerY: 480,
  });
  assert.equal(zoomed.scale, 2);
  assert.equal(zoomed.tx, -100);
  assert.equal(zoomed.ty, -50);

  // Verify upper clamp at 5x and lower clamp at 0.25x
  const clampedMax = imageViewer.computeZoomAroundPoint({
    scale: 2,
    tx: -100,
    ty: -50,
    nextScale: 20,
    cursorX: 800,
    cursorY: 480,
    centerX: 800,
    centerY: 480,
  });
  assert.equal(clampedMax.scale, 5);

  const clampedMin = imageViewer.computeZoomAroundPoint({
    scale: 1,
    tx: 0,
    ty: 0,
    nextScale: 0.01,
    cursorX: 800,
    cursorY: 480,
    centerX: 800,
    centerY: 480,
  });
  assert.equal(clampedMin.scale, 0.25);
});

test('outline navigation easeOutCubic launches immediately and computeGlideDuration stays snappy', () => {
  assert.equal(outlineNav.easeOutCubic(0), 0);
  assert.equal(outlineNav.easeOutCubic(1), 1);
  // Strong ease-out moves significantly faster than linear (and much faster than smoothstep) at t=0.1
  assert.ok(outlineNav.easeOutCubic(0.1) > 0.25);
  // Duration stays fast (140ms..260ms) across short and multi-screen jumps
  assert.equal(outlineNav.computeGlideDuration(10, 800), 141);
  const oneScreen = outlineNav.computeGlideDuration(800, 800);
  assert.ok(oneScreen >= 180 && oneScreen <= 210, `expected snappy 1-screen duration, got ${oneScreen}`);
  assert.equal(outlineNav.computeGlideDuration(20000, 800), 260);
});

test('outline navigation retargetGlide preserves exact current scroll position without velocity stall', () => {
  const anim = { from: 0, goal: 1000, start: 100, duration: 200 };
  // At now = 150 (t = 0.25), eased = 1 - 0.75^3 = 0.578125, currentTop = 578.125
  const eased = outlineNav.easeOutCubic(0.25);
  const currentTop = 1000 * eased;
  const retargeted = outlineNav.retargetGlide(anim, currentTop, 1120, 150, 800);
  // Keeps the same start & duration (no reset to zero velocity) and matches currentTop at t=0.25
  assert.equal(retargeted.start, 100);
  assert.equal(retargeted.duration, 200);
  assert.equal(retargeted.goal, 1120);
  const evalNow = retargeted.from + (retargeted.goal - retargeted.from) * eased;
  assert.ok(Math.abs(evalNow - currentTop) < 1e-6);
});

test('measureNativeScrollbarWidth returns 0 without DOM and measures classic vs overlay scrollbars accurately', () => {
  assert.equal(domUtils.measureNativeScrollbarWidth(), 0);

  const origDocument = globalThis.document;
  try {
    for (const [offsetWidth, clientWidth, expected] of [
      [100, 100, 0],
      [100, 85, 15],
      [100, 83, 17],
      [100, 104, 0],
    ]) {
      let appended = false;
      let removed = false;
      globalThis.document = {
        documentElement: {
          appendChild(el) {
            appended = true;
            el.offsetWidth = offsetWidth;
            el.clientWidth = clientWidth;
          },
        },
        createElement() {
          return {
            style: {},
            offsetWidth: 0,
            clientWidth: 0,
            remove() {
              removed = true;
            },
          };
        },
      };
      assert.equal(domUtils.measureNativeScrollbarWidth(), expected);
      assert.equal(appended, true);
      assert.equal(removed, true);
    }
  } finally {
    if (origDocument === undefined) delete globalThis.document;
    else globalThis.document = origDocument;
  }
});

test('Windows classic scrollbar push styles use symmetric gutters and outline resize handle has high-contrast hover/drag states', () => {
  const css = readFileSync(new URL('../src/content.css', import.meta.url), 'utf8');
  assert.match(css, /html\.nk-classic-scrollbar\.nk-outline-push[\s\S]*?scrollbar-gutter:\s*stable both-edges\s*!important/);
  assert.match(css, /html\.nk-classic-scrollbar\.nk-outline-push[\s\S]*?::-webkit-scrollbar\s*\{[\s\S]*?width:\s*6px\s*!important/);
  assert.match(css, /html\.nk-classic-scrollbar\.nk-outline-push[\s\S]*?::-webkit-scrollbar-button\s*\{[\s\S]*?display:\s*none\s*!important/);

  const outlineSrc = readFileSync(new URL('../src/features/outline/index.js', import.meta.url), 'utf8');
  assert.match(outlineSrc, /\.nk-outline\s+\.nk-resize-handle:hover::after/);
  assert.match(outlineSrc, /\.nk-outline\s+\.nk-resize-handle\.is-dragging::after/);
  assert.match(outlineSrc, /--resize-hover:\s*rgba\(55,\s*53,\s*47,\s*0\.42\)/);
});
