/**
 * NotionKit Feature Module: Draw.io Full Editor
 * - Viewing mode: untouched native Notion SVG rendering (full, uncropped).
 * - Editing mode: double-click (or hover pill click) opens full diagrams.net modal editor.
 * - Insertion: popup button or Alt+Shift+D inserts a new .drawio.svg and opens editor.
 */
(function initDrawioFeature(root) {
  'use strict';

  const dom = root.NotionKitDom;
  const svgUtils = root.NotionKitDrawioSvg;
  const notionApi = root.NotionKitDrawioApi;
  const modal = root.NotionKitDrawioModal;

  const DOUBLE_CLICK_WINDOW_MS = 340;
  const PREWARM_DELAY_MS = 2500;
  const PILL_INSET_PX = 8;
  const PILL_TOOLBAR_GAP_PX = 6;
  const TOOLBAR_RETRY_DELAY_MS = 80;
  const TOOLBAR_MAX_RETRIES = 15;
  const TOOLBAR_LOOKUP_INTERVAL_MS = 250;
  const TOOLBAR_CLUSTER_GAP_PX = 24;

  function computeHoverPillPosition({
    imgRect,
    boundsRect,
    minTop,
    pillWidth,
    pillHeight,
    toolbarRect = null,
    inset = PILL_INSET_PX,
    gap = PILL_TOOLBAR_GAP_PX,
  }) {
    const width = pillWidth > 0 ? pillWidth : 64;
    const height = pillHeight > 0 ? pillHeight : 28;
    let desiredLeft;
    let desiredTop;

    if (toolbarRect && toolbarRect.width > 0 && toolbarRect.height > 0) {
      const leftOfToolbar = toolbarRect.left - width - gap;
      if (leftOfToolbar >= imgRect.left + inset) {
        desiredLeft = leftOfToolbar - boundsRect.left;
        desiredTop = toolbarRect.top - boundsRect.top + (toolbarRect.height - height) / 2;
      } else {
        desiredLeft = toolbarRect.right - boundsRect.left - width;
        desiredTop = toolbarRect.bottom - boundsRect.top + gap;
      }
    } else {
      desiredLeft = imgRect.right - boundsRect.left - width - inset;
      desiredTop = imgRect.top - boundsRect.top + inset;
    }

    const maxLeft = Math.max(inset, boundsRect.width - width - inset);
    const maxTop = Math.max(minTop, boundsRect.height - height - inset);
    return {
      left: Math.round(Math.max(inset, Math.min(desiredLeft, maxLeft))),
      top: Math.round(Math.max(minTop, Math.min(desiredTop, maxTop))),
    };
  }

  function createDrawioFeature(initialConfig, { isImageViewerEnabled } = {}) {
    const editable = dom.isEditableNotionHost(window.location.hostname);
    const isTopFrame = (() => {
      try {
        return window === window.top;
      } catch {
        return false;
      }
    })();
    let config = svgUtils.normalizeDrawioConfig(initialConfig);
    let lastActiveEditable = null;
    let pendingSingleClick = null;
    let replayingClick = false;
    let hoverRaf = 0;
    let prewarmTimer = null;
    let prewarmIdleId = null;
    const knownDrawioBlocks = new Map(); // blockId -> { filename, spaceId, rawSource, prefetchedSvg }
    const probedBlockIds = new Set();

    function isActive() {
      return editable && config.enabled;
    }

    function cancelScheduledPrewarm() {
      if (prewarmTimer) {
        clearTimeout(prewarmTimer);
        prewarmTimer = null;
      }
      if (prewarmIdleId !== null && typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(prewarmIdleId);
        prewarmIdleId = null;
      }
    }

    function triggerPrewarmNow() {
      if (!isActive() || !config.preload || !isTopFrame) return;
      cancelScheduledPrewarm();
      if (typeof modal.prewarm === 'function') {
        modal.prewarm(config);
      }
    }

    function schedulePrewarm() {
      cancelScheduledPrewarm();
      if (!isActive() || !config.preload || !isTopFrame) return;
      if (typeof modal.preconnect === 'function') {
        modal.preconnect();
      }
      if (typeof modal.getWarmState === 'function' && modal.getWarmState() !== 'none') {
        return;
      }
      prewarmTimer = setTimeout(() => {
        prewarmTimer = null;
        if (!isActive() || !config.preload || modal.isOpen()) return;
        const run = () => {
          prewarmIdleId = null;
          if (!isActive() || !config.preload || modal.isOpen()) return;
          if (typeof modal.prewarm === 'function') {
            modal.prewarm(config);
          }
        };
        if (typeof requestIdleCallback === 'function') {
          prewarmIdleId = requestIdleCallback(run, { timeout: 4000 });
        } else {
          run();
        }
      }, PREWARM_DELAY_MS);
    }

    function viewerHandlesDblClick() {
      return typeof isImageViewerEnabled === 'function' && Boolean(isImageViewerEnabled());
    }

    function isDrawioImg(el) {
      if (!el || el.tagName !== 'IMG') return false;
      const src = el.getAttribute('src') || el.src || '';
      if (!src || src.startsWith('data:')) return false;
      if (svgUtils.isDrawioSvgFilename(svgUtils.extractFilenameFromUrl(src))) {
        return true;
      }
      const alt = el.getAttribute('alt') || '';
      const title = el.getAttribute('title') || '';
      if (svgUtils.isDrawioSvgFilename(alt) || svgUtils.isDrawioSvgFilename(title)) {
        return true;
      }
      const blockId = notionApi.findBlockIdFromDom(el);
      if (blockId && knownDrawioBlocks.has(blockId)) {
        return true;
      }
      return false;
    }

    function hasKnownRasterExt(url) {
      const fname = svgUtils.extractFilenameFromUrl(url);
      return /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|heic)$/i.test(fname);
    }

    async function probeDrawioImage(img) {
      if (!isActive() || !img) return { isDrawio: false };
      const targetImg = dom.isInsideOverlay(img) ? resolveUnderlyingPageImage(img) || img : img;
      const blockId = notionApi.findBlockIdFromDom(targetImg);
      if (blockId && knownDrawioBlocks.has(blockId)) {
        return { isDrawio: true, blockId, ...knownDrawioBlocks.get(blockId) };
      }

      const result = await notionApi.probeImageAsDrawio(targetImg);
      if (result && result.isDrawio && blockId) {
        knownDrawioBlocks.set(blockId, {
          filename: result.filename || 'diagram.drawio.svg',
          spaceId: result.spaceId || '',
          userId: result.userId || '',
          rawSource: result.rawSource || '',
          prefetchedSvg: result.prefetchedSvg || '',
        });
        triggerPrewarmNow();
      }
      return result || { isDrawio: false };
    }

    async function probeOpaqueImageBlock(img) {
      if (!img || dom.isInsideOverlay(img)) return;
      const src = img.getAttribute('src') || img.src || '';
      if (!src || src.startsWith('data:') || hasKnownRasterExt(src)) return;
      if (svgUtils.isDrawioSvgFilename(svgUtils.extractFilenameFromUrl(src))) return;

      const blockId = notionApi.findBlockIdFromDom(img);
      if (!blockId || probedBlockIds.has(blockId) || knownDrawioBlocks.has(blockId)) return;
      probedBlockIds.add(blockId);

      try {
        await probeDrawioImage(img);
      } catch {
        // Ignore network errors during passive probe
      }
    }

    function isSeparateControl(target, img) {
      if (!target || !target.closest) return false;
      if (target.closest('input, textarea, figcaption')) {
        return true;
      }
      // Notion wraps the entire .notion-page-content in contenteditable="true"!
      // Only treat a contenteditable element as a separate control (e.g. image caption) if it does NOT contain the image.
      const editableEl = target.closest('[contenteditable="true"]');
      if (editableEl && !editableEl.contains(img)) {
        return true;
      }
      try {
        const cursor = getComputedStyle(target).cursor;
        if (cursor === 'col-resize' || cursor === 'ew-resize') {
          return true;
        }
      } catch {
        // Ignore detached elements
      }
      const interactive = target.closest('button, a, [role="button"]');
      if (interactive && !interactive.contains(img)) {
        if (interactive.tagName === 'A') return true;
        const imgRect = img.getBoundingClientRect();
        const btnRect = interactive.getBoundingClientRect();
        const coversImage =
          imgRect.width > 0 &&
          imgRect.height > 0 &&
          btnRect.width >= imgRect.width * 0.5 &&
          btnRect.height >= imgRect.height * 0.5;
        if (!coversImage) {
          return true;
        }
      }
      return false;
    }

    function findDrawioImageAtPoint(clientX, clientY, target, { allowOverlay = false } = {}) {
      if (!target || dom.isOwnUiNode(target)) return null;

      let hitImg = null;
      if (target.tagName === 'IMG' && isDrawioImg(target)) {
        hitImg = target;
      }

      if (
        !hitImg &&
        typeof document.elementsFromPoint === 'function' &&
        Number.isFinite(clientX) &&
        Number.isFinite(clientY)
      ) {
        const stack = document.elementsFromPoint(clientX, clientY);
        for (const el of stack) {
          if (dom.isOwnUiNode(el)) return null;
          if (isDrawioImg(el)) {
            hitImg = el;
            break;
          }
        }
      }

      if (!hitImg && target.closest) {
        const container = target.closest('.notion-image-block, figure, [data-block-id]');
        if (container) {
          for (const img of container.querySelectorAll('img')) {
            if (isDrawioImg(img)) {
              hitImg = img;
              break;
            }
          }
        }
      }

      if (!hitImg) return null;
      if (!allowOverlay && dom.isInsideOverlay(hitImg)) return null;
      if (isSeparateControl(target, hitImg)) return null;
      return hitImg;
    }

    function resolveUnderlyingPageImage(overlayImg) {
      if (!dom.isInsideOverlay(overlayImg)) return overlayImg;
      const overlayMeta = notionApi.parseNotionImageMeta(overlayImg);
      if (!overlayMeta) return null;

      let filenameFallback = null;
      for (const img of document.querySelectorAll('img')) {
        if (dom.isInsideOverlay(img) || !isDrawioImg(img)) continue;
        const meta = notionApi.parseNotionImageMeta(img);
        if (!meta) continue;
        if (overlayMeta.blockId && meta.blockId === overlayMeta.blockId) {
          return img;
        }
        if (!filenameFallback && meta.filename === overlayMeta.filename) {
          filenameFallback = img;
        }
      }
      return filenameFallback;
    }

    function dismissNotionOverlay() {
      const esc = new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(esc);
      window.dispatchEvent(esc);
    }

    function findNativeToolbarRect(img, imgRect) {
      if (!img || !img.closest) return null;
      const block = img.closest('.notion-image-block, [data-block-id]');
      if (!block) return null;

      const candidates = block.querySelectorAll('[role="button"], button');
      const matched = [];
      for (const el of candidates) {
        if (dom.isOwnUiNode(el) || el.contains(img)) continue;
        if (el.getAttribute('aria-hidden') === 'true') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 16 || r.height < 16 || r.width > 120 || r.height > 44) continue;
        if (r.top < imgRect.top - 40 || r.bottom > imgRect.top + 72) continue;
        if (r.right < imgRect.left + imgRect.width * 0.35 || r.right > imgRect.right + 40) continue;
        try {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (parseFloat(style.opacity) === 0) continue;
        } catch {
          continue;
        }
        matched.push({ el, rect: r });
      }
      if (matched.length === 0) return null;

      let minLeft = Infinity;
      let minTop = Infinity;
      let maxRight = -Infinity;
      let maxBottom = -Infinity;
      for (const item of matched) {
        if (item.rect.left < minLeft) minLeft = item.rect.left;
        if (item.rect.top < minTop) minTop = item.rect.top;
        if (item.rect.right > maxRight) maxRight = item.rect.right;
        if (item.rect.bottom > maxBottom) maxBottom = item.rect.bottom;
      }

      let wrapperRect = null;
      let cur = matched[0].el.parentElement;
      while (cur && cur !== block) {
        let containsAll = true;
        for (const item of matched) {
          if (!cur.contains(item.el)) {
            containsAll = false;
            break;
          }
        }
        if (containsAll) {
          const cr = cur.getBoundingClientRect();
          if (cr.height > 0 && cr.width > 0) {
            if (
              cr.height <= 48 &&
              cr.width >= maxRight - minLeft &&
              cr.width < imgRect.width - 12
            ) {
              wrapperRect = cr;
            }
            break;
          }
        }
        cur = cur.parentElement;
      }

      if (wrapperRect) {
        return {
          left: wrapperRect.left,
          top: wrapperRect.top,
          right: wrapperRect.right,
          bottom: wrapperRect.bottom,
          width: wrapperRect.width,
          height: wrapperRect.height,
        };
      }

      // Anchor to the rightmost tight cluster so unrelated controls far left cannot inflate the rect.
      const sortedRects = matched.map((item) => item.rect).sort((a, b) => a.left - b.left);
      const cluster = [];
      let clusterLeft = Infinity;
      for (let i = sortedRects.length - 1; i >= 0; i--) {
        const r = sortedRects[i];
        if (cluster.length === 0) {
          cluster.push(r);
          clusterLeft = r.left;
        } else if (clusterLeft - r.right <= TOOLBAR_CLUSTER_GAP_PX) {
          cluster.push(r);
          if (r.left < clusterLeft) clusterLeft = r.left;
        } else {
          break;
        }
      }

      const pad = 4;
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      for (const r of cluster) {
        if (r.left < left) left = r.left;
        if (r.top < top) top = r.top;
        if (r.right > right) right = r.right;
        if (r.bottom > bottom) bottom = r.bottom;
      }
      left -= pad;
      top -= pad;
      right += pad;
      bottom += pad;
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }

    const hoverPill = (() => {
      let host = null;
      let btn = null;
      let currentImg = null;
      let hideTimer = null;
      let repositionTimer = null;
      let pillSize = null;
      let toolbarLookup = null;
      let retryCount = 0;

      function ensureMounted() {
        const frame = dom.findNotionFrame();
        const useFrame = Boolean(frame && getComputedStyle(frame).position !== 'static');
        const container = useFrame ? frame : document.body;
        if (!container) return;
        host.classList.toggle('is-fixed', !useFrame);
        if (host.parentNode !== container) {
          container.appendChild(host);
        }
      }

      function ensureDom() {
        if (!host) {
          host = document.createElement('div');
          host.id = 'notion-kit-drawio-pill';
          const shadow = host.attachShadow({ mode: 'open' });
          shadow.innerHTML = `
            <style>
              :host {
                all: initial;
                position: absolute;
                top: 0;
                left: 0;
                width: 0;
                height: 0;
                overflow: visible;
                pointer-events: none;
                z-index: 30;
              }
              :host(.is-fixed) {
                position: fixed;
              }
              .nk-pill {
                position: absolute;
                pointer-events: auto;
                display: none;
                align-items: center;
                gap: 5px;
                height: 28px;
                padding: 0 9px;
                border: 0;
                border-radius: 6px;
                background: rgba(255, 255, 255, 0.94);
                color: #37352f;
                font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
                font-size: 12px;
                font-weight: 500;
                line-height: 1;
                white-space: nowrap;
                box-shadow: 0 0 0 1px rgba(15, 15, 15, 0.08), 0 2px 4px rgba(15, 15, 15, 0.08);
                cursor: pointer;
                transition: background 100ms ease, color 100ms ease;
              }
              .nk-pill:hover {
                background: #f7f7f5;
              }
              .nk-pill.is-dark {
                background: rgba(37, 37, 37, 0.94);
                color: rgba(255, 255, 255, 0.88);
                box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.1), 0 2px 6px rgba(0, 0, 0, 0.36);
              }
              .nk-pill.is-dark:hover {
                background: #323232;
              }
              .nk-pill svg {
                opacity: 0.76;
                flex-shrink: 0;
              }
            </style>
            <button type="button" class="nk-pill" title="在完整版 Draw.io 中编辑">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.4 2.4a1.4 1.4 0 0 1 2 2L5.6 12.2l-2.8.8.8-2.8 7.8-7.8Z"/></svg>
              <span>编辑</span>
            </button>
          `;
          btn = shadow.querySelector('.nk-pill');
          btn.addEventListener('mouseenter', () => {
            if (hideTimer) {
              clearTimeout(hideTimer);
              hideTimer = null;
            }
          });
          btn.addEventListener('mouseleave', () => scheduleHide());
          btn.addEventListener('click', (evt) => {
            evt.preventDefault();
            evt.stopPropagation();
            const img = currentImg;
            hide();
            if (img) openEditorForImage(img);
          });
        }
        ensureMounted();
      }

      function clearRepositionTimer() {
        if (repositionTimer) {
          clearTimeout(repositionTimer);
          repositionTimer = null;
        }
      }

      function getPillSize() {
        if (pillSize) return pillSize;
        const pillRect = btn.getBoundingClientRect();
        pillSize = {
          width: pillRect.width || btn.offsetWidth || 64,
          height: pillRect.height || btn.offsetHeight || 28,
        };
        return pillSize;
      }

      function getToolbarRect(img, imgRect, forceLookup) {
        const rectKey = `${Math.round(imgRect.left)},${Math.round(imgRect.top)},${Math.round(imgRect.width)},${Math.round(imgRect.height)}`;
        const now = Date.now();
        const cached = toolbarLookup;
        if (
          !forceLookup &&
          cached &&
          cached.img === img &&
          cached.rectKey === rectKey &&
          (cached.rect || now - cached.at < TOOLBAR_LOOKUP_INTERVAL_MS)
        ) {
          return cached.rect;
        }
        const rect = findNativeToolbarRect(img, imgRect);
        toolbarLookup = { img, rectKey, rect, at: now };
        return rect;
      }

      function scheduleRepositionRetry(img) {
        if (repositionTimer || retryCount >= TOOLBAR_MAX_RETRIES) return;
        repositionTimer = setTimeout(() => {
          repositionTimer = null;
          if (currentImg !== img || !btn || btn.style.display === 'none') return;
          retryCount += 1;
          positionFor(img, { forceToolbarLookup: true });
        }, TOOLBAR_RETRY_DELAY_MS);
      }

      function positionFor(img, { forceToolbarLookup = false } = {}) {
        if (!btn || !host || !img || !document.body.contains(img)) {
          hide();
          return;
        }
        const rect = img.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 24 || rect.bottom < 0 || rect.top > window.innerHeight) {
          hide();
          return;
        }
        btn.classList.toggle('is-dark', Boolean(dom && dom.isNotionDarkTheme && dom.isNotionDarkTheme()));
        const isFixed = host.classList.contains('is-fixed');
        const parentEl = !isFixed ? host.parentElement : null;
        const boundsRect = parentEl
          ? parentEl.getBoundingClientRect()
          : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
        let minTop = PILL_INSET_PX;
        if (parentEl) {
          const tb = parentEl.querySelector('.notion-topbar');
          if (tb) {
            minTop = Math.max(
              PILL_INSET_PX,
              Math.round(tb.getBoundingClientRect().bottom - boundsRect.top + PILL_INSET_PX)
            );
          }
        } else {
          minTop = 52;
        }

        if (btn.style.display !== 'inline-flex') btn.style.display = 'inline-flex';
        const size = getPillSize();
        const toolbarRect = getToolbarRect(img, rect, forceToolbarLookup);
        const { left, top } = computeHoverPillPosition({
          imgRect: rect,
          boundsRect,
          minTop,
          pillWidth: size.width,
          pillHeight: size.height,
          toolbarRect,
        });
        const leftPx = `${left}px`;
        const topPx = `${top}px`;
        if (btn.style.left !== leftPx) btn.style.left = leftPx;
        if (btn.style.top !== topPx) btn.style.top = topPx;

        if (toolbarRect) {
          clearRepositionTimer();
          retryCount = 0;
        } else {
          scheduleRepositionRetry(img);
        }
      }

      function show(img) {
        if (!isActive() || modal.isOpen()) return;
        ensureDom();
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }
        const changed = currentImg !== img;
        currentImg = img;
        if (changed) {
          clearRepositionTimer();
          toolbarLookup = null;
          retryCount = 0;
        }
        positionFor(img);
      }

      function isPointWithinCurrentImage(clientX, clientY, target) {
        if (!currentImg || !document.body.contains(currentImg)) return false;
        if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return false;
        if (target && dom && typeof dom.isInsideOverlay === 'function' && dom.isInsideOverlay(target)) {
          return false;
        }
        if (target && target.closest) {
          const block = currentImg.closest('.notion-image-block, [data-block-id]');
          if (block && !block.contains(target)) return false;
        }
        const rect = currentImg.getBoundingClientRect();
        return (
          clientX >= rect.left - 4 &&
          clientX <= rect.right + 4 &&
          clientY >= rect.top - 4 &&
          clientY <= rect.bottom + 4
        );
      }

      function keepVisible() {
        if (!currentImg || !isActive() || modal.isOpen()) return;
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }
        positionFor(currentImg);
      }

      function scheduleHide() {
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(hide, 220);
      }

      function hide() {
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }
        clearRepositionTimer();
        toolbarLookup = null;
        retryCount = 0;
        currentImg = null;
        if (btn) btn.style.display = 'none';
      }

      return { show, keepVisible, isPointWithinCurrentImage, scheduleHide, hide };
    })();

    async function openEditorForImage(rawImg, preResolved) {
      if (!isActive() || modal.isOpen()) return;
      const fromOverlay = dom.isInsideOverlay(rawImg);
      const img = fromOverlay ? resolveUnderlyingPageImage(rawImg) : rawImg;
      if (!img) return;

      const rawMeta = notionApi.parseNotionImageMeta(img);
      if (!rawMeta) return;
      const cached = rawMeta.blockId ? knownDrawioBlocks.get(rawMeta.blockId) : null;
      const hint = preResolved || cached || {};
      const meta = {
        ...rawMeta,
        filename: svgUtils.isDrawioSvgFilename(rawMeta.filename)
          ? rawMeta.filename
          : hint.filename || rawMeta.filename,
        spaceId: rawMeta.spaceId || hint.spaceId || '',
        userId: rawMeta.userId || hint.userId || '',
        rawSource: hint.rawSource || '',
      };
      if (!svgUtils.isDrawioSvgFilename(meta.filename)) return;

      if (fromOverlay) {
        dismissNotionOverlay();
      }

      cancelScheduledPrewarm();
      hoverPill.hide();

      let resolved = {
        blockId: meta.blockId,
        spaceId: meta.spaceId,
        userId: meta.userId,
        filename: meta.filename,
      };
      const hasPrefetched = Boolean(hint.prefetchedSvg && meta.spaceId);
      const svgSourcePromise = hasPrefetched
        ? null
        : notionApi.resolveAndFetchDiagram(meta).then((res) => {
            resolved = res;
            return res;
          });

      modal.open({
        filename: resolved.filename,
        svgSource: hasPrefetched ? hint.prefetchedSvg : undefined,
        svgSourcePromise,
        settings: config,
        onSave: async ({ svgText, dataUri, width, height }) => {
          img.dataset.nkPreview = 'true';
          img.setAttribute('src', dataUri);

          const srcObserver = new MutationObserver(() => {
            const curSrc = img.getAttribute('src') || '';
            if (curSrc && !curSrc.startsWith('data:')) {
              delete img.dataset.nkPreview;
              srcObserver.disconnect();
              clearTimeout(cleanupTimer);
            }
          });
          srcObserver.observe(img, { attributes: true, attributeFilter: ['src'] });
          const cleanupTimer = setTimeout(() => srcObserver.disconnect(), 30000);

          await notionApi.saveDiagramToBlock({
            blockId: resolved.blockId || meta.blockId,
            spaceId: resolved.spaceId || meta.spaceId,
            userId: resolved.userId || meta.userId,
            filename: resolved.filename,
            svgText,
            width,
            height,
          });
        },
        onClose: () => hoverPill.hide(),
      });
    }

    function clearPendingSingleClick() {
      if (pendingSingleClick) {
        clearTimeout(pendingSingleClick.timer);
        pendingSingleClick = null;
      }
    }

    function findInsertionTarget() {
      const activePlaceholder = document.querySelectorAll(
        'div.notranslate[placeholder]:not([placeholder=" "])'
      );
      if (activePlaceholder.length > 0) {
        for (let i = activePlaceholder.length - 1; i >= 0; i--) {
          if (activePlaceholder[i] === lastActiveEditable) return activePlaceholder[i];
        }
        return activePlaceholder[activePlaceholder.length - 1];
      }
      if (lastActiveEditable && document.body.contains(lastActiveEditable)) {
        return lastActiveEditable;
      }
      const contentLeaves = document.querySelectorAll('.notion-page-content .notranslate');
      if (contentLeaves.length > 0) return contentLeaves[contentLeaves.length - 1];
      const fallback = document.querySelectorAll('.notranslate');
      return fallback.length > 0 ? fallback[fallback.length - 1] : null;
    }

    function watchForNewDiagramAndOpen(expectedFilename) {
      let settled = false;
      const targetLower = expectedFilename.toLowerCase();

      function tryOpenExisting() {
        if (settled) return true;
        for (const img of document.querySelectorAll('img')) {
          if (dom.isInsideOverlay(img)) continue;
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

      const observer = new MutationObserver(() => tryOpenExisting());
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
      if (!config.enabled) {
        return { ok: false, error: 'Draw.io 模块已关闭，请先在 NotionKit 弹窗中开启。' };
      }
      const target = findInsertionTarget();
      if (!target) {
        return { ok: false, error: '未找到可插入位置，请先在 Notion 正文区域点一下光标。' };
      }

      const filename = svgUtils.makeDiagramFilename('diagram');
      const svgText = svgUtils.createBlankDiagramSvg({
        label: config.lang === 'en' ? 'Double-click to edit' : '双击编辑图表',
        background: config.background,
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

    // Track last clicked Notion text leaf
    document.addEventListener(
      'click',
      (evt) => {
        const target = evt.target;
        if (target && target.closest && !dom.isOwnUiNode(target)) {
          const leaf = target.closest('.notranslate[contenteditable="true"], .notranslate');
          if (leaf) lastActiveEditable = leaf;
        }
      },
      true
    );

    // Hover pill detection
    document.addEventListener(
      'mousemove',
      (evt) => {
        if (!isActive() || modal.isOpen() || hoverRaf) return;
        const x = evt.clientX;
        const y = evt.clientY;
        const target = evt.target;
        hoverRaf = requestAnimationFrame(() => {
          hoverRaf = 0;
          if (!isActive() || dom.isOwnUiNode(target)) return;
          const img = findDrawioImageAtPoint(x, y, target, { allowOverlay: false });
          if (img) {
            hoverPill.show(img);
            triggerPrewarmNow();
          } else if (hoverPill.isPointWithinCurrentImage(x, y, target)) {
            hoverPill.keepVisible();
          } else {
            hoverPill.scheduleHide();
            // Passively probe opaque-URL Notion image blocks on hover so non-.drawio.svg CDN URLs get recognized too
            if (target && target.closest) {
              const blk = target.closest('.notion-image-block, [data-block-id]');
              const candidateImg = blk && blk.querySelector('img');
              if (candidateImg) probeOpaqueImageBlock(candidateImg);
            }
          }
        });
      },
      { passive: true }
    );

    window.addEventListener('scroll', () => hoverPill.hide(), true);

    // Single-click vs double-click disambiguator (active only when Enhanced Image Lightbox is OFF)
    document.addEventListener(
      'click',
      (evt) => {
        if (!isActive() || modal.isOpen() || replayingClick || viewerHandlesDblClick()) return;
        if (evt.button !== 0 || evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey) {
          return;
        }
        const img = findDrawioImageAtPoint(evt.clientX, evt.clientY, evt.target, {
          allowOverlay: false,
        });
        if (!img) return;

        evt.preventDefault();
        evt.stopPropagation();
        evt.stopImmediatePropagation();

        if (pendingSingleClick && pendingSingleClick.img === img) {
          clearPendingSingleClick();
          openEditorForImage(img);
          return;
        }

        clearPendingSingleClick();
        const target = evt.target;
        const clientX = evt.clientX;
        const clientY = evt.clientY;
        const timer = setTimeout(() => {
          pendingSingleClick = null;
          if (!target || !document.body.contains(target) || modal.isOpen()) return;
          replayingClick = true;
          try {
            target.dispatchEvent(
              new MouseEvent('click', {
                bubbles: true,
                cancelable: true,
                view: window,
                button: 0,
                detail: 1,
                clientX,
                clientY,
              })
            );
          } finally {
            replayingClick = false;
          }
        }, DOUBLE_CLICK_WINDOW_MS);

        pendingSingleClick = { timer, target, img };
      },
      true
    );

    // Native dblclick fallback (active only when Enhanced Image Lightbox is OFF)
    document.addEventListener(
      'dblclick',
      (evt) => {
        if (!isActive() || viewerHandlesDblClick()) return;
        if (modal.isOpen()) {
          if (!dom.isOwnUiNode(evt.target)) {
            evt.preventDefault();
            evt.stopPropagation();
            evt.stopImmediatePropagation();
          }
          return;
        }
        const img = findDrawioImageAtPoint(evt.clientX, evt.clientY, evt.target, {
          allowOverlay: true,
        });
        if (!img) return;

        clearPendingSingleClick();
        evt.preventDefault();
        evt.stopPropagation();
        evt.stopImmediatePropagation();
        openEditorForImage(img);
      },
      true
    );

    // Shortcut: Alt+Shift+D inserts a new diagram
    document.addEventListener(
      'keydown',
      (evt) => {
        if (!isActive() || modal.isOpen()) return;
        if (evt.altKey && evt.shiftKey && !evt.ctrlKey && !evt.metaKey && evt.code === 'KeyD') {
          evt.preventDefault();
          insertNewDiagram();
        }
      },
      true
    );

    schedulePrewarm();

    return {
      updateSettings(nextDrawioConfig) {
        config = svgUtils.normalizeDrawioConfig(nextDrawioConfig);
        if (typeof modal.syncSettings === 'function') {
          modal.syncSettings(config);
        }
        if (!config.enabled) {
          hoverPill.hide();
          clearPendingSingleClick();
          cancelScheduledPrewarm();
        } else if (config.preload) {
          schedulePrewarm();
        } else {
          cancelScheduledPrewarm();
        }
      },
      probeDrawioImage,
      openEditorForImage,
      isModalOpen: () => modal.isOpen(),
      getStatus() {
        const count = Array.from(document.querySelectorAll('img')).filter(
          (img) => !dom.isInsideOverlay(img) && isDrawioImg(img)
        ).length;
        return { enabled: config.enabled, editable, diagramCount: count };
      },
      handleMessage(msg) {
        if (msg.type === 'nk:insertDiagram') {
          return insertNewDiagram();
        }
        return null;
      },
    };
  }

  root.NotionKitDrawioFeature = { create: createDrawioFeature, computeHoverPillPosition };
})(typeof globalThis !== 'undefined' ? globalThis : window);
