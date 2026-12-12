/**
 * NotionKit Feature Module: Enhanced Image Lightbox Viewer
 * Replaces Notion's frustrating click-to-zoom-loop preview with an ergonomic reader:
 * - Click empty dark backdrop (or Esc / ×) -> close immediately
 * - Single-click image -> calm (never loops zoom-in / zoom-out)
 * - Mouse wheel -> smooth cursor-centered zoom (25% .. 500%)
 * - Drag -> smooth pan across large architecture diagrams
 * - Double-click inside Lightbox -> Fit <-> 2x toggle
 * - Seamless 1-click "编辑 Draw.io" button when viewing any .drawio.svg / <mxfile> diagram
 */
(function initImageViewerFeature(root) {
  'use strict';

  const MIN_SCALE = 0.25;
  const MAX_SCALE = 5;
  const DOUBLE_CLICK_WINDOW_MS = 320;

  function computeFitScale(naturalW, naturalH, viewportW, viewportH, padX = 64, padY = 128, maxFit = 1) {
    if (!naturalW || !naturalH || !viewportW || !viewportH) return 1;
    const availW = Math.max(120, viewportW - padX);
    const availH = Math.max(120, viewportH - padY);
    const ratio = Math.min(availW / naturalW, availH / naturalH);
    const cap = Math.min(MAX_SCALE, Math.max(1, maxFit));
    return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(cap, ratio)));
  }

  function computeZoomAroundPoint({ scale, tx, ty, nextScale, cursorX, cursorY, centerX, centerY }) {
    const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
    if (!scale || scale === clamped) {
      return { scale: clamped, tx, ty };
    }
    const factor = clamped / scale;
    const dx = cursorX - centerX;
    const dy = cursorY - centerY;
    return {
      scale: clamped,
      tx: dx - (dx - tx) * factor,
      ty: dy - (dy - ty) * factor,
    };
  }

  const LIGHTBOX_CSS = `
    :host {
      all: initial;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * {
      box-sizing: border-box;
    }
    .nk-lb-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483600;
      background: rgba(15, 15, 15, 0.78);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      user-select: none;
      animation: nkLbIn 130ms ease-out;
    }
    @keyframes nkLbIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .nk-lb-toolbar {
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2;
      height: 36px;
      padding: 0 6px;
      border-radius: 8px;
      background: rgba(32, 32, 32, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.1);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.36);
      display: flex;
      align-items: center;
      gap: 2px;
      color: rgba(255, 255, 255, 0.88);
    }
    .nk-lb-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: rgba(255, 255, 255, 0.86);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 400;
      height: 26px;
      min-width: 26px;
      padding: 0 7px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 100ms ease, color 100ms ease;
    }
    .nk-lb-btn:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
    }
    .nk-lb-pct {
      min-width: 48px;
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.72);
    }
    .nk-lb-sep {
      width: 1px;
      height: 16px;
      margin: 0 4px;
      background: rgba(255, 255, 255, 0.14);
      flex-shrink: 0;
    }
    .nk-lb-edit {
      background: #2383e2;
      color: #ffffff;
      font-weight: 500;
      padding: 0 10px;
    }
    .nk-lb-edit:hover {
      background: #1b73cb;
      color: #ffffff;
    }
    .nk-lb-hidden {
      display: none !important;
    }
    .nk-lb-stage {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: default;
    }
    .nk-lb-img {
      display: block;
      max-width: none;
      max-height: none;
      border-radius: 6px;
      box-shadow: 0 18px 54px rgba(0, 0, 0, 0.45);
      transform-origin: center center;
      will-change: transform;
      cursor: grab;
      -webkit-user-drag: none;
    }
    .nk-lb-img.is-svg {
      box-sizing: content-box;
      padding: 12px;
      background: #ffffff;
    }
    .nk-lb-img.is-dragging {
      cursor: grabbing;
    }
    .nk-lb-hint {
      position: fixed;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(24, 24, 24, 0.72);
      color: rgba(255, 255, 255, 0.62);
      font-size: 11.5px;
      pointer-events: none;
      white-space: nowrap;
    }
  `;

  function createImageViewerFeature(initialConfig, { probeDrawio, openDrawioEditor, isModalOpen } = {}) {
    const dom = root.NotionKitDom;
    const settingsLib = root.NotionKitSettings;

    let config = settingsLib.normalizeImageViewerSettings(initialConfig);
    let activeViewer = null;
    let pendingSingleClick = null;
    let replayingClick = false;

    function isActive() {
      return Boolean(config.enabled);
    }

    function isOpen() {
      return activeViewer !== null;
    }

    function isViewableNotionImage(el, allowOverlay = false) {
      if (!el || el.tagName !== 'IMG') return false;
      if (dom.isOwnUiNode(el)) return false;
      const src = el.getAttribute('src') || el.src || '';
      if (!src) return false;
      if (el.classList.contains('notion-emoji')) return false;
      if (el.closest('.notion-topbar, .notion-sidebar-container, .notion-page-cover, .notion-collection-item-icon')) {
        return false;
      }
      const inPage = Boolean(el.closest('.notion-page-content'));
      const inOverlay = allowOverlay && dom.isInsideOverlay(el);
      if (!inPage && !inOverlay) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 64 && r.height >= 48;
    }

    function isSeparateControl(target, img) {
      if (!target || !target.closest) return false;
      if (target.closest('input, textarea, figcaption')) return true;
      const editableEl = target.closest('[contenteditable="true"]');
      if (editableEl && !editableEl.contains(img)) return true;
      try {
        const cursor = getComputedStyle(target).cursor;
        if (cursor === 'col-resize' || cursor === 'ew-resize') return true;
      } catch {}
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
        if (!coversImage) return true;
      }
      return false;
    }

    function findImageAtPoint(clientX, clientY, target, { allowOverlay = false } = {}) {
      if (!target || dom.isOwnUiNode(target)) return null;

      let hitImg = null;
      if (target.tagName === 'IMG' && isViewableNotionImage(target, allowOverlay)) {
        hitImg = target;
      }

      if (!hitImg && typeof document.elementsFromPoint === 'function' && Number.isFinite(clientX) && Number.isFinite(clientY)) {
        for (const el of document.elementsFromPoint(clientX, clientY)) {
          if (dom.isOwnUiNode(el)) return null;
          if (isViewableNotionImage(el, allowOverlay)) {
            hitImg = el;
            break;
          }
        }
      }

      if (!hitImg && target.closest) {
        const container = target.closest('.notion-image-block, figure, [data-block-id]');
        if (container) {
          for (const img of container.querySelectorAll('img')) {
            if (isViewableNotionImage(img, allowOverlay)) {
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

    function close() {
      if (!activeViewer) return;
      const v = activeViewer;
      activeViewer = null;
      window.removeEventListener('keydown', v.onKeyDown, true);
      window.removeEventListener('resize', v.onResize);
      window.removeEventListener('mousemove', v.onMouseMove);
      window.removeEventListener('mouseup', v.onMouseUp);
      document.body.style.overflow = v.prevBodyOverflow;
      if (v.host && v.host.parentNode) {
        v.host.parentNode.removeChild(v.host);
      }
    }

    function open(sourceImg) {
      if (!sourceImg) return;
      if (typeof isModalOpen === 'function' && isModalOpen()) return;
      if (activeViewer) close();

      const src = sourceImg.currentSrc || sourceImg.getAttribute('src') || sourceImg.src;
      if (!src) return;

      const prevBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const host = document.createElement('div');
      host.id = 'notion-kit-image-lightbox';
      const shadow = host.attachShadow({ mode: 'open' });

      const styleEl = document.createElement('style');
      styleEl.textContent = LIGHTBOX_CSS;
      shadow.appendChild(styleEl);

      let isSvg = /\.svg(?:\?|#|\/|$)/i.test(src) || /^data:image\/svg\+xml/i.test(src);

      const backdrop = document.createElement('div');
      backdrop.className = 'nk-lb-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-label', '图片预览');
      backdrop.innerHTML = `
        <div class="nk-lb-toolbar">
          <button type="button" class="nk-lb-btn" data-act="zoom-out" title="缩小 (-)">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="3.5" y1="8" x2="12.5" y2="8"/></svg>
          </button>
          <button type="button" class="nk-lb-btn nk-lb-pct" data-act="fit" title="重置为适应屏幕 (0)">100%</button>
          <button type="button" class="nk-lb-btn" data-act="zoom-in" title="放大 (+)">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="8" y1="3.5" x2="8" y2="12.5"/><line x1="3.5" y1="8" x2="12.5" y2="8"/></svg>
          </button>
          <span class="nk-lb-sep"></span>
          <button type="button" class="nk-lb-btn" data-act="fit" title="适应屏幕 (0)">适应</button>
          <button type="button" class="nk-lb-btn" data-act="actual" title="原始尺寸 (1)">1:1</button>
          <span class="nk-lb-sep nk-lb-edit-sep nk-lb-hidden"></span>
          <button type="button" class="nk-lb-btn nk-lb-edit nk-lb-hidden" data-act="edit-drawio" title="在完整版 Draw.io 中编辑 (E)">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.4 2.4a1.4 1.4 0 0 1 2 2L5.6 12.2l-2.8.8.8-2.8 7.8-7.8Z"/></svg>
            <span>编辑 Draw.io</span>
          </button>
          <span class="nk-lb-sep"></span>
          <button type="button" class="nk-lb-btn" data-act="close" title="关闭 (Esc)">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
          </button>
        </div>
        <div class="nk-lb-stage">
          <img class="nk-lb-img${isSvg ? ' is-svg' : ''}" draggable="false" alt="" />
        </div>
        <div class="nk-lb-hint">滚轮缩放 · 拖拽平移 · 点击空白处或 Esc 关闭</div>
      `;
      shadow.appendChild(backdrop);

      const stage = backdrop.querySelector('.nk-lb-stage');
      const imgEl = backdrop.querySelector('.nk-lb-img');
      const pctBtn = backdrop.querySelector('.nk-lb-pct');
      const editSep = backdrop.querySelector('.nk-lb-edit-sep');
      const editBtn = backdrop.querySelector('.nk-lb-edit');

      let natW = sourceImg.naturalWidth || sourceImg.getBoundingClientRect().width || 800;
      let natH = sourceImg.naturalHeight || sourceImg.getBoundingClientRect().height || 500;
      let userInteracted = false;
      const calcFit = () =>
        isSvg
          ? computeFitScale(natW, natH, window.innerWidth, window.innerHeight, 112, 148, 1.6)
          : computeFitScale(natW, natH, window.innerWidth, window.innerHeight, 64, 128, 1);
      let fitScale = calcFit();
      let scale = fitScale;
      let tx = 0;
      let ty = 0;
      let dragging = false;
      let dragStartX = 0;
      let dragStartY = 0;
      let dragOriginTx = 0;
      let dragOriginTy = 0;
      let dragMoved = 0;
      let downOnBackdrop = false;
      let drawioInfo = null;

      function applyTransform() {
        imgEl.style.width = `${Math.round(natW)}px`;
        imgEl.style.height = `${Math.round(natH)}px`;
        imgEl.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0) scale(${scale})`;
        pctBtn.textContent = `${Math.round(scale * 100)}%`;
      }

      function resetFit() {
        fitScale = calcFit();
        scale = fitScale;
        tx = 0;
        ty = 0;
        applyTransform();
      }

      function setActualSize() {
        userInteracted = true;
        scale = 1;
        tx = 0;
        ty = 0;
        applyTransform();
      }

      function zoomBy(factor, cursorX = window.innerWidth / 2, cursorY = window.innerHeight / 2) {
        userInteracted = true;
        const next = computeZoomAroundPoint({
          scale,
          tx,
          ty,
          nextScale: scale * factor,
          cursorX,
          cursorY,
          centerX: window.innerWidth / 2,
          centerY: window.innerHeight / 2,
        });
        scale = next.scale;
        tx = next.tx;
        ty = next.ty;
        applyTransform();
      }

      imgEl.addEventListener('load', () => {
        if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
          natW = imgEl.naturalWidth;
          natH = imgEl.naturalHeight;
          resetFit();
        }
      });
      imgEl.src = src;
      resetFit();

      // Toolbar actions
      backdrop.querySelector('.nk-lb-toolbar').addEventListener('click', (evt) => {
        evt.stopPropagation();
        const btn = evt.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === 'zoom-in') zoomBy(1.25);
        else if (act === 'zoom-out') zoomBy(1 / 1.25);
        else if (act === 'fit') resetFit();
        else if (act === 'actual') setActualSize();
        else if (act === 'close') close();
        else if (act === 'edit-drawio' && typeof openDrawioEditor === 'function') {
          const info = drawioInfo;
          close();
          openDrawioEditor(sourceImg, info);
        }
      });

      // Wheel anywhere in Lightbox -> smooth cursor-centered zoom
      backdrop.addEventListener(
        'wheel',
        (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          const factor = evt.deltaY < 0 ? 1.15 : 1 / 1.15;
          zoomBy(factor, evt.clientX, evt.clientY);
        },
        { passive: false }
      );

      // Drag to pan on image; click on empty dark backdrop -> close immediately
      stage.addEventListener('mousedown', (evt) => {
        if (evt.button !== 0) return;
        dragMoved = 0;
        if (evt.target === imgEl) {
          evt.preventDefault();
          downOnBackdrop = false;
          dragging = true;
          dragStartX = evt.clientX;
          dragStartY = evt.clientY;
          dragOriginTx = tx;
          dragOriginTy = ty;
          imgEl.classList.add('is-dragging');
        } else {
          downOnBackdrop = true;
        }
      });

      const onMouseMove = (evt) => {
        if (!dragging) return;
        userInteracted = true;
        const dx = evt.clientX - dragStartX;
        const dy = evt.clientY - dragStartY;
        dragMoved = Math.max(dragMoved, Math.hypot(dx, dy));
        tx = dragOriginTx + dx;
        ty = dragOriginTy + dy;
        applyTransform();
      };

      const onMouseUp = (evt) => {
        if (dragging) {
          dragging = false;
          imgEl.classList.remove('is-dragging');
          return;
        }
        if (downOnBackdrop && dragMoved < 5) {
          // Verify release is still outside the image & toolbar
          const path = typeof evt.composedPath === 'function' ? evt.composedPath() : [];
          if (!path.includes(imgEl) && !path.includes(backdrop.querySelector('.nk-lb-toolbar'))) {
            close();
          }
        }
        downOnBackdrop = false;
      };

      // Single-click on image does NOTHING (zero zoom-loop!)
      // Double-click on image inside Lightbox toggles Fit <-> 2x cleanly
      imgEl.addEventListener('dblclick', (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        const isNearFit = Math.abs(scale - fitScale) < 0.05;
        if (isNearFit) {
          const targetScale = Math.max(fitScale * 2, 1.5);
          zoomBy(targetScale / scale, evt.clientX, evt.clientY);
        } else {
          resetFit();
        }
      });

      const onKeyDown = (evt) => {
        if (evt.key === 'Escape') {
          evt.preventDefault();
          evt.stopPropagation();
          close();
        } else if (evt.key === '+' || evt.key === '=') {
          evt.preventDefault();
          zoomBy(1.25);
        } else if (evt.key === '-') {
          evt.preventDefault();
          zoomBy(1 / 1.25);
        } else if (evt.key === '0') {
          evt.preventDefault();
          resetFit();
        } else if (evt.key === '1') {
          evt.preventDefault();
          setActualSize();
        } else if ((evt.key === 'e' || evt.key === 'E') && drawioInfo && typeof openDrawioEditor === 'function') {
          evt.preventDefault();
          const info = drawioInfo;
          close();
          openDrawioEditor(sourceImg, info);
        }
      };

      const onResize = () => resetFit();

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('resize', onResize);

      activeViewer = { host, prevBodyOverflow, onKeyDown, onResize, onMouseMove, onMouseUp };
      document.body.appendChild(host);

      // Asynchronously detect if this image is an editable Draw.io diagram (4-layer check)
      if (typeof probeDrawio === 'function') {
        Promise.resolve(probeDrawio(sourceImg))
          .then((res) => {
            if (!activeViewer || activeViewer.host !== host) return;
            if (res && res.isDrawio) {
              drawioInfo = res;
              const wasSvg = isSvg;
              isSvg = true;
              imgEl.classList.add('is-svg');
              if (!wasSvg && !userInteracted) {
                resetFit();
              }
              editSep.classList.remove('nk-lb-hidden');
              editBtn.classList.remove('nk-lb-hidden');
            }
          })
          .catch(() => {});
      }
    }

    function clearPendingSingleClick() {
      if (pendingSingleClick) {
        clearTimeout(pendingSingleClick.timer);
        pendingSingleClick = null;
      }
    }

    // Intercept double-click on ANY Notion content image -> open Enhanced Image Lightbox
    document.addEventListener(
      'click',
      (evt) => {
        if (!isActive() || isOpen() || replayingClick) return;
        if (typeof isModalOpen === 'function' && isModalOpen()) return;
        if (evt.button !== 0 || evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey) return;

        const img = findImageAtPoint(evt.clientX, evt.clientY, evt.target, { allowOverlay: false });
        if (!img) return;

        evt.preventDefault();
        evt.stopPropagation();
        evt.stopImmediatePropagation();

        if ((pendingSingleClick && pendingSingleClick.img === img) || evt.detail >= 2) {
          clearPendingSingleClick();
          open(img);
          return;
        }

        clearPendingSingleClick();
        const target = evt.target;
        const clientX = evt.clientX;
        const clientY = evt.clientY;
        const timer = setTimeout(() => {
          pendingSingleClick = null;
          if (!target || !document.body.contains(target) || isOpen()) return;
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

    // Native dblclick fallback (catches slower double-clicks or double-clicking inside Notion's Lightbox)
    document.addEventListener(
      'dblclick',
      (evt) => {
        if (!isActive()) return;
        if (isOpen()) {
          // Swallow the trailing native dblclick fired on the underlying Notion image right after our click-handler opened the Lightbox,
          // while letting dblclick inside our own Lightbox (Fit <-> 2x) pass through normally.
          if (!dom.isOwnUiNode(evt.target)) {
            evt.preventDefault();
            evt.stopPropagation();
            evt.stopImmediatePropagation();
          }
          return;
        }
        if (typeof isModalOpen === 'function' && isModalOpen()) return;
        const img = findImageAtPoint(evt.clientX, evt.clientY, evt.target, { allowOverlay: true });
        if (!img) return;

        clearPendingSingleClick();
        evt.preventDefault();
        evt.stopPropagation();
        evt.stopImmediatePropagation();
        if (dom.isInsideOverlay(img)) {
          dismissNotionOverlay();
        }
        open(img);
      },
      true
    );

    return {
      updateSettings(nextConfig) {
        config = settingsLib.normalizeImageViewerSettings(nextConfig);
        if (!config.enabled) {
          clearPendingSingleClick();
          close();
        }
      },
      open,
      close,
      isOpen,
      getStatus() {
        return { enabled: config.enabled, isOpen: isOpen() };
      },
      handleMessage() {
        return null;
      },
    };
  }

  const api = {
    create: createImageViewerFeature,
    computeFitScale,
    computeZoomAroundPoint,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitImageViewerFeature = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
