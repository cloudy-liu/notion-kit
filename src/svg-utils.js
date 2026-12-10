/**
 * Pure SVG and draw.io helpers for Notion Draw.io Studio.
 * Designed to run both in browser content scripts / popups and in Node.js tests.
 */
(function initSvgUtils(root) {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    ui: 'kennedy',
    lang: 'zh',
    background: 'white', // 'white' | 'adaptive'
    border: 16,
  });

  const VALID_UIS = new Set(['kennedy', 'atlas', 'min', 'simple', 'sketch']);
  const VALID_LANGS = new Set(['auto', 'zh', 'en']);
  const VALID_BACKGROUNDS = new Set(['white', 'adaptive']);

  function normalizeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const borderNum = Number(input.border);
    return {
      ui: VALID_UIS.has(input.ui) ? input.ui : DEFAULT_SETTINGS.ui,
      lang: VALID_LANGS.has(input.lang) ? input.lang : DEFAULT_SETTINGS.lang,
      background: VALID_BACKGROUNDS.has(input.background)
        ? input.background
        : DEFAULT_SETTINGS.background,
      border: Number.isFinite(borderNum) && borderNum >= 0 && borderNum <= 100
        ? Math.round(borderNum)
        : DEFAULT_SETTINGS.border,
    };
  }

  function buildEditorUrl(settings) {
    const cfg = normalizeSettings(settings);
    const params = new URLSearchParams({
      embed: '1',
      proto: 'json',
      spin: '1',
      libraries: '1',
      configure: '1',
      noSaveBtn: '1',
      noExitBtn: '1',
      ui: cfg.ui,
    });
    if (cfg.lang !== 'auto') {
      params.set('lang', cfg.lang);
    }
    return `https://embed.diagrams.net/?${params.toString()}`;
  }

  /**
   * Extract a clean decoded filename from a Notion image proxy URL, attachment URL, or S3 URL.
   */
  function extractFilenameFromUrl(url) {
    if (!url || typeof url !== 'string') {
      return '';
    }
    const clean = url.split('#')[0].split('?')[0];
    const segments = clean.split('/');
    let token = segments[segments.length - 1] || '';

    // Unwrap nested Notion image proxy URLs (/image/https%3A%2F%2F...)
    if (/^https?%3A%2F%2F/i.test(token)) {
      try {
        return extractFilenameFromUrl(decodeURIComponent(token));
      } catch {
        return '';
      }
    }

    try {
      token = decodeURIComponent(token);
    } catch {
      // Keep raw token if malformed percent-encoding
    }

    // Strip Notion's attachment:<uuid>: prefix (including repeated or mangled forms)
    token = token.replace(/^(?:attachment(?::|%3A|3A)[0-9a-f-]{36}(?::|%3A|3A))+/i, '');

    // If still looks like a path after decoding, take final basename
    const slashIdx = token.lastIndexOf('/');
    if (slashIdx >= 0) {
      token = token.slice(slashIdx + 1);
    }
    return token.trim();
  }

  function isDrawioSvgFilename(filename) {
    return typeof filename === 'string' && /\.drawio\.svg$/i.test(filename.trim());
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    if (typeof Buffer !== 'undefined' && typeof btoa !== 'function') {
      return Buffer.from(bytes).toString('base64');
    }
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    if (typeof Buffer !== 'undefined' && typeof atob !== 'function') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function encodeSvgDataUri(svgText) {
    return `data:image/svg+xml;base64,${utf8ToBase64(svgText)}`;
  }

  function decodeSvgDataUri(dataUri) {
    if (typeof dataUri !== 'string') {
      throw new Error('Expected SVG data URI string');
    }
    const commaIdx = dataUri.indexOf(',');
    if (commaIdx < 0) {
      return dataUri;
    }
    const header = dataUri.slice(0, commaIdx);
    const payload = dataUri.slice(commaIdx + 1);
    let svg = /;base64$/i.test(header)
      ? base64ToUtf8(payload)
      : decodeURIComponent(payload);

    if (!svg.trimStart().startsWith('<?xml')) {
      svg = '<?xml version="1.0" encoding="UTF-8"?>\n' + svg;
    }
    return svg;
  }

  function parseSvgOpenTag(svgText) {
    const match = svgText.match(/<svg\b[^>]*>/i);
    return match ? { tag: match[0], index: match.index, end: match.index + match[0].length } : null;
  }

  function parseViewBox(svgOpenTag) {
    const match = svgOpenTag.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
    if (!match) {
      return null;
    }
    const parts = match[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      return null;
    }
    return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
  }

  function parseNumericAttr(svgOpenTag, name) {
    const re = new RegExp(`\\b${name}\\s*=\\s*["']\\s*([0-9]+(?:\\.[0-9]+)?)(?:px)?\\s*["']`, 'i');
    const match = svgOpenTag.match(re);
    if (!match) {
      return null;
    }
    const num = Number(match[1]);
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  /**
   * Extract reliable numeric SVG dimensions (in CSS px) and height/width aspect ratio.
   */
  function parseSvgDimensions(svgText) {
    const open = parseSvgOpenTag(svgText);
    if (!open) {
      return null;
    }
    const vb = parseViewBox(open.tag);
    let width = parseNumericAttr(open.tag, 'width');
    let height = parseNumericAttr(open.tag, 'height');

    if ((!width || !height) && vb && vb.width > 0 && vb.height > 0) {
      width = width || vb.width;
      height = height || vb.height;
    }
    if (!width || !height || width <= 0 || height <= 0) {
      return null;
    }
    return {
      width,
      height,
      aspect: height / width,
      viewBox: vb,
    };
  }

  function upsertSvgStyle(svgOpenTag, nextStyle) {
    if (/\bstyle\s*=\s*["'][^"']*["']/i.test(svgOpenTag)) {
      return svgOpenTag.replace(/\bstyle\s*=\s*["'][^"']*["']/i, `style="${nextStyle}"`);
    }
    return svgOpenTag.slice(0, -1) + ` style="${nextStyle}">`;
  }

  function formatCoord(n) {
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  }

  /**
   * Ensure the exported SVG has a solid background layer so Notion's Lightbox preview,
   * Dark Mode, Desktop app, and Mobile app never show transparent ghosting/overlap.
   */
  function normalizeSvgBackground(svgText, mode) {
    const bgMode = mode === 'adaptive' ? 'adaptive' : 'white';
    const open = parseSvgOpenTag(svgText);
    if (!open) {
      return svgText;
    }

    const vb = parseViewBox(open.tag);
    const rectAttrs = vb
      ? `x="${formatCoord(vb.x)}" y="${formatCoord(vb.y)}" width="${formatCoord(vb.width)}" height="${formatCoord(vb.height)}"`
      : 'x="0" y="0" width="100%" height="100%"';

    const rootStyle = bgMode === 'white'
      ? 'background: #ffffff; background-color: #ffffff; color-scheme: light;'
      : 'background: #ffffff; background-color: light-dark(#ffffff, #191919); color-scheme: light dark;';

    const bgRect = bgMode === 'white'
      ? `<rect data-nds-bg="true" fill="#ffffff" ${rectAttrs}/>`
      : `<rect data-nds-bg="true" fill="#ffffff" ${rectAttrs} style="fill: light-dark(#ffffff, #191919);"/>`;

    const updatedOpenTag = upsertSvgStyle(open.tag, rootStyle);
    let body = svgText.slice(open.end);

    // Remove any previously injected background rect or draw.io's root background rect before first <g>
    const firstGIdx = body.search(/<g\b/i);
    if (firstGIdx >= 0) {
      let preamble = body.slice(0, firstGIdx);
      const rest = body.slice(firstGIdx);

      // Strip prior nds background rect
      preamble = preamble.replace(/<rect\b[^>]*\bdata-nds-bg="true"[^>]*\/>/gi, '');
      // Strip draw.io's root full-size background rect in preamble so we don't duplicate
      preamble = preamble.replace(
        /<rect\b[^>]*\bwidth="100%"[^>]*\bheight="100%"[^>]*\/>/gi,
        ''
      );
      preamble = preamble.replace(
        /<rect\b[^>]*\bheight="100%"[^>]*\bwidth="100%"[^>]*\/>/gi,
        ''
      );

      // In white mode, force light-dark(...) inside style attributes only if needed?
      // No — root color-scheme: light already resolves every light-dark(lightVal, darkVal)
      // inside the SVG to lightVal across Chrome, Safari, Firefox, Electron, and mobile WebViews!
      body = preamble + bgRect + rest;
    } else {
      body = bgRect + body;
    }

    return svgText.slice(0, open.index) + updatedOpenTag + body;
  }

  function unescapeXmlAttr(str) {
    return str
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }

  /**
   * Extract embedded <mxfile>...</mxfile> XML from a draw.io SVG's content attribute.
   * Falls back to the original text if already an <mxfile> or if no content attribute exists.
   */
  function extractMxfileFromSvg(svgText) {
    if (!svgText || typeof svgText !== 'string') {
      return '';
    }
    const trimmed = svgText.trim();
    if (/^<\?xml[\s\S]*?<mxfile\b|^<mxfile\b/i.test(trimmed)) {
      return trimmed;
    }
    const open = parseSvgOpenTag(trimmed);
    if (!open) {
      return trimmed;
    }
    const match = open.tag.match(/\bcontent\s*=\s*"([^"]+)"|\bcontent\s*=\s*'([^']+)'/i);
    if (!match) {
      return trimmed;
    }
    const decoded = unescapeXmlAttr(match[1] || match[2] || '').trim();
    return /<mxfile\b/i.test(decoded) ? decoded : trimmed;
  }

  function escapeXmlAttr(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * Generate a clean, valid starter .drawio.svg containing an editable <mxfile>
   * with white background enabled by default.
   */
  function createBlankDiagramSvg(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const label = opts.label || 'Double-click to edit diagram';
    const bgMode = opts.background === 'adaptive' ? 'adaptive' : 'white';
    const diagramId = 'nds-' + Math.random().toString(36).slice(2, 10);

    const mxfile =
      `<mxfile host="embed.diagrams.net" agent="Notion Draw.io Studio" version="24.0.0">` +
      `<diagram id="${diagramId}" name="Page-1">` +
      `<mxGraphModel dx="900" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169" background="#ffffff" math="0" shadow="0">` +
      `<root>` +
      `<mxCell id="0"/>` +
      `<mxCell id="1" parent="0"/>` +
      `<mxCell id="2" value="${escapeXmlAttr(label)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#f8fafc;strokeColor=#94a3b8;fontColor=#334155;fontSize=13;" vertex="1" parent="1">` +
      `<mxGeometry x="200" y="160" width="260" height="60" as="geometry"/>` +
      `</mxCell>` +
      `</root>` +
      `</mxGraphModel>` +
      `</diagram>` +
      `</mxfile>`;

    const rawSvg =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="320px" height="96px" viewBox="0 0 320 96" content="${escapeXmlAttr(mxfile)}">` +
      `<defs/>` +
      `<g>` +
      `<rect x="16" y="16" width="288" height="64" rx="10" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.25" stroke-dasharray="6 4"/>` +
      `<text x="160" y="53" fill="#475569" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13" text-anchor="middle">${escapeXmlAttr(label)}</text>` +
      `</g>` +
      `</svg>`;

    return normalizeSvgBackground(rawSvg, bgMode);
  }

  function makeDiagramFilename(prefix) {
    const base = (prefix || 'diagram').replace(/[^a-zA-Z0-9_-]/g, '-');
    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const stamp =
      `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-` +
      `${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
    return `${base}-${stamp}.drawio.svg`;
  }

  const api = {
    DEFAULT_SETTINGS,
    normalizeSettings,
    buildEditorUrl,
    extractFilenameFromUrl,
    isDrawioSvgFilename,
    utf8ToBase64,
    base64ToUtf8,
    encodeSvgDataUri,
    decodeSvgDataUri,
    parseSvgDimensions,
    normalizeSvgBackground,
    extractMxfileFromSvg,
    createBlankDiagramSvg,
    makeDiagramFilename,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionDrawioStudioSvg = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
