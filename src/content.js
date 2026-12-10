/**
 * Main Notion content script for Notion Draw.io Studio.
 * - Viewing mode: untouched native Notion SVG rendering (full, uncropped).
 * - Editing mode: double-click (or hover pill click) opens the full diagrams.net modal editor.
 * - Insertion: toolbar popup button or Alt+Shift+D inserts a new .drawio.svg and opens editor.
 */
(function initNotionDrawioStudio(root) {
  'use strict';

  const svgUtils = root.NotionDrawioStudioSvg;
  const notionApi = root.NotionDrawioStudioApi;
  const modal = root.NotionDrawioStudioModal;

  const editable = notionApi.isEditableNotionHost(window.location.hostname);
  let settings = svgUtils.normalizeSettings();
  let lastActiveEditable = null;

  function loadSettings() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(svgUtils.DEFAULT_SETTINGS, (stored) => {
        if (!chrome.runtime.lastError && stored) {
          settings = svgUtils.normalizeSettings(stored);
        }
      });
    }
  }

  loadSettings();

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      const merged = { ...settings };
      for (const [k, delta] of Object.entries(changes)) {
        merged[k] = delta.newValue;
      }
      settings = svgUtils.normalizeSettings(merged);
    });
  }

  // Track last clicked Notion editable leaf so "Insert Diagram" drops near cursor
  document.addEventListener(
    'click',
    (evt) => {
      const target = evt.target;
      if (target && target.closest) {
        const editableLeaf = target.closest('.notranslate[contenteditable="true"], .notranslate');
        if (editableLeaf) {
          lastActiveEditable = editableLeaf;
        }
      }
    },
    true
  );

  function isInsideOverlay(node) {
    return Boolean(node && node.closest && node.closest('.notion-overlay-container'));
  }

  function findDrawioImageInBlock(blockEl) {
    if (!blockEl || isInsideOverlay(blockEl)) return null;
    const imgs = blockEl.querySelectorAll('img');
    for (const img of imgs) {
      const src = img.getAttribute('src') || img.src || '';
      const filename = svgUtils.extractFilenameFromUrl(src);
      if (svgUtils.isDrawioSvgFilename(filename)) {
        return img;
      }
    }
    return null;
  }

  function findDrawioImageFromEvent(evt) {
    const target = evt.target;
    if (!target || !target.closest) return null;
    if (isInsideOverlay(target)) return null;

    // Never hijack clicks/double-clicks on Notion caption editing or block action buttons
    if (target.closest('[contenteditable="true"], [role="button"], button, a, input, textarea')) {
      return null;
    }

    if (target.tagName === 'IMG') {
      const filename = svgUtils.extractFilenameFromUrl(target.getAttribute('src') || target.src || '');
      return svgUtils.isDrawioSvgFilename(filename) ? target : null;
    }

    const imageBlock = target.closest('.notion-image-block');
    if (!imageBlock) return null;
    return findDrawioImageInBlock(imageBlock);
  }

  /**
   * Show subtle floating hover pill anchored to hovered .drawio.svg image block.
   * Lives in isolated Shadow DOM on document.body so Notion's React DOM stays untouched.
   */
  const hoverPill = (() => {
    let host = null;
    let btn = null;
    let currentImg = null;
    let hideTimer = null;

    function ensureDom() {
      if (host) return;
      host = document.createElement('div');
      host.id = 'notion-drawio-studio-hover-pill';
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          :host { all: initial; }
          .nds-pill {
            position: fixed;
            z-index: 2147483000;
            display: none;
            align-items: center;
            gap: 6px;
            padding: 5px 10px;
            border: 1px solid rgba(15, 23, 42, 0.14);
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.94);
            backdrop-filter: blur(6px);
            color: #1e293b;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
            font-size: 12px;
            font-weight: 500;
            box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14);
            cursor: pointer;
            transition: transform 110ms ease, background 110ms ease, border-color 110ms ease;
          }
          .nds-pill:hover {
            background: #ffffff;
            border-color: #ea6a1f;
            color: #c2410c;
            transform: translateY(-1px);
          }
          .nds-dot {
            width: 8px;
            height: 8px;
            border-radius: 2px;
            background: #ea6a1f;
          }
        </style>
        <button type="button" class="nds-pill" title="双击图表或点击此处打开完整版 draw.io 编辑器">
          <span class="nds-dot"></span>
          <span>双击编辑 · draw.io</span>
        </button>
      `;
      btn = shadow.querySelector('.nds-pill');
      btn.addEventListener('mouseenter', () => {
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }
      });
      btn.addEventListener('mouseleave', () => {
        scheduleHide();
      });
      btn.addEventListener('click', (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        const img = currentImg;
        hide();
        if (img) {
          openEditorForImage(img);
        }
      });
      document.body.appendChild(host);
    }

    function positionFor(img) {
      if (!btn || !img || !document.body.contains(img)) {
        hide();
        return;
      }
      const rect = img.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 24 || rect.bottom < 0 || rect.top > window.innerHeight) {
        hide();
        return;
      }
      const left = Math.max(12, Math.min(rect.left + 10, window.innerWidth - 180));
      const top = Math.max(12, Math.min(rect.bottom - 38, window.innerHeight - 44));
      btn.style.left = `${Math.round(left)}px`;
      btn.style.top = `${Math.round(top)}px`;
      btn.style.display = 'inline-flex';
    }

    function show(img) {
      if (!editable || modal.isOpen()) return;
      ensureDom();
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      currentImg = img;
      positionFor(img);
    }

    function scheduleHide() {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(hide, 180);
    }

    function hide() {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      currentImg = null;
      if (btn) {
        btn.style.display = 'none';
      }
    }

    return { show, scheduleHide, hide, isShowingFor: (img) => currentImg === img };
  })();

  let hoverRaf = 0;
  document.addEventListener(
    'mousemove',
    (evt) => {
      if (!editable || modal.isOpen() || hoverRaf) return;
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0;
        const target = evt.target;
        if (!target || !target.closest) return;
        const block = target.closest('.notion-image-block');
        const img = block ? findDrawioImageInBlock(block) : null;
        if (img) {
          hoverPill.show(img);
        } else {
          hoverPill.scheduleHide();
        }
      });
    },
    { passive: true }
  );

  window.addEventListener('scroll', () => hoverPill.hide(), true);

  async function openEditorForImage(img) {
    if (!editable || modal.isOpen()) return;
    const meta = notionApi.parseNotionImageMeta(img);
    if (!meta || !svgUtils.isDrawioSvgFilename(meta.filename)) {
      return;
    }

    hoverPill.hide();
    const prevCursor = img.style.cursor;
    img.style.cursor = 'wait';

    let svgSource;
    try {
      svgSource = await notionApi.fetchSvgSource(meta.url);
    } catch (err) {
      img.style.cursor = prevCursor;
      alert(`无法读取该图表源文件：${err && err.message ? err.message : String(err)}`);
      return;
    }
    img.style.cursor = prevCursor;

    modal.open({
      filename: meta.filename,
      svgSource,
      settings,
      onSave: async ({ svgText, dataUri, width, height }) => {
        // Immediate local preview while Notion uploads and syncs
        img.dataset.ndsPreview = 'true';
        img.setAttribute('src', dataUri);

        // Watch for Notion replacing data URI back with the newly synced hosted URL
        const srcObserver = new MutationObserver(() => {
          const curSrc = img.getAttribute('src') || '';
          if (curSrc && !curSrc.startsWith('data:')) {
            delete img.dataset.ndsPreview;
            srcObserver.disconnect();
            clearTimeout(cleanupTimer);
          }
        });
        srcObserver.observe(img, { attributes: true, attributeFilter: ['src'] });
        const cleanupTimer = setTimeout(() => srcObserver.disconnect(), 30000);

        await notionApi.saveDiagramToBlock({
          blockId: meta.blockId,
          spaceId: meta.spaceId,
          userId: meta.userId,
          filename: meta.filename,
          svgText,
          width,
          height,
        });
      },
      onClose: () => {
        hoverPill.hide();
      },
    });
  }

  // Core trigger: double-click on any .drawio.svg image block in Notion
  document.addEventListener(
    'dblclick',
    (evt) => {
      if (!editable || modal.isOpen()) return;
      const img = findDrawioImageFromEvent(evt);
      if (!img) return;

      evt.preventDefault();
      evt.stopPropagation();
      evt.stopImmediatePropagation();
      openEditorForImage(img);
    },
    true
  );

  // Keyboard shortcut: Alt+Shift+D inserts a new diagram
  document.addEventListener(
    'keydown',
    (evt) => {
      if (!editable || modal.isOpen()) return;
      if (evt.altKey && evt.shiftKey && !evt.ctrlKey && !evt.metaKey && evt.code === 'KeyD') {
        evt.preventDefault();
        insertNewDiagram();
      }
    },
    true
  );

  function findInsertionTarget() {
    const activePlaceholder = document.querySelectorAll(
      'div.notranslate[placeholder]:not([placeholder=" "])'
    );
    if (activePlaceholder.length > 0) {
      for (let i = activePlaceholder.length - 1; i >= 0; i--) {
        if (activePlaceholder[i] === lastActiveEditable) {
          return activePlaceholder[i];
        }
      }
      return activePlaceholder[activePlaceholder.length - 1];
    }
    if (lastActiveEditable && document.body.contains(lastActiveEditable)) {
      return lastActiveEditable;
    }
    const contentLeaves = document.querySelectorAll('.notion-page-content .notranslate');
    if (contentLeaves.length > 0) {
      return contentLeaves[contentLeaves.length - 1];
    }
    const fallback = document.querySelectorAll('.notranslate');
    return fallback.length > 0 ? fallback[fallback.length - 1] : null;
  }

  function watchForNewDiagramAndOpen(expectedFilename) {
    let settled = false;
    const targetLower = expectedFilename.toLowerCase();

    function tryOpenExisting() {
      if (settled) return true;
      const imgs = document.querySelectorAll('.notion-image-block img');
      for (const img of imgs) {
        if (isInsideOverlay(img)) continue;
        const meta = notionApi.parseNotionImageMeta(img);
        if (
          meta &&
          meta.filename.toLowerCase() === targetLower &&
          meta.blockId &&
          meta.spaceId
        ) {
          settled = true;
          observer.disconnect();
          clearTimeout(timer);
          setTimeout(() => openEditorForImage(img), 250);
          return true;
        }
      }
      return false;
    }

    const observer = new MutationObserver(() => {
      tryOpenExisting();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });

    const timer = setTimeout(() => {
      settled = true;
      observer.disconnect();
    }, 20000);

    tryOpenExisting();
  }

  function insertNewDiagram() {
    if (!editable) {
      return { ok: false, error: '当前页面不支持编辑（仅支持 notion.so / notion.com）。' };
    }
    const target = findInsertionTarget();
    if (!target) {
      return { ok: false, error: '未找到可插入位置，请先在 Notion 正文区域点一下光标。' };
    }

    const filename = svgUtils.makeDiagramFilename('diagram');
    const svgText = svgUtils.createBlankDiagramSvg({
      label: settings.lang === 'en' ? 'Double-click to edit' : '双击编辑图表',
      background: settings.background,
    });

    const dt = new DataTransfer();
    dt.items.add(new File([svgText], filename, { type: 'image/svg+xml' }));

    const rect = target.getBoundingClientRect();
    const eventInit = {
      dataTransfer: dt,
      clientX: rect.left + Math.min(20, rect.width / 2),
      clientY: rect.top + rect.height / 2,
      bubbles: true,
      cancelable: true,
      view: window,
    };

    watchForNewDiagramAndOpen(filename);
    target.dispatchEvent(new DragEvent('dragover', eventInit));
    target.dispatchEvent(new DragEvent('drop', eventInit));
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });

    return { ok: true, filename };
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'nds:ping') {
        const count = document.querySelectorAll('.notion-image-block img[src*=".drawio.svg"]').length;
        sendResponse({ ok: true, editable, diagramCount: count });
        return false;
      }

      if (msg.type === 'nds:insertDiagram') {
        sendResponse(insertNewDiagram());
        return false;
      }

      return false;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
