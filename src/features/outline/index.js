/**
 * NotionKit Feature Module: Sticky Right-Side Outline
 * - Always-visible, non-intrusive right sidebar TOC for Notion pages.
 * - Smart Push Layout: floats in blank right margin on wide pages, pushes content on full-width/medium screens.
 * - Scroll Spy active highlighting, collapsible H1/H2/H3 tree, on-demand search filter, drag-to-resize, Alt+Shift+O.
 */
(function initOutlineFeature(root) {
  'use strict';

  const dom = root.NotionKitDom;
  const parser = root.NotionKitOutlineParser;
  const settingsLib = root.NotionKitSettings;

  const OUTLINE_CSS = `
    :host {
      all: initial;
      position: absolute;
      top: 0;
      right: 0;
      width: 0;
      height: 0;
      overflow: visible;
      pointer-events: none;
      z-index: 25;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    :host(.is-fixed) {
      position: fixed;
    }
    * {
      box-sizing: border-box;
    }
    .nk-outline {
      --bg-hover: rgba(55, 53, 47, 0.04);
      --bg-active: rgba(55, 53, 47, 0.085);
      --line: rgba(55, 53, 47, 0.09);
      --resize-hover: rgba(55, 53, 47, 0.16);
      --input-bg: rgba(242, 241, 238, 0.72);
      --input-border: rgba(55, 53, 47, 0.12);
      --text-strong: #2f2d28;
      --text-h1: rgba(55, 53, 47, 0.72);
      --text-h2: rgba(55, 53, 47, 0.58);
      --text-h3: rgba(55, 53, 47, 0.46);
      --text-muted: rgba(55, 53, 47, 0.45);
      --scroll-thumb: rgba(55, 53, 47, 0.24);
      --scroll-thumb-hover: rgba(55, 53, 47, 0.42);
      --focus-blue: #2383e2;
      position: absolute;
      top: 16px;
      right: 20px;
      max-height: calc(100vh - 96px);
      width: 240px;
      pointer-events: auto;
      display: none;
      flex-direction: column;
      background: transparent;
      border: 0;
      box-shadow: none;
      color: var(--text-h1);
      overflow: hidden;
      transition: opacity 140ms ease;
    }
    .nk-outline.is-dark {
      --bg-hover: rgba(255, 255, 255, 0.045);
      --bg-active: rgba(255, 255, 255, 0.1);
      --line: rgba(255, 255, 255, 0.09);
      --resize-hover: rgba(255, 255, 255, 0.18);
      --input-bg: rgba(255, 255, 255, 0.055);
      --input-border: rgba(255, 255, 255, 0.12);
      --text-strong: rgba(255, 255, 255, 0.94);
      --text-h1: rgba(255, 255, 255, 0.7);
      --text-h2: rgba(255, 255, 255, 0.55);
      --text-h3: rgba(255, 255, 255, 0.42);
      --text-muted: rgba(255, 255, 255, 0.42);
      --scroll-thumb: rgba(255, 255, 255, 0.24);
      --scroll-thumb-hover: rgba(255, 255, 255, 0.44);
    }
    .nk-outline.is-visible {
      display: flex;
    }
    .nk-resize-handle {
      position: absolute;
      left: 0;
      top: 4px;
      bottom: 4px;
      width: 5px;
      cursor: col-resize;
      z-index: 2;
    }
    .nk-resize-handle::after {
      content: "";
      position: absolute;
      left: 1px;
      top: 0;
      bottom: 0;
      width: 1.5px;
      border-radius: 1px;
      background: transparent;
      transition: background 120ms ease;
    }
    .nk-resize-handle:hover::after,
    .nk-resize-handle.is-dragging::after {
      background: var(--resize-hover);
    }
    .nk-header {
      height: 28px;
      min-height: 28px;
      padding: 0 2px 0 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      user-select: none;
    }
    .nk-title {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--text-muted);
      letter-spacing: 0.01em;
    }
    .nk-header-btns {
      display: flex;
      align-items: center;
      gap: 2px;
      opacity: 0.45;
      transition: opacity 140ms ease;
    }
    .nk-outline:hover .nk-header-btns,
    .nk-header-btns.is-active {
      opacity: 1;
    }
    .nk-icon-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--text-muted);
      width: 24px;
      height: 24px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background 100ms ease, color 100ms ease;
    }
    .nk-icon-btn:hover,
    .nk-icon-btn.is-active {
      background: var(--bg-hover);
      color: var(--text-strong);
    }
    .nk-search-bar {
      display: none;
      padding: 4px 4px 6px 10px;
    }
    .nk-search-bar.is-open {
      display: block;
    }
    .nk-search-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    .nk-search-ico {
      position: absolute;
      left: 8px;
      color: var(--text-muted);
      pointer-events: none;
    }
    .nk-search-input {
      width: 100%;
      height: 28px;
      padding: 0 8px 0 26px;
      border: 1px solid var(--input-border);
      border-radius: 6px;
      background: var(--input-bg);
      color: var(--text-strong);
      font-family: inherit;
      font-size: 12px;
      outline: none;
      transition: border-color 110ms ease, box-shadow 110ms ease;
    }
    .nk-search-input::placeholder {
      color: var(--text-muted);
    }
    .nk-search-input:focus {
      border-color: var(--focus-blue);
      box-shadow: 0 0 0 2px rgba(35, 131, 226, 0.22);
    }
    .nk-list {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      overflow-x: hidden;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      padding: 2px 4px 16px 6px;
      scrollbar-width: thin;
      scrollbar-color: var(--scroll-thumb) transparent;
    }
    .nk-list:hover {
      scrollbar-color: var(--scroll-thumb-hover) transparent;
    }
    .nk-list::-webkit-scrollbar {
      width: 5px;
    }
    .nk-list::-webkit-scrollbar-thumb {
      background: var(--scroll-thumb);
      border-radius: 999px;
    }
    .nk-list:hover::-webkit-scrollbar-thumb {
      background: var(--scroll-thumb-hover);
    }
    .nk-node-row {
      display: flex;
      align-items: flex-start;
      gap: 1px;
      border-radius: 6px;
      position: relative;
      transition: background 100ms ease;
    }
    .nk-node-row:hover {
      background: var(--bg-hover);
    }
    .nk-node-row.is-active {
      background: var(--bg-active);
    }
    .nk-chevron {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--text-muted);
      width: 18px;
      height: 25px;
      padding: 0;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      border-radius: 4px;
      opacity: 0.55;
      transition: opacity 100ms ease, background 100ms ease, color 100ms ease;
    }
    .nk-node-row:hover .nk-chevron,
    .nk-node-row.is-active .nk-chevron {
      opacity: 0.9;
    }
    .nk-chevron:hover {
      color: var(--text-strong);
      background: var(--bg-hover);
    }
    .nk-chevron svg {
      transition: transform 110ms ease;
    }
    .nk-chevron.is-collapsed svg {
      transform: rotate(-90deg);
    }
    .nk-chevron-spacer {
      width: 18px;
      flex-shrink: 0;
    }
    .nk-item-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--text-h1);
      text-align: left;
      flex: 1;
      min-width: 0;
      padding: 4px 8px 4px 2px;
      font-family: inherit;
      font-size: 13px;
      line-height: 1.42;
      cursor: pointer;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      word-break: break-word;
      transition: color 100ms ease;
    }
    .nk-level-1 > .nk-node-row .nk-item-btn {
      font-size: 13px;
      font-weight: 400;
      color: var(--text-h1);
    }
    .nk-level-2 > .nk-node-row .nk-item-btn {
      font-size: 12.5px;
      color: var(--text-h2);
    }
    .nk-level-3 > .nk-node-row .nk-item-btn {
      font-size: 12px;
      color: var(--text-h3);
    }
    .nk-node-row:hover .nk-item-btn {
      color: var(--text-strong);
    }
    .nk-node-row.is-active .nk-item-btn {
      color: var(--text-strong);
      font-weight: 600;
    }
    .nk-children {
      padding-left: 12px;
    }
    .nk-children.is-collapsed {
      display: none;
    }
    .nk-empty {
      padding: 16px 10px;
      text-align: left;
      font-size: 12px;
      color: var(--text-muted);
    }

    /* Native Notion right-edge indicator bars shown when Outline is collapsed */
    .nk-tab {
      --bar: rgba(55, 53, 47, 0.24);
      --bar-hover: rgba(55, 53, 47, 0.65);
      --tab-hover: rgba(55, 53, 47, 0.055);
      position: absolute;
      top: 124px;
      right: 14px;
      pointer-events: auto;
      display: none;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      padding: 10px 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      cursor: pointer;
      transition: background 120ms ease;
    }
    .nk-tab.is-dark {
      --bar: rgba(255, 255, 255, 0.26);
      --bar-hover: rgba(255, 255, 255, 0.72);
      --tab-hover: rgba(255, 255, 255, 0.07);
    }
    .nk-tab.is-visible {
      display: flex;
    }
    .nk-tab:hover {
      background: var(--tab-hover);
    }
    .nk-bar {
      display: block;
      height: 2px;
      border-radius: 2px;
      background: var(--bar);
      transition: background 120ms ease;
    }
    .nk-tab:hover .nk-bar {
      background: var(--bar-hover);
    }
    .nk-bar-1 { width: 16px; }
    .nk-bar-2 { width: 11px; }
    .nk-bar-3 { width: 14px; }
    .nk-bar-4 { width: 9px; }
  `;

  function createOutlineFeature(initialConfig, { onWidthPersist } = {}) {
    let config = settingsLib.normalizeOutlineSettings(initialConfig);
    let isOpen = config.defaultOpen;
    let manualOverride = false;
    let searchOpen = false;
    let filterQuery = '';
    let collapsedIds = new Set();
    let headings = []; // [{ id, level, text, el, orderIndex, ratio }]
    let activeHeadingId = null;
    let lastSignature = '';
    let hiddenNativeTocs = [];
    let currentScroller = null;
    let scanTimer = null;
    let apiRefreshTimer = null;
    let scrollRaf = 0;
    let scrollSpyLockUntil = 0;
    let isPointerOverPanel = false;
    let fetchGen = 0;
    let jumpToken = 0;
    let apiState = {
      pageId: null,
      blocksById: null,
      headings: [],
      blockOrderMap: Object.create(null),
      totalBlocks: 0,
      fetching: false,
      loaded: false,
    };

    // Shadow DOM host
    const host = document.createElement('div');
    host.id = 'notion-kit-outline-root';
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = OUTLINE_CSS;
    shadow.appendChild(styleEl);

    const panel = document.createElement('aside');
    panel.className = 'nk-outline';
    panel.setAttribute('aria-label', 'NotionKit 页面目录');
    panel.innerHTML = `
      <div class="nk-resize-handle" title="拖动调整目录宽度"></div>
      <div class="nk-header">
        <span class="nk-title">目录</span>
        <div class="nk-header-btns">
          <button type="button" class="nk-icon-btn" data-action="search" title="筛选目录">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M10.8 10.8L14 14"/></svg>
          </button>
          <button type="button" class="nk-icon-btn" data-action="collapse" title="收起目录 (Alt+Shift+O)">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4.5L12 8l-3.5 3.5"/><path d="M4.5 4.5L8 8l-3.5 3.5"/></svg>
          </button>
        </div>
      </div>
      <div class="nk-search-bar">
        <div class="nk-search-wrap">
          <svg class="nk-search-ico" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M10.8 10.8L14 14"/></svg>
          <input type="text" class="nk-search-input" placeholder="筛选目录…" />
        </div>
      </div>
      <nav class="nk-list"></nav>
    `;

    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = 'nk-tab';
    tabBtn.setAttribute('aria-label', '展开目录');
    tabBtn.title = '展开目录 (Alt+Shift+O)';
    tabBtn.innerHTML = `
      <span class="nk-bar nk-bar-1"></span>
      <span class="nk-bar nk-bar-2"></span>
      <span class="nk-bar nk-bar-3"></span>
      <span class="nk-bar nk-bar-4"></span>
    `;

    shadow.appendChild(panel);
    shadow.appendChild(tabBtn);

    const resizeHandle = panel.querySelector('.nk-resize-handle');
    const headerBtns = panel.querySelector('.nk-header-btns');
    const searchBtn = panel.querySelector('[data-action="search"]');
    const collapseBtn = panel.querySelector('[data-action="collapse"]');
    const searchBar = panel.querySelector('.nk-search-bar');
    const searchInput = panel.querySelector('.nk-search-input');
    const listEl = panel.querySelector('.nk-list');

    function ensureMounted() {
      const frame = dom.findNotionFrame();
      const useFrame = Boolean(frame && getComputedStyle(frame).position !== 'static');
      const container = useFrame ? frame : document.body;
      if (!container) return;
      host.classList.toggle('is-fixed', !useFrame);
      if (host.parentNode !== container) {
        container.appendChild(host);
      }

      if (useFrame) {
        const topbar = frame.querySelector('.notion-topbar');
        const frameRect = frame.getBoundingClientRect();
        let topOffset = 16;
        if (topbar) {
          const tbRect = topbar.getBoundingClientRect();
          topOffset = Math.max(56, Math.round(tbRect.bottom - frameRect.top + 16));
        }
        const visibleBottom = Math.min(window.innerHeight, frameRect.bottom > 0 ? frameRect.bottom : window.innerHeight);
        const panelTopViewport = frameRect.top + topOffset;
        const maxH = Math.max(180, Math.floor(visibleBottom - panelTopViewport - 20));
        panel.style.top = `${topOffset}px`;
        panel.style.maxHeight = `${maxH}px`;
      } else {
        const topOffset = 64;
        const maxH = Math.max(180, Math.floor(window.innerHeight - topOffset - 20));
        panel.style.top = `${topOffset}px`;
        panel.style.maxHeight = `${maxH}px`;
      }
    }

    function applyTheme(isDark) {
      panel.classList.toggle('is-dark', isDark);
      tabBtn.classList.toggle('is-dark', isDark);
    }

    function detectHeadingLevel(el) {
      if (el.classList.contains('notion-header-block')) return 1;
      if (el.classList.contains('notion-sub_header-block')) return 2;
      if (el.classList.contains('notion-sub_sub_header-block')) return 3;

      const tag = el.tagName;
      if (tag === 'H1') return 1;
      if (tag === 'H2') return 2;
      if (tag === 'H3') return 3;
      if (tag === 'H4') return 3;

      const ariaLevel = Number(el.getAttribute('aria-level'));
      if (ariaLevel >= 1 && ariaLevel <= 4) {
        return Math.min(3, ariaLevel);
      }
      return 0;
    }

    function extractHeadingText(el) {
      const leaf =
        el.querySelector('[data-content-editable-leaf="true"]') ||
        el.querySelector('.notranslate') ||
        el;
      return (leaf.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function scanHeadings() {
      const pageContent = dom.findPageContent();
      if (!pageContent) return [];

      const rawNodes = pageContent.querySelectorAll(
        '.notion-header-block, .notion-sub_header-block, .notion-sub_sub_header-block, h1, h2, h3, h4, [role="heading"]'
      );

      const seenBlocks = new Set();
      const result = [];
      let fallbackIdx = 0;

      for (const el of rawNodes) {
        if (dom.isInsideOverlay(el) || el.closest('.notion-peek-renderer, .notion-table_of_contents-block')) {
          continue;
        }
        // Skip hidden headings (e.g., inside collapsed toggles)
        if (el.getClientRects().length === 0) {
          continue;
        }

        const level = detectHeadingLevel(el);
        if (level < 1 || level > config.maxLevel) continue;

        const blockEl = el.closest('[data-block-id]') || el;
        if (seenBlocks.has(blockEl)) continue;
        seenBlocks.add(blockEl);

        const text = extractHeadingText(el);
        if (!text) continue;

        const blockId = blockEl.getAttribute && blockEl.getAttribute('data-block-id');
        const id = blockId || `nk-h-${fallbackIdx++}`;
        result.push({ id, level, text, el: blockEl });
      }

      return result;
    }

    function detectCurrentPageId() {
      const fromUrl = parser.extractPageIdFromUrl(window.location.href);
      if (fromUrl) return fromUrl;
      const pageContent = dom.findPageContent();
      if (pageContent) {
        const ancestor = pageContent.closest('[data-block-id]');
        if (ancestor) {
          const fromDom = parser.formatNotionUuid(ancestor.getAttribute('data-block-id'));
          if (fromDom) return fromDom;
        }
      }
      return null;
    }

    function findBlockElInPage(blockId) {
      if (!blockId) return null;
      const pageContent = dom.findPageContent();
      if (!pageContent) return null;
      const safeId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(blockId) : blockId.replace(/"/g, '\\"');
      const el = pageContent.querySelector(`[data-block-id="${safeId}"]`);
      if (el && !dom.isInsideOverlay(el) && el.getClientRects().length > 0) {
        return el;
      }
      return null;
    }

    async function postNotionApi(endpoint, body) {
      const res = await fetch(`${window.location.origin}/api/v3/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) return null;
      try {
        return await res.json();
      } catch {
        return null;
      }
    }

    function mergeBlockMap(targetMap, incomingMap) {
      if (!incomingMap || typeof incomingMap !== 'object') return;
      for (const [id, entry] of Object.entries(incomingMap)) {
        if (entry) targetMap[id] = entry;
      }
    }

    function detectSpaceIdHint() {
      // 1. Check any Notion image URL on page for spaceId query param or S3 path
      for (const img of document.querySelectorAll('img[src]')) {
        const src = img.getAttribute('src') || '';
        const qm = src.match(/[?&]spaceId=([0-9a-f-]{36})/i);
        if (qm) return qm[1].toLowerCase();
        if (root.NotionKitDrawioApi && root.NotionKitDrawioApi.extractSpaceIdFromUrl) {
          const fromPath = root.NotionKitDrawioApi.extractSpaceIdFromUrl(src);
          if (fromPath) return fromPath;
        }
      }
      // 2. Check Notion's localStorage space hint
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          if (/space[-_]?id/i.test(k)) {
            const v = localStorage.getItem(k) || '';
            const m = v.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
            if (m) return m[1].toLowerCase();
          }
        }
      } catch {
        // Ignore storage errors in sandboxed frames
      }
      return '';
    }

    async function fetchMissingBlocksBatch(batchIds, spaceId) {
      const ptrRequests = batchIds.map((id) => ({
        pointer: spaceId ? { table: 'block', id, spaceId } : { table: 'block', id },
        version: -1,
      }));

      // 1. Modern Notion 2025/2026 endpoint: syncRecordValuesSpace
      if (spaceId) {
        const resSpace = await postNotionApi('syncRecordValuesSpace', { requests: ptrRequests });
        if (resSpace && resSpace.recordMap && resSpace.recordMap.block) {
          return resSpace.recordMap.block;
        }
      }

      // 2. Alternate Notion sync endpoint: syncRecordValuesMain
      const resMain = await postNotionApi('syncRecordValuesMain', { requests: ptrRequests });
      if (resMain && resMain.recordMap && resMain.recordMap.block) {
        return resMain.recordMap.block;
      }

      // 3. Legacy fallback: getRecordValues
      const recData = await postNotionApi('getRecordValues', {
        requests: batchIds.map((id) => ({ table: 'block', id })),
      });
      if (recData && Array.isArray(recData.results)) {
        const mapped = Object.create(null);
        for (let j = 0; j < batchIds.length; j++) {
          const entry = recData.results[j];
          if (entry && entry.value) {
            mapped[batchIds[j]] = entry;
          }
        }
        return mapped;
      }
      return null;
    }

    async function fetchFullPageHeadings(pageId, { force = false } = {}) {
      if (!pageId) return;
      if (!force && apiState.pageId === pageId && (apiState.fetching || apiState.loaded)) {
        return;
      }

      const myGen = ++fetchGen;
      if (apiState.pageId !== pageId) {
        apiState = {
          pageId,
          blocksById: null,
          headings: [],
          blockOrderMap: Object.create(null),
          totalBlocks: 0,
          fetching: true,
          loaded: false,
        };
      } else {
        apiState.fetching = true;
      }

      const blocksById = Object.create(null);
      let spaceId = detectSpaceIdHint();

      try {
        // Step 1: Load paginated chunks via loadCachedPageChunkV2 (fallback: loadPageChunk)
        let endpoint = 'loadCachedPageChunkV2';
        let cursor = { stack: [] };
        const MAX_CHUNKS = 25;

        for (let chunkNumber = 0; chunkNumber < MAX_CHUNKS; chunkNumber++) {
          if (myGen !== fetchGen) return;

          const pageObj = spaceId ? { id: pageId, spaceId } : { id: pageId };
          const payload =
            endpoint === 'loadCachedPageChunkV2'
              ? { page: pageObj, limit: 100, cursor, chunkNumber, verticalColumns: false }
              : { pageId, limit: 100, cursor, chunkNumber, verticalColumns: false };

          let data = await postNotionApi(endpoint, payload);
          if ((!data || !data.recordMap || !data.recordMap.block) && chunkNumber === 0 && endpoint === 'loadCachedPageChunkV2') {
            endpoint = 'loadPageChunk';
            data = await postNotionApi(endpoint, {
              pageId,
              limit: 100,
              cursor: { stack: [] },
              chunkNumber: 0,
              verticalColumns: false,
            });
          }

          if (!data || !data.recordMap || !data.recordMap.block) {
            break;
          }

          mergeBlockMap(blocksById, data.recordMap.block);
          if (!spaceId) {
            const rootNow = parser.unwrapNotionBlock(blocksById[pageId]);
            if (rootNow && rootNow.space_id) {
              spaceId = rootNow.space_id;
            } else if (data.recordMap.space) {
              const firstSpace = Object.keys(data.recordMap.space)[0];
              if (firstSpace) spaceId = firstSpace;
            }
          }

          const nextStack = data.cursor && Array.isArray(data.cursor.stack) ? data.cursor.stack : [];
          if (nextStack.length === 0) {
            break;
          }
          cursor = data.cursor;
        }

        if (myGen !== fetchGen) return;

        // Step 2: Hydrate ALL remaining child block IDs referenced by the page (up to 2000 blocks across 2 passes)
        const rootBlock = parser.unwrapNotionBlock(blocksById[pageId]);
        if (rootBlock) {
          if (!spaceId && rootBlock.space_id) spaceId = rootBlock.space_id;

          for (let pass = 0; pass < 2; pass++) {
            const missingIds = [];
            const queued = new Set();
            const inspectQueue = [pageId];
            while (inspectQueue.length > 0 && missingIds.length < 2000) {
              const curId = inspectQueue.shift();
              const blk = parser.unwrapNotionBlock(blocksById[curId]);
              if (!blk || !Array.isArray(blk.content)) continue;
              const isRoot = curId === pageId;
              const recurse =
                isRoot ||
                blk.type === 'column_list' ||
                blk.type === 'column' ||
                blk.type === 'callout' ||
                blk.type === 'quote' ||
                blk.type === 'transclusion_container' ||
                blk.type === 'synced_block';
              if (!recurse) continue;
              for (const cid of blk.content) {
                if (!cid || queued.has(cid)) continue;
                queued.add(cid);
                if (blocksById[cid]) {
                  inspectQueue.push(cid);
                } else {
                  missingIds.push(cid);
                }
              }
            }

            if (missingIds.length === 0) break;

            let fetchedAny = false;
            for (let i = 0; i < missingIds.length; i += 100) {
              if (myGen !== fetchGen) return;
              const batch = missingIds.slice(i, i + 100);
              const fetchedMap = await fetchMissingBlocksBatch(batch, spaceId);
              if (fetchedMap && Object.keys(fetchedMap).length > 0) {
                mergeBlockMap(blocksById, fetchedMap);
                fetchedAny = true;
              }
            }
            if (!fetchedAny) break;
          }
        }

        if (myGen !== fetchGen) return;

        const extracted = parser.extractHeadingsFromRecordMap(blocksById, pageId, config.maxLevel);
        apiState = {
          pageId,
          blocksById,
          headings: extracted.headings,
          blockOrderMap: extracted.blockOrderMap,
          totalBlocks: extracted.totalBlocks,
          fetching: false,
          loaded: Boolean(rootBlock),
        };
        refresh(false);
      } catch {
        if (myGen === fetchGen) {
          apiState.fetching = false;
        }
      }
    }

    function scheduleApiResync(delay = 2500) {
      if (apiRefreshTimer) clearTimeout(apiRefreshTimer);
      apiRefreshTimer = setTimeout(() => {
        apiRefreshTimer = null;
        if (!config.enabled) return;
        const pid = detectCurrentPageId();
        if (pid) fetchFullPageHeadings(pid, { force: true });
      }, delay);
    }

    function restoreNativeToc() {
      for (const el of hiddenNativeTocs) {
        if (el && el.dataset) {
          delete el.dataset.nkHiddenNativeToc;
        }
      }
      hiddenNativeTocs = [];
    }

    function syncNativeTocVisibility(shouldHide) {
      restoreNativeToc();
      if (!shouldHide || !config.hideNativeToc) return;

      const frame = dom.findNotionFrame();
      if (!frame) return;

      const frameRect = frame.getBoundingClientRect();
      const rightEdge = frameRect.right > 0 ? frameRect.right : window.innerWidth;
      const scroller = dom.findNotionScroller();
      const candidates = new Set();

      // 1. Explicit native TOC selectors
      for (const el of document.querySelectorAll(
        '[aria-label="Table of contents"], [aria-label="目录"], [aria-label*="table of contents" i], [data-testid*="floating-toc" i], [class*="floating-table-of-contents" i]'
      )) {
        if (!el.closest('.notion-page-content') && !dom.isOwnUiNode(el)) {
          candidates.add(el);
        }
      }

      // 2. Structural detector for Notion's right-edge horizontal mini-bar trigger & its outer hover wrapper
      for (const el of frame.querySelectorAll('div')) {
        if (
          el.closest('.notion-page-content, .notion-topbar') ||
          dom.isOwnUiNode(el) ||
          candidates.has(el)
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (
          rect.width >= 8 &&
          rect.width <= 120 &&
          rect.height >= 16 &&
          rect.right >= rightEdge - 64 &&
          rect.left >= rightEdge - 150 &&
          rect.top >= 44
        ) {
          const thinBars = Array.from(el.querySelectorAll('div')).filter((child) => {
            if (child.childElementCount > 0 || (child.textContent || '').trim()) return false;
            const r = child.getBoundingClientRect();
            return r.height >= 1 && r.height <= 4 && r.width >= 6 && r.width <= 40;
          });
          if (thinBars.length >= 2) {
            // Walk up to the outermost narrow right-edge hover wrapper so Notion's mouseenter zone is fully disabled
            let target = el;
            let p = el.parentElement;
            while (
              p &&
              p !== frame &&
              p !== scroller &&
              p !== document.body &&
              !p.classList.contains('layout') &&
              !p.classList.contains('notion-page-content') &&
              !p.classList.contains('notion-topbar') &&
              !dom.isOwnUiNode(p)
            ) {
              const pr = p.getBoundingClientRect();
              if (pr.width > 0 && pr.width <= 140 && pr.left >= rightEdge - 160 && pr.top >= 44) {
                target = p;
                p = p.parentElement;
              } else {
                break;
              }
            }
            candidates.add(target);
          }
        }
      }

      // 3. Failsafe: suppress Notion's popped-up native TOC card (zero false positives on ••• / Share menus)
      if (headings.length >= 2) {
        const headingTexts = new Set(headings.map((h) => h.text));
        const scopes = [frame, ...document.querySelectorAll('.notion-overlay-container')];
        for (const scope of scopes) {
          for (const el of scope.querySelectorAll('div, nav')) {
            if (
              el.closest('.notion-page-content, .notion-topbar') ||
              dom.isOwnUiNode(el) ||
              candidates.has(el)
            ) {
              continue;
            }
            const rect = el.getBoundingClientRect();
            if (
              rect.width < 150 ||
              rect.width > 380 ||
              rect.height < 60 ||
              rect.right < rightEdge - 70 ||
              rect.left < rightEdge - 420 ||
              rect.top < 44
            ) {
              continue;
            }
            // Real Notion action menus (•••, Share, Settings) contain inputs or switches; native TOC cards never do
            if (el.querySelector('input, textarea, [role="switch"]')) {
              continue;
            }
            const style = getComputedStyle(el);
            const hasCardSurface =
              (style.boxShadow && style.boxShadow !== 'none') ||
              (style.backgroundColor &&
                style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
                style.backgroundColor !== 'transparent');
            if (!hasCardSurface) continue;

            const matched = new Set();
            for (const leaf of el.querySelectorAll('a, [role="button"], div, span')) {
              if (leaf.childElementCount > 1) continue;
              const txt = (leaf.textContent || '').replace(/\s+/g, ' ').trim();
              if (txt && headingTexts.has(txt)) {
                matched.add(txt);
                if (matched.size >= 2) break;
              }
            }
            if (matched.size >= 2) {
              candidates.add(el);
            }
          }
        }
      }

      for (const el of candidates) {
        el.dataset.nkHiddenNativeToc = 'true';
        hiddenNativeTocs.push(el);
      }
    }

    function updateLayout() {
      const docEl = document.documentElement;
      if (!config.enabled) {
        panel.classList.remove('is-visible');
        tabBtn.classList.remove('is-visible');
        docEl.classList.remove('nk-outline-push');
        docEl.style.removeProperty('--nk-outline-push');
        restoreNativeToc();
        return;
      }

      ensureMounted();
      panel.style.width = `${config.width}px`;

      const pageContent = dom.findPageContent();
      // Measure content right edge without our own push padding distorting the check
      const currentlyPushed = docEl.classList.contains('nk-outline-push');
      const currentPushVal = currentlyPushed ? parseFloat(docEl.style.getPropertyValue('--nk-outline-push')) || 0 : 0;
      const contentRect = pageContent ? pageContent.getBoundingClientRect() : null;
      const unpushedRight = contentRect ? contentRect.right + (currentlyPushed ? currentPushVal / 2 : 0) : null;

      const frame = dom.findNotionFrame();
      const frameRect = frame ? frame.getBoundingClientRect() : null;
      const effectiveRightEdge =
        frameRect && frameRect.right > 0
          ? Math.min(window.innerWidth, frameRect.right)
          : window.innerWidth;

      const layout = parser.computeOutlineLayout({
        viewportWidth: effectiveRightEdge,
        contentRight: unpushedRight,
        outlineWidth: config.width,
        isOpen,
        hasHeadings: headings.length > 0,
        manualOverride,
      });

      if (layout.mode === 'hidden') {
        panel.classList.remove('is-visible');
        tabBtn.classList.remove('is-visible');
        docEl.classList.remove('nk-outline-push');
        docEl.style.removeProperty('--nk-outline-push');
        restoreNativeToc();
      } else if (layout.mode === 'collapsed') {
        panel.classList.remove('is-visible');
        tabBtn.classList.add('is-visible');
        docEl.classList.remove('nk-outline-push');
        docEl.style.removeProperty('--nk-outline-push');
        syncNativeTocVisibility(true);
      } else {
        tabBtn.classList.remove('is-visible');
        panel.classList.add('is-visible');
        if (layout.mode === 'push') {
          docEl.style.setProperty('--nk-outline-push', `${layout.pushPx}px`);
          docEl.classList.add('nk-outline-push');
        } else {
          docEl.classList.remove('nk-outline-push');
          docEl.style.removeProperty('--nk-outline-push');
        }
        syncNativeTocVisibility(true);
      }
    }

    function flashAndScrollToEl(el, scroller, id) {
      if (scroller) {
        const scrollerRect = scroller.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const nextTop = scroller.scrollTop + (elRect.top - scrollerRect.top) - 24;
        scroller.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
      } else {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      el.classList.remove('nk-heading-flash');
      void el.offsetWidth;
      el.classList.add('nk-heading-flash');
      setTimeout(() => el.classList.remove('nk-heading-flash'), 1200);

      scrollSpyLockUntil = Date.now() + 750;
      setActiveHeading(id, false);
    }

    function getMountedOrderRange() {
      const pageContent = dom.findPageContent();
      const orderMap = apiState.blockOrderMap;
      if (!pageContent || !orderMap) return null;

      let minOrder = Infinity;
      let maxOrder = -Infinity;
      const nodes = pageContent.querySelectorAll('[data-block-id]');
      for (const node of nodes) {
        const bid = node.getAttribute('data-block-id');
        if (bid && Object.prototype.hasOwnProperty.call(orderMap, bid)) {
          const ord = orderMap[bid];
          if (ord < minOrder) minOrder = ord;
          if (ord > maxOrder) maxOrder = ord;
        }
      }
      if (!Number.isFinite(minOrder)) return null;
      return { minOrder, maxOrder };
    }

    function scrollToHeading(id) {
      const target = headings.find((h) => h.id === id);
      if (!target) return;

      const myJump = ++jumpToken;
      const scroller = dom.findNotionScroller();
      const liveEl =
        (target.el && document.body.contains(target.el) && target.el.getClientRects().length > 0
          ? target.el
          : null) || findBlockElInPage(id);

      if (liveEl) {
        flashAndScrollToEl(liveEl, scroller, id);
        return;
      }

      // Target heading is currently virtualized off-screen by Notion:
      // jump proportionally to trigger chunk hydration and converge onto exact block.
      if (!scroller) return;

      scrollSpyLockUntil = Date.now() + 2000;
      setActiveHeading(id, false);

      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const ratio = Number.isFinite(target.ratio) ? target.ratio : 0.5;
      scroller.scrollTop = Math.round(maxScroll * ratio);

      let attempts = 0;
      const MAX_ATTEMPTS = 12;

      function tryConverge() {
        if (myJump !== jumpToken) return;
        const foundEl = findBlockElInPage(id);
        if (foundEl) {
          target.el = foundEl;
          flashAndScrollToEl(foundEl, scroller, id);
          return;
        }

        attempts++;
        if (attempts >= MAX_ATTEMPTS) {
          return;
        }

        const range = getMountedOrderRange();
        const curMaxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        if (range && Number.isFinite(target.orderIndex)) {
          const stepPx = Math.max(scroller.clientHeight * 0.85, 420);
          if (target.orderIndex > range.maxOrder) {
            scroller.scrollTop = Math.min(curMaxScroll, scroller.scrollTop + stepPx);
          } else if (target.orderIndex < range.minOrder) {
            scroller.scrollTop = Math.max(0, scroller.scrollTop - stepPx);
          }
        }
        setTimeout(tryConverge, 110);
      }

      setTimeout(tryConverge, 110);
    }

    function renderTree() {
      const tree = parser.buildHeadingTree(headings, config.maxLevel);
      const filtered = parser.filterHeadingTree(tree, filterQuery);
      const hasQuery = Boolean(filterQuery.trim());
      const savedScrollTop = listEl.scrollTop;

      listEl.innerHTML = '';

      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'nk-empty';
        empty.textContent = hasQuery ? '没有匹配的章节' : '当前页暂无标题';
        listEl.appendChild(empty);
        return;
      }

      function buildNodeEl(node) {
        const wrapper = document.createElement('div');
        wrapper.className = `nk-node nk-level-${node.level}`;

        const row = document.createElement('div');
        row.className = 'nk-node-row' + (node.id === activeHeadingId ? ' is-active' : '');
        row.dataset.id = node.id;

        const hasChildren = node.children && node.children.length > 0;
        const isCollapsed = !hasQuery && collapsedIds.has(node.id);

        if (hasChildren) {
          const chev = document.createElement('button');
          chev.type = 'button';
          chev.className = 'nk-chevron' + (isCollapsed ? ' is-collapsed' : '');
          chev.innerHTML =
            '<svg width="9" height="9" viewBox="0 0 12 12" fill="currentColor"><path d="M2.2 4.1L6 8.2L9.8 4.1H2.2Z"/></svg>';
          chev.title = isCollapsed ? '展开子章节' : '折叠子章节';
          chev.addEventListener('click', (evt) => {
            evt.stopPropagation();
            if (collapsedIds.has(node.id)) collapsedIds.delete(node.id);
            else collapsedIds.add(node.id);
            renderTree();
          });
          row.appendChild(chev);
        } else {
          const spacer = document.createElement('span');
          spacer.className = 'nk-chevron-spacer';
          row.appendChild(spacer);
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nk-item-btn';
        btn.textContent = node.text;
        btn.title = node.text;
        btn.addEventListener('click', () => scrollToHeading(node.id));
        row.appendChild(btn);

        wrapper.appendChild(row);

        if (hasChildren) {
          const childrenBox = document.createElement('div');
          childrenBox.className = 'nk-children' + (isCollapsed ? ' is-collapsed' : '');
          for (const child of node.children) {
            childrenBox.appendChild(buildNodeEl(child));
          }
          wrapper.appendChild(childrenBox);
        }

        return wrapper;
      }

      const frag = document.createDocumentFragment();
      for (const rootNode of filtered) {
        frag.appendChild(buildNodeEl(rootNode));
      }
      listEl.appendChild(frag);
      if (savedScrollTop > 0) {
        listEl.scrollTop = Math.min(savedScrollTop, Math.max(0, listEl.scrollHeight - listEl.clientHeight));
      }
    }

    function setActiveHeading(nextId, autoScrollOutline = true) {
      if (nextId === activeHeadingId) return;
      activeHeadingId = nextId;
      for (const row of listEl.querySelectorAll('.nk-node-row')) {
        const isAct = row.dataset.id === activeHeadingId;
        row.classList.toggle('is-active', isAct);
        if (isAct && autoScrollOutline && !isPointerOverPanel) {
          const listRect = listEl.getBoundingClientRect();
          const rowRect = row.getBoundingClientRect();
          if (listRect.height > 0) {
            if (rowRect.top < listRect.top + 8) {
              listEl.scrollTop -= listRect.top + 8 - rowRect.top;
            } else if (rowRect.bottom > listRect.bottom - 8) {
              listEl.scrollTop += rowRect.bottom - (listRect.bottom - 8);
            }
          }
        }
      }
    }

    function updateScrollSpy() {
      if (!config.enabled || headings.length === 0) return;
      if (Date.now() < scrollSpyLockUntil) return;

      const mountedRange = getMountedOrderRange();
      const firstMountedOrder = mountedRange ? mountedRange.minOrder : null;
      const positions = [];

      for (const h of headings) {
        let el = h.el && document.body.contains(h.el) && h.el.getClientRects().length > 0 ? h.el : null;
        if (!el && h.id) {
          el = findBlockElInPage(h.id);
          if (el) h.el = el;
        }
        if (el) {
          positions.push({ id: h.id, top: el.getBoundingClientRect().top });
        } else if (Number.isFinite(firstMountedOrder) && Number.isFinite(h.orderIndex)) {
          positions.push({
            id: h.id,
            top: h.orderIndex < firstMountedOrder ? -100000 : 100000,
          });
        }
      }

      const scroller = currentScroller || dom.findNotionScroller();
      const atBottom = Boolean(
        scroller &&
          scroller.scrollHeight > scroller.clientHeight + 20 &&
          scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
      );
      const nextActive = parser.computeActiveHeadingId(positions, 132, { atBottom });
      if (nextActive) {
        setActiveHeading(nextActive, true);
      }
    }

    function handleScroll() {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        updateScrollSpy();
      });
    }

    function bindScroller() {
      const scroller = dom.findNotionScroller();
      if (scroller === currentScroller) return;
      if (currentScroller) {
        currentScroller.removeEventListener('scroll', handleScroll);
      }
      currentScroller = scroller;
      if (currentScroller) {
        currentScroller.addEventListener('scroll', handleScroll, { passive: true });
      }
    }

    function refresh(forceRender = false) {
      if (!config.enabled) {
        updateLayout();
        return;
      }
      bindScroller();

      const pageId = detectCurrentPageId();
      if (pageId && pageId !== apiState.pageId && !apiState.fetching) {
        fetchFullPageHeadings(pageId);
      }

      const domHeadings = scanHeadings();
      const useApiHeadings = apiState.pageId && apiState.pageId === pageId ? apiState.headings : [];
      const nextHeadings = parser.mergeOutlineHeadings(useApiHeadings, domHeadings);
      const sig = nextHeadings.map((h) => `${h.id}:${h.level}:${h.text}`).join('|');

      if (forceRender || sig !== lastSignature) {
        lastSignature = sig;
        headings = nextHeadings;
        renderTree();
      } else {
        // Keep live DOM element references fresh even when titles haven't changed (e.g., scrolling)
        for (let i = 0; i < headings.length && i < nextHeadings.length; i++) {
          headings[i].el = nextHeadings[i].el;
        }
      }
      updateLayout();
      updateScrollSpy();
    }

    function scheduleRefresh(delay = 180) {
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(() => {
        scanTimer = null;
        refresh(false);
      }, delay);
    }

    function toggleOpen() {
      if (!config.enabled) return { ok: false, error: '目录模块已关闭' };
      manualOverride = true;
      isOpen = !panel.classList.contains('is-visible');
      updateLayout();
      if (isOpen) updateScrollSpy();
      return { ok: true, isOpen };
    }

    // Pointer tracking + dedicated wheel scroll isolation so Outline always scrolls smoothly
    // without Notion's page scroller hijacking or chaining wheel events
    panel.addEventListener('mouseenter', () => {
      isPointerOverPanel = true;
    });
    panel.addEventListener('mouseleave', () => {
      isPointerOverPanel = false;
    });
    panel.addEventListener(
      'wheel',
      (evt) => {
        if (evt.ctrlKey || evt.deltaY === 0) return;
        if (listEl.scrollHeight <= listEl.clientHeight + 1) return;
        evt.stopPropagation();
        let dy = evt.deltaY;
        if (evt.deltaMode === 1) dy *= 28;
        else if (evt.deltaMode === 2) dy *= listEl.clientHeight;
        const maxScroll = listEl.scrollHeight - listEl.clientHeight;
        const nextTop = Math.max(0, Math.min(maxScroll, listEl.scrollTop + dy));
        evt.preventDefault();
        listEl.scrollTop = nextTop;
      },
      { passive: false }
    );

    // Header actions
    searchBtn.addEventListener('click', () => {
      searchOpen = !searchOpen;
      searchBar.classList.toggle('is-open', searchOpen);
      searchBtn.classList.toggle('is-active', searchOpen);
      headerBtns.classList.toggle('is-active', searchOpen);
      if (searchOpen) {
        searchInput.focus();
      } else {
        filterQuery = '';
        searchInput.value = '';
        renderTree();
      }
    });

    searchInput.addEventListener('input', () => {
      filterQuery = searchInput.value;
      renderTree();
    });

    collapseBtn.addEventListener('click', () => {
      manualOverride = true;
      isOpen = false;
      updateLayout();
    });

    tabBtn.addEventListener('click', () => {
      manualOverride = true;
      isOpen = true;
      updateLayout();
      updateScrollSpy();
    });

    // Drag left edge to resize outline width
    resizeHandle.addEventListener('mousedown', (evt) => {
      evt.preventDefault();
      resizeHandle.classList.add('is-dragging');
      const startX = evt.clientX;
      const startW = config.width;

      const onMove = (moveEvt) => {
        const delta = startX - moveEvt.clientX;
        config.width = Math.min(380, Math.max(180, Math.round(startW + delta)));
        updateLayout();
      };
      const onUp = () => {
        resizeHandle.classList.remove('is-dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (typeof onWidthPersist === 'function') {
          onWidthPersist(config.width);
        }
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    // Shortcut: Alt+Shift+O toggles outline
    document.addEventListener(
      'keydown',
      (evt) => {
        if (!config.enabled) return;
        if (evt.altKey && evt.shiftKey && !evt.ctrlKey && !evt.metaKey && evt.code === 'KeyO') {
          evt.preventDefault();
          toggleOpen();
        }
      },
      true
    );

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', () => scheduleRefresh(100), { passive: true });

    dom.observeNotionTheme(applyTheme);
    dom.observeNotionRoute(() => {
      collapsedIds.clear();
      filterQuery = '';
      searchInput.value = '';
      activeHeadingId = null;
      lastSignature = '';
      jumpToken++;
      apiState = {
        pageId: null,
        blocksById: null,
        headings: [],
        blockOrderMap: Object.create(null),
        totalBlocks: 0,
        fetching: false,
        loaded: false,
      };
      scheduleRefresh(220);
    });

    // Watch Notion DOM updates for live heading edits and SPA content hydration
    const domObserver = new MutationObserver((mutations) => {
      if (!config.enabled) return;
      let sawStructuralEdit = false;
      for (const m of mutations) {
        if (m.target && dom.isOwnUiNode(m.target)) continue;
        if (m.type === 'characterData') {
          sawStructuralEdit = true;
        }
        scheduleRefresh(220);
        if (sawStructuralEdit) {
          scheduleApiResync(2500);
        }
        return;
      }
    });
    if (document.body) {
      domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    // Initial scan
    scheduleRefresh(120);

    return {
      updateSettings(nextOutlineConfig) {
        const prevDefaultOpen = config.defaultOpen;
        const prevMaxLevel = config.maxLevel;
        config = settingsLib.normalizeOutlineSettings(nextOutlineConfig);
        if (config.defaultOpen !== prevDefaultOpen && !manualOverride) {
          isOpen = config.defaultOpen;
        }
        if (config.maxLevel !== prevMaxLevel && apiState.blocksById && apiState.pageId) {
          const extracted = parser.extractHeadingsFromRecordMap(
            apiState.blocksById,
            apiState.pageId,
            config.maxLevel
          );
          apiState.headings = extracted.headings;
          apiState.blockOrderMap = extracted.blockOrderMap;
          apiState.totalBlocks = extracted.totalBlocks;
        }
        refresh(config.maxLevel !== prevMaxLevel);
      },
      recalculateLayout() {
        updateLayout();
      },
      getStatus() {
        return {
          enabled: config.enabled,
          isOpen: panel.classList.contains('is-visible'),
          headingCount: headings.length,
          width: config.width,
        };
      },
      handleMessage(msg) {
        if (msg.type === 'nk:toggleOutline') {
          return toggleOpen();
        }
        return null;
      },
    };
  }

  root.NotionKitOutlineFeature = { create: createOutlineFeature };
})(typeof globalThis !== 'undefined' ? globalThis : window);
