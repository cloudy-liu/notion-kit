/**
 * Shared Notion DOM, theme, and SPA route helpers for NotionKit modules.
 */
(function initNotionKitDom(root) {
  'use strict';

  const OWN_UI_SELECTOR =
    '#notion-kit-drawio-modal, #notion-kit-drawio-pill, #notion-kit-outline-root, #notion-kit-image-lightbox';

  function isEditableNotionHost(hostname) {
    if (!hostname) return false;
    const h = hostname.toLowerCase();
    return (
      h === 'notion.so' ||
      h.endsWith('.notion.so') ||
      h === 'notion.com' ||
      h.endsWith('.notion.com')
    );
  }

  function isAuxNotionFrame(hostname) {
    return /^(?:aif|identity)\./i.test(hostname || '');
  }

  function isOwnUiNode(node) {
    return Boolean(node && node.closest && node.closest(OWN_UI_SELECTOR));
  }

  function isInsideOverlay(node) {
    return Boolean(node && node.closest && node.closest('.notion-overlay-container'));
  }

  function isNotionDarkTheme() {
    const body = document.body;
    if (!body) return false;
    if (body.classList.contains('dark') || body.classList.contains('notion-dark-theme')) {
      return true;
    }
    const appInner = document.querySelector('.notion-app-inner');
    if (appInner && appInner.classList.contains('notion-dark-theme')) {
      return true;
    }
    return false;
  }

  function findNotionFrame() {
    return document.querySelector('.notion-frame') || document.querySelector('[role="main"]') || null;
  }

  function findNotionScroller() {
    const frame = findNotionFrame();
    if (frame) {
      const scrollers = frame.querySelectorAll('.notion-scroller.vertical');
      if (scrollers.length > 0) {
        return scrollers[scrollers.length - 1];
      }
      const anyScroller = frame.querySelector('.notion-scroller');
      if (anyScroller) return anyScroller;
    }
    const fallback = document.querySelectorAll('.notion-scroller.vertical');
    return fallback.length > 0 ? fallback[fallback.length - 1] : null;
  }

  function findPageContent() {
    const frame = findNotionFrame();
    const scope = frame || document;
    const candidates = scope.querySelectorAll('.notion-page-content');
    for (const el of candidates) {
      if (!isInsideOverlay(el) && !el.closest('.notion-peek-renderer')) {
        return el;
      }
    }
    return null;
  }

  /**
   * Detect whether the active Notion view is a full-page database (table/board/gallery)
   * with no document body, so Custom Page Width avoids constraining database views.
   */
  function isFullPageDatabase() {
    const frame = findNotionFrame();
    if (!frame) return false;
    const hasCollectionPage = Boolean(
      frame.querySelector('.notion-collection_view_page-block')
    );
    if (!hasCollectionPage) return false;
    return !findPageContent();
  }

  /**
   * Measure the OS/browser native classic scrollbar gutter width (0 on overlay scrollbars like macOS,
   * ~15–17px on Windows/Linux classic scrollbars). Appends to documentElement to avoid triggering body observers.
   */
  function measureNativeScrollbarWidth() {
    if (typeof document === 'undefined' || !document.documentElement) return 0;
    // Keep page-wide ::-webkit-scrollbar rules out of the native measurement.
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;top:-9999px;visibility:hidden;pointer-events:none;';
    const probe = document.createElement('div');
    probe.style.cssText = 'width:100px;height:100px;overflow:scroll;scrollbar-width:auto;';
    host.attachShadow({ mode: 'closed' }).appendChild(probe);
    document.documentElement.appendChild(host);
    try {
      return Math.max(0, probe.offsetWidth - probe.clientWidth);
    } finally {
      host.remove();
    }
  }

  function observeNotionTheme(onChange) {
    let lastDark = isNotionDarkTheme();
    onChange(lastDark);

    const check = () => {
      const next = isNotionDarkTheme();
      if (next !== lastDark) {
        lastDark = next;
        onChange(next);
      }
    };

    const observer = new MutationObserver(check);
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        subtree: true,
      });
    }
    return () => observer.disconnect();
  }

  function observeNotionRoute(onRouteChange) {
    let lastHref = window.location.href;
    const check = () => {
      if (window.location.href !== lastHref) {
        lastHref = window.location.href;
        onRouteChange(lastHref);
      }
    };

    const timer = setInterval(check, 400);
    window.addEventListener('popstate', check);
    window.addEventListener('hashchange', check);

    return () => {
      clearInterval(timer);
      window.removeEventListener('popstate', check);
      window.removeEventListener('hashchange', check);
    };
  }

  const api = {
    OWN_UI_SELECTOR,
    isEditableNotionHost,
    isAuxNotionFrame,
    isOwnUiNode,
    isInsideOverlay,
    isNotionDarkTheme,
    findNotionFrame,
    findNotionScroller,
    findPageContent,
    isFullPageDatabase,
    measureNativeScrollbarWidth,
    observeNotionTheme,
    observeNotionRoute,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitDom = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
