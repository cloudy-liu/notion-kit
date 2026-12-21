/**
 * Unified settings schema and storage helper for NotionKit.
 * Supports browser chrome.storage.sync and Node.js unit tests, with automatic
 * backward-compatible migration from legacy flat Draw.io Studio keys.
 */
(function initNotionKitSettings(root) {
  'use strict';

  const BODY_FONT_STACKS = Object.freeze({
    github:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Noto Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"',
    noto: '"Noto Sans SC", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',
    yahei: '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    notion: '',
  });

  const CODE_FONT_STACKS = Object.freeze({
    github:
      'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Cascadia Mono", "Liberation Mono", monospace',
    'cascadia-mono': '"Cascadia Mono", Consolas, ui-monospace, monospace',
    'cascadia-code': '"Cascadia Code", Consolas, ui-monospace, monospace',
    'source-code-pro': '"Source Code Pro", Consolas, ui-monospace, monospace',
    hack: '"Hack", Consolas, ui-monospace, monospace',
    consolas: 'Consolas, "Liberation Mono", ui-monospace, monospace',
    notion: '',
  });

  const DEFAULT_SETTINGS = Object.freeze({
    drawio: Object.freeze({
      enabled: true,
      preload: true,
      ui: 'kennedy',
      lang: 'zh',
      background: 'white', // 'white' | 'adaptive'
      border: 16,
    }),
    outline: Object.freeze({
      enabled: true,
      defaultOpen: true,
      width: 240,
      maxLevel: 4, // 2..6
      hideNativeToc: true,
    }),
    pageWidth: Object.freeze({
      enabled: true,
      width: 960, // px, clamped 680..1800
    }),
    imageViewer: Object.freeze({
      enabled: true,
    }),
    typography: Object.freeze({
      bodyFont: 'notion', // 'notion' (default: untouched) | 'github' | 'noto' | 'yahei'
      codeFont: 'notion', // 'notion' (default: untouched) | 'github' | 'cascadia-mono' | 'cascadia-code' | 'source-code-pro' | 'hack' | 'consolas'
      codeSize: 0, // 0 = default (untouched), or 11..18 px
    }),
  });

  const VALID_UIS = new Set(['kennedy', 'atlas', 'min', 'simple', 'sketch']);
  const SETTINGS_SCHEMA_VERSION = 2;
  const VALID_LANGS = new Set(['auto', 'zh', 'en']);
  const VALID_BACKGROUNDS = new Set(['white', 'adaptive']);
  const VALID_BODY_FONTS = new Set(Object.keys(BODY_FONT_STACKS));
  const VALID_CODE_FONTS = new Set(Object.keys(CODE_FONT_STACKS));

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function normalizeDrawioSettings(raw, legacyFlat) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const flat = legacyFlat && typeof legacyFlat === 'object' ? legacyFlat : {};
    const pick = (key) => (src[key] !== undefined ? src[key] : flat[key]);

    const ui = pick('ui');
    const lang = pick('lang');
    const bg = pick('background');
    const preload = pick('preload');
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.drawio.enabled,
      preload: typeof preload === 'boolean' ? preload : DEFAULT_SETTINGS.drawio.preload,
      ui: VALID_UIS.has(ui) ? ui : DEFAULT_SETTINGS.drawio.ui,
      lang: VALID_LANGS.has(lang) ? lang : DEFAULT_SETTINGS.drawio.lang,
      background: VALID_BACKGROUNDS.has(bg) ? bg : DEFAULT_SETTINGS.drawio.background,
      border: clampInt(pick('border'), 0, 100, DEFAULT_SETTINGS.drawio.border),
    };
  }

  function normalizeOutlineSettings(raw, { legacy = false } = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawLevel = Number(src.maxLevel);
    // Legacy installs persisted the old H1–H3 default explicitly; lift it to H1–H4.
    const maxLevel = legacy && rawLevel === 3 ? DEFAULT_SETTINGS.outline.maxLevel : rawLevel;
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.outline.enabled,
      defaultOpen:
        typeof src.defaultOpen === 'boolean'
          ? src.defaultOpen
          : DEFAULT_SETTINGS.outline.defaultOpen,
      width: clampInt(src.width, 180, 380, DEFAULT_SETTINGS.outline.width),
      maxLevel: [2, 3, 4, 5, 6].includes(maxLevel) ? maxLevel : DEFAULT_SETTINGS.outline.maxLevel,
      hideNativeToc:
        typeof src.hideNativeToc === 'boolean'
          ? src.hideNativeToc
          : DEFAULT_SETTINGS.outline.hideNativeToc,
    };
  }

  function normalizePageWidthSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled:
        typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.pageWidth.enabled,
      width: clampInt(src.width, 680, 1800, DEFAULT_SETTINGS.pageWidth.width),
    };
  }

  function normalizeImageViewerSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled:
        typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.imageViewer.enabled,
    };
  }

  function normalizeTypographySettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawSize = Number(src.codeSize);
    const codeSize =
      Number.isFinite(rawSize) && rawSize > 0
        ? clampInt(rawSize, 11, 18, 13)
        : 0;
    return {
      bodyFont: VALID_BODY_FONTS.has(src.bodyFont)
        ? src.bodyFont
        : DEFAULT_SETTINGS.typography.bodyFont,
      codeFont: VALID_CODE_FONTS.has(src.codeFont)
        ? src.codeFont
        : DEFAULT_SETTINGS.typography.codeFont,
      codeSize,
    };
  }

  function normalizeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const legacy = !(Number(input.schemaVersion) >= SETTINGS_SCHEMA_VERSION);
    return {
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      drawio: normalizeDrawioSettings(input.drawio, input),
      outline: normalizeOutlineSettings(input.outline, { legacy }),
      pageWidth: normalizePageWidthSettings(input.pageWidth),
      imageViewer: normalizeImageViewerSettings(input.imageViewer),
      typography: normalizeTypographySettings(input.typography),
    };
  }

  function loadSettings(callback) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(null, (stored) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          callback(normalizeSettings());
          return;
        }
        callback(normalizeSettings(stored));
      });
    } else {
      callback(normalizeSettings());
    }
  }

  function saveSettings(nextSettings, callback) {
    const normalized = normalizeSettings(nextSettings);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set(normalized, () => {
        if (typeof callback === 'function') {
          callback(normalized, chrome.runtime && chrome.runtime.lastError);
        }
      });
    } else if (typeof callback === 'function') {
      callback(normalized, null);
    }
    return normalized;
  }

  function subscribeSettings(listener) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
      return () => {};
    }
    const handler = (_changes, area) => {
      if (area !== 'sync') return;
      loadSettings(listener);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }

  const api = {
    DEFAULT_SETTINGS,
    BODY_FONT_STACKS,
    CODE_FONT_STACKS,
    normalizeSettings,
    normalizeDrawioSettings,
    normalizeOutlineSettings,
    normalizePageWidthSettings,
    normalizeImageViewerSettings,
    normalizeTypographySettings,
    loadSettings,
    saveSettings,
    subscribeSettings,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
