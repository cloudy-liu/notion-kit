/**
 * Full-featured diagrams.net modal editor hosted inside an isolated Shadow DOM overlay.
 * Uses the standard draw.io Embed JSON protocol (embed=1&proto=json&ui=kennedy).
 */
(function initEditorModal(root) {
  'use strict';

  const dom = root.NotionKitDom;
  const svgUtils = root.NotionKitDrawioSvg;

  const MODAL_CSS = `
    :host {
      all: initial;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * {
      box-sizing: border-box;
    }
    .nk-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483640;
      background: rgba(15, 15, 15, 0.56);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      animation: nkFadeIn 130ms ease-out;
    }
    @keyframes nkFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .nk-dialog {
      --bg: #ffffff;
      --ink: #37352f;
      --ink-2: rgba(55, 53, 47, 0.58);
      --ink-3: rgba(55, 53, 47, 0.42);
      --slash: rgba(55, 53, 47, 0.25);
      --line: rgba(55, 53, 47, 0.09);
      --hover: rgba(55, 53, 47, 0.06);
      --blue: #2383e2;
      --blue-hover: #1b73cb;
      --shadow: 0 0 0 1px rgba(15, 15, 15, 0.08), 0 18px 48px rgba(15, 15, 15, 0.28);
      --err-bg: #fdf2f2;
      --err-line: rgba(212, 76, 71, 0.22);
      --err-ink: #b93834;
      width: min(96vw, 1920px);
      height: 94vh;
      background: var(--bg);
      color: var(--ink);
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: var(--shadow);
    }
    .nk-dialog.is-dark {
      --bg: #191919;
      --ink: rgba(255, 255, 255, 0.88);
      --ink-2: rgba(255, 255, 255, 0.58);
      --ink-3: rgba(255, 255, 255, 0.4);
      --slash: rgba(255, 255, 255, 0.24);
      --line: rgba(255, 255, 255, 0.09);
      --hover: rgba(255, 255, 255, 0.07);
      --shadow: 0 0 0 1px rgba(255, 255, 255, 0.1), 0 22px 54px rgba(0, 0, 0, 0.56);
      --err-bg: rgba(212, 76, 71, 0.14);
      --err-line: rgba(212, 76, 71, 0.28);
      --err-ink: #f38b87;
    }
    .nk-header {
      height: 44px;
      min-height: 44px;
      padding: 0 12px 0 14px;
      background: var(--bg);
      border-bottom: 1px solid var(--line);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      user-select: none;
    }
    .nk-title-group {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .nk-crumb-ico {
      color: var(--ink-2);
      flex-shrink: 0;
    }
    .nk-brand {
      font-size: 13px;
      font-weight: 400;
      color: var(--ink-2);
      white-space: nowrap;
    }
    .nk-slash {
      font-size: 13px;
      color: var(--slash);
    }
    .nk-filename {
      font-size: 13px;
      font-weight: 500;
      color: var(--ink);
      max-width: 340px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nk-status {
      margin-left: 6px;
      font-size: 12px;
      color: var(--ink-3);
      white-space: nowrap;
    }
    .nk-status.is-saving {
      color: #c9811a;
    }
    .nk-status.is-saved {
      color: #2f855a;
    }
    .nk-status.is-error {
      color: #d44c47;
    }
    .nk-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .nk-meta-hint {
      font-size: 12px;
      color: var(--ink-3);
      padding: 0 8px;
      white-space: nowrap;
    }
    .nk-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--ink);
      font-family: inherit;
      font-size: 13px;
      font-weight: 400;
      height: 28px;
      padding: 0 10px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 100ms ease, opacity 100ms ease;
    }
    .nk-btn:hover:not(:disabled) {
      background: var(--hover);
    }
    .nk-btn:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .nk-btn-primary {
      background: var(--blue);
      color: #ffffff;
      font-size: 12.5px;
      font-weight: 500;
      padding: 0 11px;
      margin-left: 2px;
    }
    .nk-btn-primary:hover:not(:disabled) {
      background: var(--blue-hover);
    }
    .nk-btn-close {
      width: 28px;
      padding: 0;
      color: var(--ink-2);
      margin-left: 2px;
    }
    .nk-btn-close:hover:not(:disabled) {
      color: var(--ink);
    }
    .nk-error-banner {
      display: none;
      padding: 8px 14px;
      background: var(--err-bg);
      border-bottom: 1px solid var(--err-line);
      color: var(--err-ink);
      font-size: 12px;
      line-height: 1.4;
    }
    .nk-error-banner.is-visible {
      display: block;
    }
    .nk-body {
      position: relative;
      flex: 1;
      min-height: 0;
      background: #ffffff;
    }
    .nk-iframe {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
      background: #ffffff;
    }
    .nk-loading {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      background: var(--bg);
      color: var(--ink-2);
      font-size: 13px;
      pointer-events: none;
      transition: opacity 160ms ease;
    }
    .nk-loading.is-hidden {
      opacity: 0;
      visibility: hidden;
    }
    .nk-spinner {
      width: 20px;
      height: 20px;
      border: 2px solid var(--line);
      border-top-color: var(--ink-2);
      border-radius: 50%;
      animation: nkSpin 750ms linear infinite;
    }
    @keyframes nkSpin {
      to { transform: rotate(360deg); }
    }
  `;

  let activeSession = null;

  function measureImageUri(dataUri) {
    return new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => {
        if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
          resolve({ width: probe.naturalWidth, height: probe.naturalHeight });
        } else if (probe.width > 0 && probe.height > 0) {
          resolve({ width: probe.width, height: probe.height });
        } else {
          resolve(null);
        }
      };
      probe.onerror = () => resolve(null);
      probe.src = dataUri;
    });
  }

  function isOpen() {
    return activeSession !== null;
  }

  function close() {
    if (!activeSession) return;
    const session = activeSession;
    activeSession = null;

    window.removeEventListener('message', session.onMessage);
    window.removeEventListener('keydown', session.onKeyDown, true);
    document.body.style.overflow = session.prevBodyOverflow;
    if (session.host && session.host.parentNode) {
      session.host.parentNode.removeChild(session.host);
    }
    if (typeof session.onClose === 'function') {
      session.onClose();
    }
  }

  function open({ filename, svgSource, settings, onSave, onClose }) {
    if (activeSession) return;

    const cfg = svgUtils.normalizeDrawioConfig(settings);
    const editorUrl = svgUtils.buildEditorUrl(cfg);
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const host = document.createElement('div');
    host.id = 'notion-kit-drawio-modal';
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = MODAL_CSS;
    shadow.appendChild(styleEl);

    const bgLabel = cfg.background === 'white' ? '白底导出' : '自适应导出';
    const isDark = Boolean(dom && dom.isNotionDarkTheme && dom.isNotionDarkTheme());
    const backdrop = document.createElement('div');
    backdrop.className = 'nk-backdrop';
    backdrop.innerHTML = `
      <div class="nk-dialog${isDark ? ' is-dark' : ''}" role="dialog" aria-modal="true" aria-label="Draw.io 编辑器">
        <div class="nk-header">
          <div class="nk-title-group">
            <svg class="nk-crumb-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"><rect x="2" y="2.5" width="4.5" height="3.5" rx="0.8"/><rect x="9.5" y="10" width="4.5" height="3.5" rx="0.8"/><path d="M6.5 4.25h2a1.5 1.5 0 0 1 1.5 1.5v2.75" stroke-linecap="round"/><path d="M9.5 11.75h-2a1.5 1.5 0 0 1-1.5-1.5V6" stroke-linecap="round"/></svg>
            <span class="nk-brand">Draw.io</span>
            <span class="nk-slash">/</span>
            <span class="nk-filename"></span>
            <span class="nk-status">正在载入…</span>
          </div>
          <div class="nk-actions">
            <span class="nk-meta-hint"></span>
            <button type="button" class="nk-btn" data-action="save" disabled>保存</button>
            <button type="button" class="nk-btn nk-btn-primary" data-action="save-exit" disabled>保存并退出</button>
            <button type="button" class="nk-btn nk-btn-close" data-action="close" title="关闭 (Esc)">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
            </button>
          </div>
        </div>
        <div class="nk-error-banner"></div>
        <div class="nk-body">
          <iframe class="nk-iframe" allow="clipboard-read; clipboard-write"></iframe>
          <div class="nk-loading">
            <div class="nk-spinner"></div>
            <div>正在载入完整版 Draw.io…</div>
          </div>
        </div>
      </div>
    `;
    shadow.appendChild(backdrop);

    const filenameEl = backdrop.querySelector('.nk-filename');
    const statusEl = backdrop.querySelector('.nk-status');
    const hintEl = backdrop.querySelector('.nk-meta-hint');
    const errorBanner = backdrop.querySelector('.nk-error-banner');
    const saveBtn = backdrop.querySelector('[data-action="save"]');
    const saveExitBtn = backdrop.querySelector('[data-action="save-exit"]');
    const closeBtn = backdrop.querySelector('[data-action="close"]');
    const iframe = backdrop.querySelector('.nk-iframe');
    const loadingEl = backdrop.querySelector('.nk-loading');

    filenameEl.textContent = filename || 'diagram.drawio.svg';
    filenameEl.title = filename || 'diagram.drawio.svg';
    hintEl.textContent = bgLabel;

    let ready = false;
    let saving = false;
    let pendingExit = false;

    function setStatus(text, stateClass) {
      statusEl.textContent = text;
      statusEl.className = 'nk-status' + (stateClass ? ` ${stateClass}` : '');
    }

    function setError(message) {
      if (message) {
        errorBanner.textContent = message;
        errorBanner.classList.add('is-visible');
        setStatus('保存失败', 'is-error');
      } else {
        errorBanner.textContent = '';
        errorBanner.classList.remove('is-visible');
      }
    }

    function setButtonsEnabled(enabled) {
      saveBtn.disabled = !enabled;
      saveExitBtn.disabled = !enabled;
    }

    function postToEditor(payload) {
      if (iframe.contentWindow) {
        iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
      }
    }

    function triggerExport({ xml, exit }) {
      if (!ready || saving) return;
      saving = true;
      pendingExit = Boolean(exit);
      setError('');
      setButtonsEnabled(false);
      setStatus('正在导出并保存到 Notion…', 'is-saving');

      const exportMsg = {
        action: 'export',
        format: 'xmlsvg',
        spinKey: 'saving',
        border: cfg.border,
      };
      if (xml) {
        exportMsg.xml = xml;
      }
      if (cfg.background === 'white') {
        exportMsg.background = '#ffffff';
      }
      postToEditor(exportMsg);
    }

    async function handleExportedData(dataUri) {
      try {
        const decodedSvg = svgUtils.decodeSvgDataUri(dataUri);
        const normalizedSvg = svgUtils.normalizeSvgBackground(decodedSvg, cfg.background);
        const normalizedUri = svgUtils.encodeSvgDataUri(normalizedSvg);

        let dims = svgUtils.parseSvgDimensions(normalizedSvg);
        if (!dims) {
          const measured = await measureImageUri(normalizedUri);
          if (measured) {
            dims = {
              width: measured.width,
              height: measured.height,
              aspect: measured.height / measured.width,
            };
          }
        }
        const width = dims ? dims.width : 640;
        const height = dims ? dims.height : 360;

        await onSave({
          svgText: normalizedSvg,
          dataUri: normalizedUri,
          width,
          height,
        });

        saving = false;
        setButtonsEnabled(true);
        postToEditor({ action: 'spinner', show: false });
        postToEditor({ action: 'status', message: '已保存到 Notion', modified: false });
        setStatus('已保存到 Notion ✓', 'is-saved');

        if (pendingExit) {
          pendingExit = false;
          close();
        }
      } catch (err) {
        saving = false;
        pendingExit = false;
        setButtonsEnabled(true);
        postToEditor({ action: 'spinner', show: false });
        setError(`写回 Notion 失败：${err && err.message ? err.message : String(err)}`);
      }
    }

    function onMessage(evt) {
      if (!activeSession || evt.source !== iframe.contentWindow) {
        return;
      }
      if (typeof evt.data !== 'string' || !evt.data.startsWith('{')) {
        return;
      }

      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }

      switch (msg.event) {
        case 'configure':
          postToEditor({
            action: 'configure',
            config: {
              settingsName: 'notion-kit-drawio',
              defaultAdaptiveColors: cfg.background === 'adaptive' ? 'auto' : 'none',
              zoomWheel: false,
            },
          });
          break;

        case 'init':
          postToEditor({
            action: 'load',
            xml: svgUtils.extractMxfileFromSvg(svgSource),
            title: filename || 'diagram.drawio.svg',
            autosave: 0,
            fit: 1,
            center: true,
          });
          break;

        case 'load':
          ready = true;
          loadingEl.classList.add('is-hidden');
          setButtonsEnabled(true);
          setStatus('就绪 · Ctrl+S 保存', '');
          break;

        case 'save':
          triggerExport({ xml: msg.xml, exit: Boolean(msg.exit) });
          break;

        case 'export':
          if (msg.data) {
            handleExportedData(msg.data);
          } else {
            saving = false;
            setButtonsEnabled(true);
            setError('draw.io 未返回有效的 SVG 导出数据。');
          }
          break;

        case 'exit':
          if (!saving) {
            close();
          }
          break;

        default:
          break;
      }
    }

    function onKeyDown(evt) {
      if (evt.key === 'Escape' && !saving) {
        evt.preventDefault();
        evt.stopPropagation();
        close();
      }
    }

    saveBtn.addEventListener('click', () => triggerExport({ exit: false }));
    saveExitBtn.addEventListener('click', () => triggerExport({ exit: true }));
    closeBtn.addEventListener('click', () => {
      if (!saving) close();
    });

    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKeyDown, true);

    activeSession = {
      host,
      prevBodyOverflow,
      onMessage,
      onKeyDown,
      onClose,
    };

    document.body.appendChild(host);
    iframe.src = editorUrl;
  }

  root.NotionKitDrawioModal = {
    open,
    close,
    isOpen,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
