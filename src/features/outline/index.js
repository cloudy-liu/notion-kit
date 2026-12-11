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
      --bg-hover: rgba(55, 53, 47, 0.055);
      --bg-active: rgba(55, 53, 47, 0.06);
      --line: rgba(55, 53, 47, 0.09);
      --resize-hover: rgba(55, 53, 47, 0.16);
      --input-bg: rgba(242, 241, 238, 0.72);
      --input-border: rgba(55, 53, 47, 0.12);
      --text-strong: #37352f;
      --text-h1: rgba(55, 53, 47, 0.72);
      --text-h2: rgba(55, 53, 47, 0.58);
      --text-h3: rgba(55, 53, 47, 0.46);
      --text-muted: rgba(55, 53, 47, 0.45);
      --scroll-thumb: rgba(55, 53, 47, 0.12);
      --focus-blue: #2383e2;
      position: absolute;
      top: var(--nk-outline-top, 64px);
      right: 20px;
      max-height: calc(100vh - var(--nk-outline-top, 64px) - 36px);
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
      --bg-hover: rgba(255, 255, 255, 0.055);
      --bg-active: rgba(255, 255, 255, 0.075);
      --line: rgba(255, 255, 255, 0.09);
      --resize-hover: rgba(255, 255, 255, 0.18);
      --input-bg: rgba(255, 255, 255, 0.055);
      --input-border: rgba(255, 255, 255, 0.12);
      --text-strong: rgba(255, 255, 255, 0.9);
      --text-h1: rgba(255, 255, 255, 0.7);
      --text-h2: rgba(255, 255, 255, 0.55);
      --text-h3: rgba(255, 255, 255, 0.42);
      --text-muted: rgba(255, 255, 255, 0.42);
      --scroll-thumb: rgba(255, 255, 255, 0.14);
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
      flex: 1;
      overflow-y: auto;
      padding: 2px 4px 12px 6px;
      scrollbar-width: thin;
      scrollbar-color: transparent transparent;
    }
    .nk-list:hover {
      scrollbar-color: var(--scroll-thumb) transparent;
    }
    .nk-list::-webkit-scrollbar {
      width: 4px;
    }
    .nk-list::-webkit-scrollbar-thumb {
      background: transparent;
      border-radius: 999px;
    }
    .nk-list:hover::-webkit-scrollbar-thumb {
      background: var(--scroll-thumb);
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
      font-weight: 500;
    }
    .nk-level-1 > .nk-node-row.is-active .nk-item-btn {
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
    let headings = []; // [{ id, level, text, el }]
    let activeHeadingId = null;
    let lastSignature = '';
    let hiddenNativeTocs = [];
    let currentScroller = null;
    let scanTimer = null;
    let scrollRaf = 0;
    let scrollSpyLockUntil = 0;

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
        let topOffset = 18;
        if (topbar) {
          const tbRect = topbar.getBoundingClientRect();
          topOffset = Math.max(56, Math.round(tbRect.bottom - frameRect.top + 16));
        }
        panel.style.setProperty('--nk-outline-top', `${topOffset}px`);
      } else {
        panel.style.setProperty('--nk-outline-top', '64px');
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

      const candidates = new Set();
      for (const el of frame.querySelectorAll(
        '[aria-label="Table of contents"], [aria-label="目录"], [data-testid="floating-toc"], .notion-floating-table-of-contents'
      )) {
        if (!el.closest('.notion-page-content')) {
          candidates.add(el);
        }
      }

      // Heuristic fallback for Notion's unlabeled right-edge mini-bars container
      for (const el of frame.querySelectorAll('div')) {
        if (el.closest('.notion-page-content') || dom.isOwnUiNode(el)) continue;
        const rect = el.getBoundingClientRect();
        if (
          rect.width >= 10 &&
          rect.width <= 54 &&
          rect.height >= 24 &&
          rect.height <= window.innerHeight * 0.75 &&
          rect.right >= window.innerWidth - 48 &&
          rect.top >= 50 &&
          rect.bottom <= window.innerHeight - 50
        ) {
          const style = getComputedStyle(el);
          if (style.position === 'fixed' || style.position === 'sticky' || style.position === 'absolute') {
            const thinBars = Array.from(el.querySelectorAll('div')).filter((child) => {
              const r = child.getBoundingClientRect();
              return r.height >= 1 && r.height <= 4 && r.width >= 6 && r.width <= 36;
            });
            if (thinBars.length >= 2) {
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

    function scrollToHeading(id) {
      const target = headings.find((h) => h.id === id);
      if (!target || !target.el || !document.body.contains(target.el)) return;

      const scroller = dom.findNotionScroller();
      if (scroller) {
        const scrollerRect = scroller.getBoundingClientRect();
        const elRect = target.el.getBoundingClientRect();
        const nextTop = scroller.scrollTop + (elRect.top - scrollerRect.top) - 24;
        scroller.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
      } else {
        target.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      // Brief soft visual pulse on the jumped heading
      target.el.classList.remove('nk-heading-flash');
      void target.el.offsetWidth;
      target.el.classList.add('nk-heading-flash');
      setTimeout(() => target.el.classList.remove('nk-heading-flash'), 1200);

      scrollSpyLockUntil = Date.now() + 750;
      setActiveHeading(id, false);
    }

    function renderTree() {
      const tree = parser.buildHeadingTree(headings, config.maxLevel);
      const filtered = parser.filterHeadingTree(tree, filterQuery);
      const hasQuery = Boolean(filterQuery.trim());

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
    }

    function setActiveHeading(nextId, autoScrollOutline = true) {
      if (nextId === activeHeadingId) return;
      activeHeadingId = nextId;
      for (const row of listEl.querySelectorAll('.nk-node-row')) {
        const isAct = row.dataset.id === activeHeadingId;
        row.classList.toggle('is-active', isAct);
        if (isAct && autoScrollOutline) {
          row.scrollIntoView({ block: 'nearest' });
        }
      }
    }

    function updateScrollSpy() {
      if (!config.enabled || headings.length === 0) return;
      if (Date.now() < scrollSpyLockUntil) return;
      const positions = [];
      for (const h of headings) {
        if (h.el && document.body.contains(h.el)) {
          positions.push({ id: h.id, top: h.el.getBoundingClientRect().top });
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
      const nextHeadings = scanHeadings();
      const sig = nextHeadings.map((h) => `${h.id}:${h.level}:${h.text}`).join('|');

      if (forceRender || sig !== lastSignature) {
        lastSignature = sig;
        headings = nextHeadings;
        renderTree();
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
      scheduleRefresh(260);
    });

    // Watch Notion DOM updates for live heading edits and SPA content hydration
    const domObserver = new MutationObserver((mutations) => {
      if (!config.enabled) return;
      for (const m of mutations) {
        if (m.target && dom.isOwnUiNode(m.target)) continue;
        scheduleRefresh(220);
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
