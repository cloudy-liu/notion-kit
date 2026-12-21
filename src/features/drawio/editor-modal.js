/**
 * Full-featured diagrams.net modal editor hosted inside an isolated Shadow DOM overlay.
 * Uses the standard draw.io Embed JSON protocol (embed=1&proto=json&ui=kennedy).
 *
 * Performance architecture:
 * - Background prewarming: optionally boots a hidden, full-size iframe while Notion is idle.
 * - Dormant keep-alive: closing the modal hides (visibility:hidden + inert, never display:none)
 *   the initialized iframe so subsequent opens swap XML via action:'load' in <200ms.
 * - Parallel open: modal appears immediately and loads the Draw.io engine concurrently with
 *   fetching the Notion SVG source.
 * - Resilient UX: staged loading feedback, timeout notice with reload button, and error handling.
 */
(function initEditorModal(root) {
  'use strict';

  const dom = root.NotionKitDom;
  const svgUtils = root.NotionKitDrawioSvg;

  const DRAWIO_ORIGIN = 'https://embed.diagrams.net';
  const FG_LOAD_TIMEOUT_MS = 15000;
  const BG_PREWARM_TIMEOUT_MS = 30000;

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
      opacity: 1;
      visibility: visible;
      transition: opacity 130ms ease-out;
    }
    .nk-backdrop.is-dormant {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      z-index: -1;
      transition: none;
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
    .nk-btn-subtle {
      border: 1px solid var(--line);
      background: var(--bg);
      color: var(--ink);
      font-size: 12.5px;
      height: 30px;
      padding: 0 12px;
    }
    .nk-btn-subtle:hover:not(:disabled) {
      background: var(--hover);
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
      padding: 24px;
      background: var(--bg);
      color: var(--ink-2);
      font-size: 13px;
      text-align: center;
      pointer-events: auto;
      transition: opacity 150ms ease;
    }
    .nk-loading.is-hidden {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }
    .nk-spinner {
      width: 20px;
      height: 20px;
      border: 2px solid var(--line);
      border-top-color: var(--ink-2);
      border-radius: 50%;
      animation: nkSpin 750ms linear infinite;
    }
    .nk-spinner.is-hidden {
      display: none;
    }
    .nk-loading-sub {
      max-width: 420px;
      font-size: 12px;
      line-height: 1.5;
      color: var(--ink-3);
      display: none;
    }
    .nk-loading-sub.is-visible {
      display: block;
    }
    .nk-loading-actions {
      margin-top: 4px;
      display: none;
      align-items: center;
      gap: 8px;
    }
    .nk-loading-actions.is-visible {
      display: flex;
    }
    @keyframes nkSpin {
      to { transform: rotate(360deg); }
    }
  `;

  let warmFrame = null;
  let activeSession = null;
  let latestSettings = null;
  let sessionSeq = 0;

  function ensurePreconnect() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.head.querySelector('link[data-nk-drawio-preconnect="1"]')) return;

    const preconnect = document.createElement('link');
    preconnect.rel = 'preconnect';
    preconnect.href = DRAWIO_ORIGIN;
    preconnect.crossOrigin = 'anonymous';
    preconnect.setAttribute('data-nk-drawio-preconnect', '1');
    document.head.appendChild(preconnect);

    const dnsPrefetch = document.createElement('link');
    dnsPrefetch.rel = 'dns-prefetch';
    dnsPrefetch.href = DRAWIO_ORIGIN;
    dnsPrefetch.setAttribute('data-nk-drawio-preconnect', '1');
    document.head.appendChild(dnsPrefetch);
  }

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

  function getWarmState() {
    return warmFrame ? warmFrame.engineState : 'none';
  }

  function postToFrame(frame, payload) {
    if (frame && frame.iframe && frame.iframe.contentWindow) {
      frame.iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
    }
  }

  function setStatus(frame, text, stateClass) {
    if (!frame) return;
    frame.statusEl.textContent = text;
    frame.statusEl.className = 'nk-status' + (stateClass ? ` ${stateClass}` : '');
  }

  function setError(frame, message, statusText) {
    if (!frame) return;
    if (message) {
      frame.errorBanner.textContent = message;
      frame.errorBanner.classList.add('is-visible');
      if (statusText) {
        setStatus(frame, statusText, 'is-error');
      }
    } else {
      frame.errorBanner.textContent = '';
      frame.errorBanner.classList.remove('is-visible');
    }
  }

  function setButtonsEnabled(frame, enabled) {
    if (!frame) return;
    frame.saveBtn.disabled = !enabled;
    frame.saveExitBtn.disabled = !enabled;
  }

  function setLoadingOverlay(frame, { visible, text, subText, showSpinner = true, showRetry = false }) {
    if (!frame) return;
    if (!visible) {
      frame.loadingEl.classList.add('is-hidden');
      return;
    }
    frame.loadingEl.classList.remove('is-hidden');
    if (typeof text === 'string') {
      frame.loadingTextEl.textContent = text;
    }
    frame.spinnerEl.classList.toggle('is-hidden', !showSpinner);
    if (subText) {
      frame.loadingSubEl.textContent = subText;
      frame.loadingSubEl.classList.add('is-visible');
    } else {
      frame.loadingSubEl.textContent = '';
      frame.loadingSubEl.classList.remove('is-visible');
    }
    frame.loadingActionsEl.classList.toggle('is-visible', Boolean(showRetry));
  }

  function clearBgTimeout(frame) {
    if (frame && frame.bgTimeoutId) {
      clearTimeout(frame.bgTimeoutId);
      frame.bgTimeoutId = null;
    }
  }

  function clearFgTimeout(session) {
    if (session && session.fgTimeoutId) {
      clearTimeout(session.fgTimeoutId);
      session.fgTimeoutId = null;
    }
  }

  function destroyWarm() {
    if (!warmFrame) return;
    const frame = warmFrame;
    warmFrame = null;
    clearBgTimeout(frame);
    if (typeof window !== 'undefined' && frame.onMessage) {
      window.removeEventListener('message', frame.onMessage);
    }
    if (frame.host && frame.host.parentNode) {
      frame.host.parentNode.removeChild(frame.host);
    }
  }

  function armFgTimeout(session) {
    clearFgTimeout(session);
    session.fgTimeoutId = setTimeout(() => {
      if (!activeSession || activeSession.id !== session.id || session.ready || !warmFrame) {
        return;
      }
      setStatus(warmFrame, '连接较慢', '');
      setLoadingOverlay(warmFrame, {
        visible: true,
        text: warmFrame.loadingTextEl.textContent || '正在载入完整版 Draw.io…',
        subText: '加载耗时较长（可能是访问 embed.diagrams.net 网络波动），你可以继续等待或点击重新加载。',
        showSpinner: true,
        showRetry: true,
      });
    }, FG_LOAD_TIMEOUT_MS);
  }

  function syncForegroundProgress() {
    if (!activeSession || !warmFrame || activeSession.ready) return;
    const state = warmFrame.engineState;
    if (state === 'booting') {
      setStatus(warmFrame, '正在连接…', '');
      setLoadingOverlay(warmFrame, {
        visible: true,
        text: '正在连接 Draw.io…',
        showSpinner: true,
        showRetry: false,
      });
    } else if (state === 'configured') {
      setStatus(warmFrame, '正在初始化…', '');
      setLoadingOverlay(warmFrame, {
        visible: true,
        text: '正在初始化 Draw.io 界面…',
        showSpinner: true,
        showRetry: false,
      });
    } else if (state === 'ready') {
      if (activeSession.svgSource === null) {
        setStatus(warmFrame, '正在读取图表…', '');
        setLoadingOverlay(warmFrame, {
          visible: true,
          text: '正在读取 Notion 图表数据…',
          showSpinner: true,
          showRetry: false,
        });
      } else {
        setStatus(warmFrame, '正在载入图表…', '');
        setLoadingOverlay(warmFrame, {
          visible: true,
          text: '正在载入图表…',
          showSpinner: true,
          showRetry: false,
        });
      }
    }
  }

  function maybeSendLoad() {
    if (!activeSession || !warmFrame) return;
    if (warmFrame.engineState !== 'ready') return;
    if (activeSession.svgSource === null || activeSession.loadSent) return;

    activeSession.loadSent = true;
    warmFrame.sentLoads += 1;
    activeSession.targetLoadSeq = warmFrame.sentLoads;

    syncForegroundProgress();
    postToFrame(warmFrame, {
      action: 'load',
      xml: svgUtils.extractMxfileFromSvg(activeSession.svgSource),
      title: activeSession.filename || 'diagram.drawio.svg',
      autosave: 0,
      fit: 1,
      center: true,
    });
  }

  function triggerExport({ xml, exit }) {
    if (!activeSession || !warmFrame || !activeSession.ready || activeSession.saving) return;
    const cfg = activeSession.settings;
    activeSession.saving = true;
    activeSession.pendingExit = Boolean(exit);
    setError(warmFrame, '');
    setButtonsEnabled(warmFrame, false);
    setStatus(warmFrame, '正在导出并保存到 Notion…', 'is-saving');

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
    postToFrame(warmFrame, exportMsg);
  }

  async function handleExportedData(session, dataUri) {
    const frame = warmFrame;
    try {
      const cfg = session.settings;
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

      await session.onSave({
        svgText: normalizedSvg,
        dataUri: normalizedUri,
        width,
        height,
      });

      if (!activeSession || activeSession.id !== session.id) return;

      session.saving = false;
      setButtonsEnabled(frame, true);
      postToFrame(frame, { action: 'spinner', show: false });
      postToFrame(frame, { action: 'status', message: '已保存到 Notion', modified: false });
      setStatus(frame, '已保存到 Notion ✓', 'is-saved');

      if (session.pendingExit) {
        session.pendingExit = false;
        close();
      }
    } catch (err) {
      if (!activeSession || activeSession.id !== session.id) return;
      session.saving = false;
      session.pendingExit = false;
      setButtonsEnabled(frame, true);
      postToFrame(frame, { action: 'spinner', show: false });
      setError(
        frame,
        `写回 Notion 失败：${err && err.message ? err.message : String(err)}`,
        '保存失败'
      );
    }
  }

  function showFrameForSession(frame, session) {
    const cfg = session.settings;
    const isDark = Boolean(dom && dom.isNotionDarkTheme && dom.isNotionDarkTheme());
    frame.dialogEl.classList.toggle('is-dark', isDark);

    const displayName = session.filename || 'diagram.drawio.svg';
    frame.filenameEl.textContent = displayName;
    frame.filenameEl.title = displayName;
    frame.hintEl.textContent = cfg.background === 'white' ? '白底导出' : '自适应导出';

    setError(frame, '');
    setButtonsEnabled(frame, false);
    frame.backdrop.classList.remove('is-dormant');
    frame.host.setAttribute('aria-hidden', 'false');
    if ('inert' in frame.host) {
      frame.host.inert = false;
    }
    clearBgTimeout(frame);
  }

  function hideFrameDormant(frame) {
    if (!frame) return;
    postToFrame(frame, { action: 'spinner', show: false });
    postToFrame(frame, { action: 'status', message: '', modified: false });
    setError(frame, '');
    setButtonsEnabled(frame, false);
    // Re-arm the loading veil so the previous diagram never flashes briefly on next open
    setLoadingOverlay(frame, {
      visible: true,
      text: '正在载入图表…',
      showSpinner: true,
      showRetry: false,
    });
    frame.backdrop.classList.add('is-dormant');
    frame.host.setAttribute('aria-hidden', 'true');
    if ('inert' in frame.host) {
      frame.host.inert = true;
    }
    if (frame.engineState !== 'ready') {
      clearBgTimeout(frame);
      frame.bgTimeoutId = setTimeout(() => {
        if (warmFrame === frame && !activeSession && frame.engineState !== 'ready') {
          destroyWarm();
        }
      }, BG_PREWARM_TIMEOUT_MS);
    }
  }

  function reloadActiveEditor() {
    if (!activeSession || activeSession.saving) return;
    const session = activeSession;
    session.ready = false;
    session.loadSent = false;
    session.targetLoadSeq = 0;

    destroyWarm();
    const frame = createWarmFrame(session.settings, { background: false });
    showFrameForSession(frame, session);
    syncForegroundProgress();
    armFgTimeout(session);
  }

  function createWarmFrame(settings, { background = true } = {}) {
    ensurePreconnect();

    const cfg = svgUtils.normalizeDrawioConfig(settings);
    const instanceKey = svgUtils.getEditorInstanceKey(cfg);
    const editorUrl = svgUtils.buildEditorUrl(cfg);
    const isDark = Boolean(dom && dom.isNotionDarkTheme && dom.isNotionDarkTheme());

    const host = document.createElement('div');
    host.id = 'notion-kit-drawio-modal';
    host.setAttribute('aria-hidden', 'true');
    if ('inert' in host) {
      host.inert = true;
    }
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = MODAL_CSS;
    shadow.appendChild(styleEl);

    const backdrop = document.createElement('div');
    backdrop.className = 'nk-backdrop is-dormant';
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
            <div class="nk-loading-text">正在连接 Draw.io…</div>
            <div class="nk-loading-sub"></div>
            <div class="nk-loading-actions">
              <button type="button" class="nk-btn nk-btn-subtle" data-action="retry">重新加载</button>
            </div>
          </div>
        </div>
      </div>
    `;
    shadow.appendChild(backdrop);

    const frame = {
      host,
      backdrop,
      dialogEl: backdrop.querySelector('.nk-dialog'),
      filenameEl: backdrop.querySelector('.nk-filename'),
      statusEl: backdrop.querySelector('.nk-status'),
      hintEl: backdrop.querySelector('.nk-meta-hint'),
      errorBanner: backdrop.querySelector('.nk-error-banner'),
      saveBtn: backdrop.querySelector('[data-action="save"]'),
      saveExitBtn: backdrop.querySelector('[data-action="save-exit"]'),
      closeBtn: backdrop.querySelector('[data-action="close"]'),
      retryBtn: backdrop.querySelector('[data-action="retry"]'),
      iframe: backdrop.querySelector('.nk-iframe'),
      loadingEl: backdrop.querySelector('.nk-loading'),
      spinnerEl: backdrop.querySelector('.nk-spinner'),
      loadingTextEl: backdrop.querySelector('.nk-loading-text'),
      loadingSubEl: backdrop.querySelector('.nk-loading-sub'),
      loadingActionsEl: backdrop.querySelector('.nk-loading-actions'),
      instanceKey,
      editorUrl,
      cfg,
      engineState: 'booting',
      sentLoads: 0,
      ackedLoads: 0,
      bgTimeoutId: null,
      onMessage: null,
    };

    frame.saveBtn.addEventListener('click', () => triggerExport({ exit: false }));
    frame.saveExitBtn.addEventListener('click', () => triggerExport({ exit: true }));
    frame.closeBtn.addEventListener('click', () => {
      if (activeSession && !activeSession.saving) {
        close();
      }
    });
    frame.retryBtn.addEventListener('click', () => reloadActiveEditor());

    frame.onMessage = function onMessage(evt) {
      if (warmFrame !== frame || evt.source !== frame.iframe.contentWindow) {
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
          frame.engineState = 'configured';
          postToFrame(frame, {
            action: 'configure',
            config: {
              settingsName: 'notion-kit-drawio',
              defaultAdaptiveColors: frame.cfg.background === 'adaptive' ? 'auto' : 'none',
              zoomWheel: false,
            },
          });
          if (activeSession) {
            syncForegroundProgress();
          }
          break;

        case 'init':
          frame.engineState = 'ready';
          clearBgTimeout(frame);
          if (activeSession) {
            syncForegroundProgress();
            maybeSendLoad();
          }
          break;

        case 'load':
          frame.ackedLoads += 1;
          if (!activeSession || frame.ackedLoads !== activeSession.targetLoadSeq) {
            break;
          }
          clearFgTimeout(activeSession);
          if (msg.error) {
            setError(frame, `图表加载失败：${msg.error}`, '加载失败');
            setLoadingOverlay(frame, {
              visible: true,
              text: 'Draw.io 无法解析该图表',
              subText: String(msg.error),
              showSpinner: false,
              showRetry: true,
            });
            break;
          }
          activeSession.ready = true;
          setLoadingOverlay(frame, { visible: false });
          setButtonsEnabled(frame, true);
          setStatus(frame, '就绪 · Ctrl+S 保存', '');
          break;

        case 'save':
          if (activeSession) {
            triggerExport({ xml: msg.xml, exit: Boolean(msg.exit) });
          }
          break;

        case 'export':
          if (!activeSession) break;
          if (msg.data) {
            handleExportedData(activeSession, msg.data);
          } else {
            activeSession.saving = false;
            setButtonsEnabled(frame, true);
            setError(frame, 'draw.io 未返回有效的 SVG 导出数据。', '保存失败');
          }
          break;

        case 'error':
          if (!activeSession) {
            frame.engineState = 'error';
            destroyWarm();
            break;
          }
          if (activeSession.saving) {
            activeSession.saving = false;
            activeSession.pendingExit = false;
            setButtonsEnabled(frame, true);
            setError(frame, `Draw.io 报错：${msg.message || '未知错误'}`, '保存失败');
          } else if (!activeSession.ready) {
            clearFgTimeout(activeSession);
            frame.engineState = 'error';
            setError(frame, `Draw.io 加载异常：${msg.message || '未知错误'}`, '加载失败');
            setLoadingOverlay(frame, {
              visible: true,
              text: 'Draw.io 加载失败',
              subText: msg.message || '请检查网络连接后点击重新加载。',
              showSpinner: false,
              showRetry: true,
            });
          }
          break;

        case 'exit':
          if (activeSession && !activeSession.saving) {
            close();
          }
          break;

        default:
          break;
      }
    };

    window.addEventListener('message', frame.onMessage);
    document.body.appendChild(host);
    warmFrame = frame;

    if (background) {
      frame.bgTimeoutId = setTimeout(() => {
        if (warmFrame === frame && !activeSession && frame.engineState !== 'ready') {
          destroyWarm();
        }
      }, BG_PREWARM_TIMEOUT_MS);
    }

    frame.iframe.src = editorUrl;
    return frame;
  }

  function prewarm(settings) {
    if (typeof document === 'undefined' || !document.body) return false;
    const cfg = svgUtils.normalizeDrawioConfig(settings);
    latestSettings = cfg;
    if (!cfg.enabled || !cfg.preload) return false;

    const nextKey = svgUtils.getEditorInstanceKey(cfg);
    if (warmFrame && warmFrame.instanceKey === nextKey && warmFrame.engineState !== 'error') {
      return false;
    }
    if (activeSession) {
      return false;
    }

    destroyWarm();
    createWarmFrame(cfg, { background: true });
    return true;
  }

  function syncSettings(settings) {
    const cfg = svgUtils.normalizeDrawioConfig(settings);
    latestSettings = cfg;
    if (activeSession) {
      activeSession.settings = cfg;
      if (warmFrame) {
        warmFrame.hintEl.textContent = cfg.background === 'white' ? '白底导出' : '自适应导出';
      }
      return;
    }

    if (!cfg.enabled || !cfg.preload) {
      destroyWarm();
      return;
    }

    if (warmFrame) {
      const nextKey = svgUtils.getEditorInstanceKey(cfg);
      if (warmFrame.instanceKey !== nextKey || warmFrame.engineState === 'error') {
        destroyWarm();
        createWarmFrame(cfg, { background: true });
      }
    }
  }

  function close() {
    if (!activeSession) return;
    const session = activeSession;
    activeSession = null;

    clearFgTimeout(session);
    window.removeEventListener('keydown', session.onKeyDown, true);
    document.body.style.overflow = session.prevBodyOverflow;

    const effectiveCfg = latestSettings || session.settings;
    const desiredKey = svgUtils.getEditorInstanceKey(effectiveCfg);
    const canKeepWarm = Boolean(
      effectiveCfg.enabled &&
      effectiveCfg.preload &&
      warmFrame &&
      warmFrame.engineState !== 'error' &&
      warmFrame.instanceKey === desiredKey
    );

    if (canKeepWarm) {
      hideFrameDormant(warmFrame);
    } else {
      destroyWarm();
      if (effectiveCfg.enabled && effectiveCfg.preload) {
        createWarmFrame(effectiveCfg, { background: true });
      }
    }

    if (typeof session.onClose === 'function') {
      session.onClose();
    }
  }

  function open({ filename, svgSource, svgSourcePromise, settings, onSave, onClose }) {
    if (activeSession) return;

    const cfg = svgUtils.normalizeDrawioConfig(settings);
    latestSettings = cfg;
    const desiredKey = svgUtils.getEditorInstanceKey(cfg);

    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let frame = warmFrame;
    if (!frame || frame.instanceKey !== desiredKey || frame.engineState === 'error') {
      destroyWarm();
      frame = createWarmFrame(cfg, { background: false });
    }

    function onKeyDown(evt) {
      if (evt.key === 'Escape' && activeSession && !activeSession.saving) {
        evt.preventDefault();
        evt.stopPropagation();
        close();
      }
    }

    const session = {
      id: ++sessionSeq,
      filename: filename || 'diagram.drawio.svg',
      settings: cfg,
      svgSource: typeof svgSource === 'string' ? svgSource : null,
      loadSent: false,
      targetLoadSeq: 0,
      ready: false,
      saving: false,
      pendingExit: false,
      prevBodyOverflow,
      fgTimeoutId: null,
      onSave,
      onClose,
      onKeyDown,
    };

    activeSession = session;
    window.addEventListener('keydown', onKeyDown, true);

    showFrameForSession(frame, session);
    syncForegroundProgress();
    armFgTimeout(session);

    if (session.svgSource !== null) {
      maybeSendLoad();
    } else if (svgSourcePromise && typeof svgSourcePromise.then === 'function') {
      Promise.resolve(svgSourcePromise)
        .then((result) => {
          if (!activeSession || activeSession.id !== session.id) return;
          const resolvedSvg = typeof result === 'string' ? result : result && result.svgSource;
          const resolvedName =
            result && typeof result === 'object' && result.filename ? result.filename : null;
          if (!resolvedSvg) {
            throw new Error('未能读取到有效的 SVG 图表内容。');
          }
          if (resolvedName) {
            session.filename = resolvedName;
            if (warmFrame) {
              warmFrame.filenameEl.textContent = resolvedName;
              warmFrame.filenameEl.title = resolvedName;
            }
          }
          session.svgSource = resolvedSvg;
          syncForegroundProgress();
          maybeSendLoad();
        })
        .catch((err) => {
          if (!activeSession || activeSession.id !== session.id) return;
          clearFgTimeout(session);
          const msg = err && err.message ? err.message : String(err);
          setError(warmFrame, `无法读取该图表源文件：${msg}`, '读取失败');
          setLoadingOverlay(warmFrame, {
            visible: true,
            text: '无法读取图表源文件',
            subText: msg,
            showSpinner: false,
            showRetry: false,
          });
        });
    }
  }

  const api = {
    preconnect: ensurePreconnect,
    prewarm,
    syncSettings,
    destroyWarm,
    getWarmState,
    open,
    close,
    isOpen,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitDrawioModal = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
