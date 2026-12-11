/**
 * Full-featured diagrams.net modal editor hosted inside an isolated Shadow DOM overlay.
 * Uses the standard draw.io Embed JSON protocol (embed=1&proto=json&ui=kennedy).
 */
(function initEditorModal(root) {
  'use strict';

  const svgUtils = root.NotionKitDrawioSvg;

  const MODAL_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * {
      box-sizing: border-box;
    }
    .nk-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483640;
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      animation: nkFadeIn 140ms ease-out;
    }
    @keyframes nkFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .nk-dialog {
      width: min(96vw, 1920px);
      height: 94vh;
      background: #ffffff;
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(15, 23, 42, 0.12);
    }
    .nk-header {
      height: 44px;
      min-height: 44px;
      padding: 0 14px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      user-select: none;
    }
    .nk-title-group {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .nk-brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: #2383e2;
      flex-shrink: 0;
    }
    .nk-brand {
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
      white-space: nowrap;
    }
    .nk-filename {
      font-size: 12px;
      color: #475569;
      background: #e2e8f0;
      padding: 2px 8px;
      border-radius: 999px;
      max-width: 320px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nk-status {
      font-size: 12px;
      color: #64748b;
      white-space: nowrap;
    }
    .nk-status.is-saving {
      color: #d97706;
      font-weight: 500;
    }
    .nk-status.is-saved {
      color: #15803d;
      font-weight: 500;
    }
    .nk-status.is-error {
      color: #dc2626;
      font-weight: 500;
    }
    .nk-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .nk-chip {
      font-size: 11px;
      color: #475569;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 3px 8px;
      white-space: nowrap;
    }
    .nk-btn {
      appearance: none;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #1e293b;
      font-size: 12px;
      font-weight: 500;
      padding: 5px 12px;
      border-radius: 6px;
      cursor: pointer;
      transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease;
    }
    .nk-btn:hover:not(:disabled) {
      background: #f1f5f9;
      border-color: #94a3b8;
    }
    .nk-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .nk-btn-primary {
      background: #2383e2;
      border-color: #2383e2;
      color: #ffffff;
    }
    .nk-btn-primary:hover:not(:disabled) {
      background: #1b6ec2;
      border-color: #1b6ec2;
    }
    .nk-btn-close {
      padding: 5px 9px;
      color: #475569;
    }
    .nk-error-banner {
      display: none;
      padding: 8px 14px;
      background: #fef2f2;
      border-bottom: 1px solid #fecaca;
      color: #991b1b;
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
      background: rgba(255, 255, 255, 0.92);
      color: #334155;
      font-size: 13px;
      pointer-events: none;
      transition: opacity 160ms ease;
    }
    .nk-loading.is-hidden {
      opacity: 0;
      visibility: hidden;
    }
    .nk-spinner {
      width: 24px;
      height: 24px;
      border: 2.5px solid #e2e8f0;
      border-top-color: #2383e2;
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

    const bgLabel = cfg.background === 'white' ? '导出: 纯白底' : '导出: 自适应亮/暗';
    const backdrop = document.createElement('div');
    backdrop.className = 'nk-backdrop';
    backdrop.innerHTML = `
      <div class="nk-dialog" role="dialog" aria-modal="true" aria-label="NotionKit Draw.io Editor">
        <div class="nk-header">
          <div class="nk-title-group">
            <span class="nk-brand-dot"></span>
            <span class="nk-brand">NotionKit · Draw.io</span>
            <span class="nk-filename"></span>
            <span class="nk-status">正在加载完整编辑器…</span>
          </div>
          <div class="nk-actions">
            <span class="nk-chip"></span>
            <button type="button" class="nk-btn" data-action="save" disabled>保存</button>
            <button type="button" class="nk-btn nk-btn-primary" data-action="save-exit" disabled>保存并退出</button>
            <button type="button" class="nk-btn nk-btn-close" data-action="close" title="关闭 (Esc)">✕</button>
          </div>
        </div>
        <div class="nk-error-banner"></div>
        <div class="nk-body">
          <iframe class="nk-iframe" allow="clipboard-read; clipboard-write"></iframe>
          <div class="nk-loading">
            <div class="nk-spinner"></div>
            <div>正在载入完整版 draw.io 编辑器…</div>
          </div>
        </div>
      </div>
    `;
    shadow.appendChild(backdrop);

    const filenameEl = backdrop.querySelector('.nk-filename');
    const statusEl = backdrop.querySelector('.nk-status');
    const chipEl = backdrop.querySelector('.nk-chip');
    const errorBanner = backdrop.querySelector('.nk-error-banner');
    const saveBtn = backdrop.querySelector('[data-action="save"]');
    const saveExitBtn = backdrop.querySelector('[data-action="save-exit"]');
    const closeBtn = backdrop.querySelector('[data-action="close"]');
    const iframe = backdrop.querySelector('.nk-iframe');
    const loadingEl = backdrop.querySelector('.nk-loading');

    filenameEl.textContent = filename || 'diagram.drawio.svg';
    filenameEl.title = filename || 'diagram.drawio.svg';
    chipEl.textContent = bgLabel;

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
