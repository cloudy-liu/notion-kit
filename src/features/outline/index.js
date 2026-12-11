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
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * {
      box-sizing: border-box;
    }
    .nk-outline {
      --bg: rgba(255, 255, 255, 0.92);
      --bg-hover: rgba(55, 53, 47, 0.06);
      --bg-active: rgba(35, 131, 226, 0.1);
      --border: rgba(55, 53, 47, 0.09);
      --text: rgba(55, 53, 47, 0.86);
      --text-muted: rgba(55, 53, 47, 0.5);
      --accent: #2383e2;
      --shadow: 0 2px 12px rgba(15, 23, 42, 0.06);
      position: fixed;
      top: 56px;
      right: 20px;
      max-height: calc(100vh - 124px);
      width: 240px;
      z-index: 2147482000;
      display: none;
      flex-direction: column;
      background: var(--bg);
      backdrop-filter: blur(8px);
      border: 1px solid var(--border);
      border-radius: 10px;
      box-shadow: var(--shadow);
      color: var(--text);
      overflow: hidden;
      transition: opacity 140ms ease, transform 140ms ease;
    }
    .nk-outline.is-dark {
      --bg: rgba(28, 28, 28, 0.92);
      --bg-hover: rgba(255, 255, 255, 0.07);
      --bg-active: rgba(82, 156, 202, 0.18);
      --border: rgba(255, 255, 255, 0.1);
      --text: rgba(255, 255, 255, 0.85);
      --text-muted: rgba(255, 255, 255, 0.45);
      --accent: #529cca;
      --shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
    }
    .nk-outline.is-visible {
      display: flex;
    }
    .nk-resize-handle {
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 5px;
      cursor: col-resize;
      z-index: 2;
    }
    .nk-resize-handle:hover,
    .nk-resize-handle.is-dragging {
      background: rgba(35, 131, 226, 0.25);
    }
    .nk-header {
      height: 36px;
      min-height: 36px;
      padding: 0 8px 0 12px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      user-select: none;
    }
    .nk-title-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .nk-title {
      font-size: 12px;
      font-weight: 600;
      color: var(--text);
      letter-spacing: 0.01em;
    }
    .nk-count {
      font-size: 10.5px;
      color: var(--text-muted);
      background: var(--bg-hover);
      padding: 1px 6px;
      border-radius: 999px;
    }
    .nk-header-btns {
      display: flex;
      align-items: center;
      gap: 2px;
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
      font-size: 12px;
      transition: background 110ms ease, color 110ms ease;
    }
    .nk-icon-btn:hover,
    .nk-icon-btn.is-active {
      background: var(--bg-hover);
      color: var(--text);
    }
    .nk-search-bar {
      display: none;
      padding: 6px 8px;
      border-bottom: 1px solid var(--border);
    }
    .nk-search-bar.is-open {
      display: block;
    }
    .nk-search-input {
      width: 100%;
      padding: 5px 8px;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font-size: 12px;
      outline: none;
    }
    .nk-search-input:focus {
      border-color: var(--accent);
    }
    .nk-list {
      flex: 1;
      overflow-y: auto;
      padding: 6px 6px 12px;
      scrollbar-width: thin;
    }
    .nk-list::-webkit-scrollbar {
      width: 5px;
    }
    .nk-list::-webkit-scrollbar-thumb {
      background: var(--border);
      border-radius: 999px;
    }
    .nk-node-row {
      display: flex;
      align-items: flex-start;
      gap: 2px;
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
    .nk-node-row.is-active::before {
      content: "";
      position: absolute;
      left: 0;
      top: 5px;
      bottom: 5px;
      width: 2.5px;
      border-radius: 2px;
      background: var(--accent);
    }
    .nk-chevron {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--text-muted);
      width: 18px;
      height: 24px;
      padding: 0;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 10px;
      border-radius: 4px;
    }
    .nk-chevron:hover {
      color: var(--text);
      background: var(--bg-hover);
    }
    .nk-chevron-spacer {
      width: 18px;
      flex-shrink: 0;
    }
    .nk-item-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: inherit;
      text-align: left;
      flex: 1;
      min-width: 0;
      padding: 4px 6px 4px 2px;
      font-family: inherit;
      font-size: 12.5px;
      line-height: 1.45;
      cursor: pointer;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      word-break: break-word;
    }
    .nk-level-1 > .nk-node-row .nk-item-btn {
      font-weight: 500;
    }
    .nk-level-2 > .nk-node-row .nk-item-btn {
      font-size: 12px;
      color: var(--text);
    }
    .nk-level-3 > .nk-node-row .nk-item-btn {
      font-size: 11.5px;
      color: var(--text-muted);
    }
    .nk-node-row.is-active .nk-item-btn {
      color: var(--accent);
      font-weight: 600;
    }
    .nk-children {
      padding-left: 12px;
    }
    .nk-children.is-collapsed {
      display: none;
    }
    .nk-empty {
      padding: 18px 10px;
      text-align: center;
      font-size: 12px;
      color: var(--text-muted);
    }

    /* Slim right-edge tab shown when Outline is collapsed */
    .nk-tab {
      --bg: rgba(255, 255, 255, 0.94);
      --border: rgba(55, 53, 47, 0.14);
      --text: rgba(55, 53, 47, 0.78);
      position: fixed;
      top: 116px;
      right: 0;
      z-index: 2147482000;
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 9px 7px;
      border: 1px solid var(--border);
      border-right: 0;
      border-radius: 8px 0 0 8px;
      background: var(--bg);
      backdrop-filter: blur(8px);
      color: var(--text);
      box-shadow: -2px 2px 10px rgba(15, 23, 42, 0.08);
      cursor: pointer;
      transition: background 110ms ease, padding-right 110ms ease;
    }
    .nk-tab.is-dark {
      --bg: rgba(32, 32, 32, 0.94);
      --border: rgba(255, 255, 255, 0.14);
      --text: rgba(255, 255, 255, 0.8);
    }
    .nk-tab.is-visible {
      display: flex;
    }
    .nk-tab:hover {
      padding-right: 10px;
    }
    .nk-tab-count {
      font-size: 10px;
      font-weight: 600;
      opacity: 0.72;
    }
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
        <div class="nk-title-wrap">
          <span class="nk-title">目录</span>
          <span class="nk-count">0</span>
        </div>
        <div class="nk-header-btns">
          <button type="button" class="nk-icon-btn" data-action="search" title="筛选章节">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
          <button type="button" class="nk-icon-btn" data-action="collapse" title="收起目录 (Alt+Shift+O)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>
          </button>
        </div>
      </div>
      <div class="nk-search-bar">
        <input type="text" class="nk-search-input" placeholder="过滤章节标题…" />
      </div>
      <nav class="nk-list"></nav>
    `;

    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = 'nk-tab';
    tabBtn.title = '展开目录 (Alt+Shift+O)';
    tabBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="15" y2="12"/><line x1="4" y1="18" x2="18" y2="18"/></svg>
      <span class="nk-tab-count">0</span>
    `;

    shadow.appendChild(panel);
    shadow.appendChild(tabBtn);

    const resizeHandle = panel.querySelector('.nk-resize-handle');
    const countEl = panel.querySelector('.nk-count');
    const searchBtn = panel.querySelector('[data-action="search"]');
    const collapseBtn = panel.querySelector('[data-action="collapse"]');
    const searchBar = panel.querySelector('.nk-search-bar');
    const searchInput = panel.querySelector('.nk-search-input');
    const listEl = panel.querySelector('.nk-list');
    const tabCountEl = tabBtn.querySelector('.nk-tab-count');

    function ensureMounted() {
      if (!document.body.contains(host)) {
        document.body.appendChild(host);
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

      const layout = parser.computeOutlineLayout({
        viewportWidth: window.innerWidth,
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
        restoreNativeToc();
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

      countEl.textContent = String(headings.length);
      tabCountEl.textContent = String(headings.length);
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
          chev.className = 'nk-chevron';
          chev.textContent = isCollapsed ? '▸' : '▾';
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
