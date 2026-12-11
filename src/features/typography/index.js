/**
 * NotionKit Feature Module: GitHub Markdown Style & Code Typography
 * - 1-click switch for GitHub Primer Markdown styling (headings underline, tables,
 *   blockquotes, calm neutral inline code pills, bordered code blocks, callouts).
 * - Independent controls for body font stack, code monospace font, and code block font size.
 * - Strictly scoped to Notion page prose so topbar, sidebars, overlays, and KaTeX stay untouched.
 */
(function initTypographyFeature(root) {
  'use strict';

  const settingsLib = root.NotionKitSettings;

  function createTypographyFeature(initialConfig) {
    let config = settingsLib.normalizeTypographySettings(initialConfig);

    function apply() {
      const docEl = document.documentElement;
      const ghOn = Boolean(config.githubStyle);

      docEl.classList.toggle('nk-gh-style', ghOn);

      const bodyStack = settingsLib.BODY_FONT_STACKS[config.bodyFont] || '';
      const applyBodyFont = ghOn ? Boolean(bodyStack) : config.bodyFont !== 'notion' && config.bodyFont !== 'github' && Boolean(bodyStack);
      if (applyBodyFont) {
        docEl.style.setProperty('--nk-body-font', bodyStack);
        docEl.classList.add('nk-body-font-active');
      } else {
        docEl.classList.remove('nk-body-font-active');
        docEl.style.removeProperty('--nk-body-font');
      }

      const codeStack = settingsLib.CODE_FONT_STACKS[config.codeFont] || '';
      const applyCodeFont = Boolean(codeStack) && (ghOn || config.codeFont !== 'github');
      if (applyCodeFont) {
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

      const applyCodeSize = ghOn || config.codeSize !== settingsLib.DEFAULT_SETTINGS.typography.codeSize;
      if (applyCodeSize) {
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
          githubStyle: config.githubStyle,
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
