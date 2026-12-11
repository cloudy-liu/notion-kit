/**
 * NotionKit Feature Module: Optional Font & Code Typography
 * - Opt-in only: defaults to untouched Notion native fonts and code size.
 * - Lets users selectively override body font, code monospace font, and code block font size.
 * - Strictly scoped to Notion page prose so topbar, sidebars, overlays, and KaTeX stay untouched.
 */
(function initTypographyFeature(root) {
  'use strict';

  const settingsLib = root.NotionKitSettings;

  function createTypographyFeature(initialConfig) {
    let config = settingsLib.normalizeTypographySettings(initialConfig);

    function apply() {
      const docEl = document.documentElement;
      // Clean up legacy class if migrating from an earlier build
      docEl.classList.remove('nk-gh-style');

      const bodyStack = settingsLib.BODY_FONT_STACKS[config.bodyFont] || '';
      if (bodyStack) {
        docEl.style.setProperty('--nk-body-font', bodyStack);
        docEl.classList.add('nk-body-font-active');
      } else {
        docEl.classList.remove('nk-body-font-active');
        docEl.style.removeProperty('--nk-body-font');
      }

      const codeStack = settingsLib.CODE_FONT_STACKS[config.codeFont] || '';
      if (codeStack) {
        docEl.style.setProperty('--nk-code-font', codeStack);
        docEl.style.setProperty(
          '--nk-code-ligatures',
          config.codeFont === 'cascadia-code' ? 'contextual' : 'none'
        );
        docEl.classList.add('nk-code-font-active');
      } else {
        docEl.classList.remove('nk-code-font-active');
        docEl.style.removeProperty('--nk-code-font');
        docEl.style.removeProperty('--nk-code-ligatures');
      }

      if (config.codeSize > 0) {
        docEl.style.setProperty('--nk-code-size', `${config.codeSize}px`);
        docEl.classList.add('nk-code-size-active');
      } else {
        docEl.classList.remove('nk-code-size-active');
        docEl.style.removeProperty('--nk-code-size');
      }
    }

    apply();

    return {
      updateSettings(nextConfig) {
        config = settingsLib.normalizeTypographySettings(nextConfig);
        apply();
      },
      getStatus() {
        return {
          bodyFont: config.bodyFont,
          codeFont: config.codeFont,
          codeSize: config.codeSize,
        };
      },
      handleMessage() {
        return null;
      },
    };
  }

  root.NotionKitTypographyFeature = { create: createTypographyFeature };
})(typeof globalThis !== 'undefined' ? globalThis : window);
