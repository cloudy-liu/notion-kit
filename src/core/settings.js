/**
 * Unified settings schema and storage helper for NotionKit.
 * Supports browser chrome.storage.sync and Node.js unit tests, with automatic
 * backward-compatible migration from legacy flat Draw.io Studio keys.
 */
(function initNotionKitSettings(root) {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    drawio: Object.freeze({
      enabled: true,
      ui: 'kennedy',
      lang: 'zh',
      background: 'white', // 'white' | 'adaptive'
      border: 16,
    }),
    outline: Object.freeze({
      enabled: true,
      defaultOpen: true,
      width: 240,
      maxLevel: 3, // 2 | 3
      hideNativeToc: true,
    }),
    pageWidth: Object.freeze({
      enabled: true,
      width: 960, // px, clamped 680..1800
    }),
  });

  const VALID_UIS = new Set(['kennedy', 'atlas', 'min', 'simple', 'sketch']);
  const VALID_LANGS = new Set(['auto', 'zh', 'en']);
  const VALID_BACKGROUNDS = new Set(['white', 'adaptive']);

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
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.drawio.enabled,
      ui: VALID_UIS.has(ui) ? ui : DEFAULT_SETTINGS.drawio.ui,
      lang: VALID_LANGS.has(lang) ? lang : DEFAULT_SETTINGS.drawio.lang,
      background: VALID_BACKGROUNDS.has(bg) ? bg : DEFAULT_SETTINGS.drawio.background,
      border: clampInt(pick('border'), 0, 100, DEFAULT_SETTINGS.drawio.border),
    };
  }

  function normalizeOutlineSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const maxLevel = Number(src.maxLevel);
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.outline.enabled,
      defaultOpen:
        typeof src.defaultOpen === 'boolean'
          ? src.defaultOpen
          : DEFAULT_SETTINGS.outline.defaultOpen,
      width: clampInt(src.width, 180, 380, DEFAULT_SETTINGS.outline.width),
      maxLevel: maxLevel === 2 || maxLevel === 3 ? maxLevel : DEFAULT_SETTINGS.outline.maxLevel,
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

  function normalizeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    return {
      drawio: normalizeDrawioSettings(input.drawio, input),
      outline: normalizeOutlineSettings(input.outline),
      pageWidth: normalizePageWidthSettings(input.pageWidth),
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
    normalizeSettings,
    normalizeDrawioSettings,
    normalizeOutlineSettings,
    normalizePageWidthSettings,
    loadSettings,
    saveSettings,
    subscribeSettings,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
