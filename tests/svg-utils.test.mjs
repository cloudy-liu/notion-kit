import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const svgUtils = require('../src/features/drawio/svg-utils.js');
const notionApi = require('../src/features/drawio/notion-api.js');

test('extractFilenameFromUrl handles Notion attachment proxy URLs and S3 URLs', () => {
  assert.equal(
    svgUtils.extractFilenameFromUrl(
      'https://app.notion.com/image/attachment%3Aa1b2c3d4-1111-2222-3333-444455556666%3Aimms-init.drawio.svg?table=block&id=abc&spaceId=def'
    ),
    'imms-init.drawio.svg'
  );

  assert.equal(
    svgUtils.extractFilenameFromUrl(
      'https://www.notion.so/image/https%3A%2F%2Fprod-files-secure.s3.us-west-2.amazonaws.com%2Fabc%2Fdef%2Farch.drawio.svg?table=block'
    ),
    'arch.drawio.svg'
  );

  assert.equal(
    svgUtils.extractFilenameFromUrl(
      'https://app.notion.com/image/attachment%3A11111111-1111-1111-1111-111111111111%3Aattachment%3A22222222-2222-2222-2222-222222222222%3Aflow.drawio.svg?cache=v2'
    ),
    'flow.drawio.svg'
  );

  // Notion 2025/2026 img.notionusercontent.com CDN with /size/w=... suffix & encoded %2F path
  assert.equal(
    svgUtils.extractFilenameFromUrl(
      'https://img.notionusercontent.com/s3/prod-files-secure%2F8a57344d-42e7-813c-9ddb-00037c64bff6%2Fe8be5387-bd9e-4258-a747-c1c128d7d914%2FmT84L4RF3WyZ71gtGGoXJBiNbhRie1x6PrpWBt9M_A0.drawio.svg/size/w=1420?exp=1797010000&sig=abc'
    ),
    'mT84L4RF3WyZ71gtGGoXJBiNbhRie1x6PrpWBt9M_A0.drawio.svg'
  );

  assert.equal(
    notionApi.extractSpaceIdFromUrl(
      'https://img.notionusercontent.com/s3/prod-files-secure%2F8a57344d-42e7-813c-9ddb-00037c64bff6%2Fe8be5387-bd9e-4258-a747-c1c128d7d914%2FmT84.drawio.svg/size/w=1420?exp=123'
    ),
    '8a57344d-42e7-813c-9ddb-00037c64bff6'
  );

  assert.equal(
    notionApi.extractSpaceIdFromUrl(
      'https://file.notion.so/f/f/8a57344d-42e7-813c-9ddb-00037c64bff6/e8be5387-bd9e-4258-a747-c1c128d7d914/mT84.drawio.svg?expirationTimestamp=123'
    ),
    '8a57344d-42e7-813c-9ddb-00037c64bff6'
  );

  assert.equal(svgUtils.isDrawioSvgFilename('flow.drawio.svg'), true);
  assert.equal(svgUtils.isDrawioSvgFilename('flow.DRAWIO.SVG'), true);
  assert.equal(svgUtils.isDrawioSvgFilename('plain.svg'), false);
  assert.equal(svgUtils.isDrawioSvgFilename('photo.png'), false);
});

test('UTF-8 base64 SVG data URI round-trips CJK text accurately', () => {
  const sample =
    '<svg xmlns="http://www.w3.org/2000/svg" width="701px" height="296px"><text>输入法框架设计：IMMS 初始化</text></svg>';
  const uri = svgUtils.encodeSvgDataUri(sample);
  assert.ok(uri.startsWith('data:image/svg+xml;base64,'));
  const decoded = svgUtils.decodeSvgDataUri(uri);
  assert.ok(decoded.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(decoded.includes('输入法框架设计：IMMS 初始化'));
});

test('parseSvgDimensions reads px attributes and falls back to viewBox', () => {
  const dims1 = svgUtils.parseSvgDimensions(
    '<svg width="718px" height="328px" viewBox="-0.5 -0.5 718 328"></svg>'
  );
  assert.equal(dims1.width, 718);
  assert.equal(dims1.height, 328);
  assert.ok(Math.abs(dims1.aspect - 328 / 718) < 1e-9);

  const dims2 = svgUtils.parseSvgDimensions('<svg viewBox="0 0 1200 600"></svg>');
  assert.equal(dims2.width, 1200);
  assert.equal(dims2.height, 600);
  assert.equal(dims2.aspect, 0.5);
});

test('normalizeSvgBackground injects opaque white background covering negative viewBox and preserves mxfile', () => {
  const transparentSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" style="background: transparent; color-scheme: light dark;" width="701px" height="296px" viewBox="-0.5 -0.5 701 296" content="&lt;mxfile&gt;&lt;diagram&gt;abc&lt;/diagram&gt;&lt;/mxfile&gt;"><defs/><g><rect x="0" y="0" width="50" height="20"/></g></svg>';

  const white = svgUtils.normalizeSvgBackground(transparentSvg, 'white');
  assert.ok(white.includes('background-color: #ffffff; color-scheme: light;'));
  assert.ok(
    white.includes('<rect data-nds-bg="true" fill="#ffffff" x="-0.5" y="-0.5" width="701" height="296"/>')
  );
  assert.ok(white.includes('content="&lt;mxfile&gt;&lt;diagram&gt;abc&lt;/diagram&gt;&lt;/mxfile&gt;"'));

  const whiteAgain = svgUtils.normalizeSvgBackground(white, 'white');
  assert.equal((whiteAgain.match(/data-nds-bg="true"/g) || []).length, 1);

  const adaptive = svgUtils.normalizeSvgBackground(transparentSvg, 'adaptive');
  assert.ok(adaptive.includes('color-scheme: light dark;'));
  assert.ok(adaptive.includes('light-dark(#ffffff, #191919)'));
});

test('extractMxfileFromSvg extracts decoded <mxfile> XML and falls back safely', () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" content="&lt;mxfile host=&quot;test&quot;&gt;&lt;diagram&gt;abc&lt;/diagram&gt;&lt;/mxfile&gt;"><defs/></svg>';
  assert.equal(
    svgUtils.extractMxfileFromSvg(svg),
    '<mxfile host="test"><diagram>abc</diagram></mxfile>'
  );

  const rawMx = '<mxfile host="direct"><diagram>xyz</diagram></mxfile>';
  assert.equal(svgUtils.extractMxfileFromSvg(rawMx), rawMx);

  const plainSvg = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
  assert.equal(svgUtils.extractMxfileFromSvg(plainSvg), plainSvg);
});

test('createBlankDiagramSvg produces valid white-bg starter diagram with embedded mxGraphModel', () => {
  const blank = svgUtils.createBlankDiagramSvg({ label: '双击编辑图表', background: 'white' });
  assert.ok(blank.includes('content="&lt;mxfile'));
  assert.ok(blank.includes('background=&quot;#ffffff&quot;'));
  assert.ok(blank.includes('双击编辑图表'));
  assert.ok(blank.includes('data-nds-bg="true"'));
  const dims = svgUtils.parseSvgDimensions(blank);
  assert.equal(dims.width, 320);
  assert.equal(dims.height, 96);
});

test('buildEditorUrl uses full diagrams.net embed mode instead of embedInline', () => {
  const url = svgUtils.buildEditorUrl({ ui: 'kennedy', lang: 'zh' });
  assert.ok(url.startsWith('https://embed.diagrams.net/?'));
  assert.ok(url.includes('embed=1'));
  assert.ok(url.includes('proto=json'));
  assert.ok(url.includes('ui=kennedy'));
  assert.ok(url.includes('lang=zh'));
  assert.ok(url.includes('noSaveBtn=1'));
  assert.ok(url.includes('noExitBtn=1'));
  assert.ok(url.includes('saveAndExit=0'));
  assert.ok(!url.includes('embedInline=1'));
});

test('normalizeDrawioConfig defaults preload=true and getEditorInstanceKey tracks iframe-affecting fields', () => {
  assert.equal(svgUtils.normalizeDrawioConfig({}).preload, true);
  assert.equal(svgUtils.normalizeDrawioConfig({ preload: false }).preload, false);

  const keyA = svgUtils.getEditorInstanceKey({ ui: 'kennedy', lang: 'zh', background: 'white', border: 16, preload: true });
  const keySame = svgUtils.getEditorInstanceKey({ ui: 'kennedy', lang: 'zh', background: 'white', border: 40, preload: false });
  const keyDiffUi = svgUtils.getEditorInstanceKey({ ui: 'simple', lang: 'zh', background: 'white' });
  const keyDiffLang = svgUtils.getEditorInstanceKey({ ui: 'kennedy', lang: 'en', background: 'white' });
  const keyDiffBg = svgUtils.getEditorInstanceKey({ ui: 'kennedy', lang: 'zh', background: 'adaptive' });

  assert.equal(keyA, keySame);
  assert.notEqual(keyA, keyDiffUi);
  assert.notEqual(keyA, keyDiffLang);
  assert.notEqual(keyA, keyDiffBg);
});

test('buildImageFormatArgs uses responsive page width for wide diagrams and natural width for compact ones', () => {
  const wide = notionApi.buildImageFormatArgs({
    url: 'https://s3.example/wide.drawio.svg',
    width: 1420.4,
    height: 710.2,
  });
  assert.equal(wide.block_preserve_scale, true);
  assert.equal(wide.block_full_width, false);
  assert.equal(wide.block_page_width, true);
  assert.equal(wide.block_width, undefined);
  assert.ok(Math.abs(wide.block_aspect_ratio - 710 / 1420) < 1e-6);

  const compact = notionApi.buildImageFormatArgs({
    url: 'https://s3.example/small.drawio.svg',
    width: 480,
    height: 240,
  });
  assert.equal(compact.block_preserve_scale, true);
  assert.equal(compact.block_page_width, false);
  assert.equal(compact.block_width, 480);
  assert.equal(compact.block_aspect_ratio, 0.5);
});

test('isEditableNotionHost allows notion.so/notion.com and excludes notion.site', () => {
  assert.equal(notionApi.isEditableNotionHost('www.notion.so'), true);
  assert.equal(notionApi.isEditableNotionHost('app.notion.com'), true);
  assert.equal(notionApi.isEditableNotionHost('myteam.notion.site'), false);
  assert.equal(notionApi.isEditableNotionHost('example.com'), false);
});
