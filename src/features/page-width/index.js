/**
 * NotionKit Feature Module: Custom Page Width
 * Lets users set a comfortable reading/writing width (e.g. 960px / 1120px) globally
 * across Notion pages, whether Notion's per-page "Full width" toggle is on or off,
 * while automatically skipping full-page database views.
 */
(function initPageWidthFeature(root) {
  'use strict';

  const dom = root.NotionKitDom;
  const settingsLib = root.NotionKitSettings;

  function createPageWidthFeature(initialConfig, { onLayoutChange } = {}) {
    let config = settingsLib.normalizePageWidthSettings(initialConfig);
    let syncTimer = null;

    function apply() {
      const docEl = document.documentElement;
      const shouldApply = config.enabled && !dom.isFullPageDatabase();

      if (shouldApply) {
        docEl.style.setProperty('--nk-page-width', `${config.width}px`);
        docEl.classList.add('nk-width-active');
      } else {
        docEl.classList.remove('nk-width-active');
        docEl.style.removeProperty('--nk-page-width');
      }

      if (typeof onLayoutChange === 'function') {
        requestAnimationFrame(() => onLayoutChange());
      }
    }

    function scheduleApply(delay = 120) {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        syncTimer = null;
        apply();
      }, delay);
    }

    dom.observeNotionRoute(() => scheduleApply(220));

    const observer = new MutationObserver(() => {
      if (!config.enabled) return;
      scheduleApply(240);
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }

    apply();

    return {
      updateSettings(nextConfig) {
        config = settingsLib.normalizePageWidthSettings(nextConfig);
        apply();
      },
      getStatus() {
        return {
          enabled: config.enabled,
          width: config.width,
          applied: document.documentElement.classList.contains('nk-width-active'),
        };
      },
      handleMessage() {
        return null;
      },
    };
  }

  root.NotionKitPageWidthFeature = { create: createPageWidthFeature };
})(typeof globalThis !== 'undefined' ? globalThis : window);
