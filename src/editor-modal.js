/**
 * Full-featured diagrams.net modal editor hosted inside an isolated Shadow DOM overlay.
 * Uses the standard draw.io Embed JSON protocol (embed=1&proto=json&ui=kennedy&saveAndExit=1).
 */
(function initEditorModal(root) {
  'use strict';

  const svgUtils = root.NotionDrawioStudioSvg;

  const MODAL_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * {
      box-sizing: border-box;
    }
    .nds-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483640;
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      animation: ndsFadeIn 140ms ease-out;
    }
    @keyframes ndsFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .nds-dialog {
      width: min(96vw, 1920px);
      height: 94vh;
      background: #ffffff;
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(15, 23, 42, 0.12);
    }
    .nds-header {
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
    .nds-title-group {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .nds-brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: #ea6a1f;
      flex-shrink: 0;
    }
    .nds-brand {
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
      white-space: nowrap;
    }
    .nds-filename {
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
    .nds-status {
      font-size: 12px;
      color: #64748b;
      white-space: nowrap;
    }
    .nds-status.is-saving {
      color: #d97706;
      font-weight: 500;
    }
    .nds-status.is-saved {
      color: #15803d;
      font-weight: 500;
    }
    .nds-status.is-error {
      color: #dc2626;
      font-weight: 500;
    }
    .nds-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .nds-chip {
      font-size: 11px;
      color: #475569;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 3px 8px;
      white-space: nowrap;
    }
    .nds-btn {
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
    .nds-btn:hover:not(:disabled) {
      background: #f1f5f9;
      border-color: #94a3b8;
    }
    .nds-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .nds-btn-primary {
      background: #ea6a1f;
      border-color: #ea6a1f;
      color: #ffffff;
    }
    .nds-btn-primary:hover:not(:disabled) {
      background: #d45a13;
      border-color: #d45a13;
    }
    .nds-btn-close {
      padding: 5px 9px;
      color: #475569;
    }
    .nds-error-banner {
      display: none;
      padding: 8px 14px;
      background: #fef2f2;
      border-bottom: 1px solid #fecaca;
      color: #991b1b;
      font-size: 12px;
      line-height: 1.4;
    }
    .nds-error-banner.is-visible {
      display: block;
    }
    .nds-body {
      position: relative;
      flex: 1;
      min-height: 0;
      background: #ffffff;
    }
    .nds-iframe {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
      background: #ffffff;
    }
    .nds-loading {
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
    .nds-loading.is-hidden {
      opacity: 0;
      visibility: hidden;
    }
    .nds-spinner {
      width: 24px;
      height: 24px;
      border: 2.5px solid #e2e8f0;
      border-top-color: #ea6a1f;
      border-radius: 50%;
      animation: ndsSpin 750ms linear infinite;
    }
    @keyframes ndsSpin {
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

  /**
   * Open the full diagrams.net modal editor for a given SVG source.
   */
  function open({ filename, svgSource, settings, onSave, onClose }) {
    if (activeSession) {
      return;
    }

    const cfg = svgUtils.normalizeSettings(settings);
    const editorUrl = svgUtils.buildEditorUrl(cfg);
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const host = document.createElement('div');
    host.id = 'notion-drawio-studio-modal';
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = MODAL_CSS;
    shadow.appendChild(styleEl);

    const bgLabel = cfg.background === 'white' ? '导出: 纯白底' : '导出: 自适应亮/暗';
    const backdrop = document.createElement('div');
    backdrop.className = 'nds-backdrop';
    backdrop.innerHTML = `
      <div class="nds-dialog" role="dialog" aria-modal="true" aria-label="Notion Draw.io Studio">
        <div class="nds-header">
          <div class="nds-title-group">
            <span class="nds-brand-dot"></span>
            <span class="nds-brand">Notion Draw.io Studio</span>
            <span class="nds-filename"></span>
            <span class="nds-status">正在加载完整编辑器…</span>
          </div>
          <div class="nds-actions">
            <span class="nds-chip"></span>
            <button type="button" class="nds-btn" data-action="save" disabled>保存</button>
            <button type="button" class="nds-btn nds-btn-primary" data-action="save-exit" disabled>保存并退出</button>
            <button type="button" class="nds-btn nds-btn-close" data-action="close" title="关闭 (Esc)">✕</button>
          </div>
        </div>
        <div class="nds-error-banner"></div>
        <div class="nds-body">
          <iframe class="nds-iframe" allow="clipboard-read; clipboard-write"></iframe>
          <div class="nds-loading">
            <div class="nds-spinner"></div>
            <div>正在载入完整版 draw.io 编辑器…</div>
          </div>
        </div>
      </div>
    `;
    shadow.appendChild(backdrop);

    const filenameEl = backdrop.querySelector('.nds-filename');
    const statusEl = backdrop.querySelector('.nds-status');
    const chipEl = backdrop.querySelector('.nds-chip');
    const errorBanner = backdrop.querySelector('.nds-error-banner');
    const saveBtn = backdrop.querySelector('[data-action="save"]');
    const saveExitBtn = backdrop.querySelector('[data-action="save-exit"]');
    const closeBtn = backdrop.querySelector('[data-action="close"]');
    const iframe = backdrop.querySelector('.nds-iframe');
    const loadingEl = backdrop.querySelector('.nds-loading');

    filenameEl.textContent = filename || 'diagram.drawio.svg';
    filenameEl.title = filename || 'diagram.drawio.svg';
    chipEl.textContent = bgLabel;

    let ready = false;
    let saving = false;
    let pendingExit = false;

    function setStatus(text, stateClass) {
      statusEl.textContent = text;
      statusEl.className = 'nds-status' + (stateClass ? ` ${stateClass}` : '');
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
              settingsName: 'notion-drawio-studio',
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

  root.NotionDrawioStudioModal = {
    open,
    close,
    isOpen,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
