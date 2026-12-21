/**
 * NotionKit Popup Controller — 100% Native Notion popover interactions
 */
(function initPopup() {
  'use strict';

  const settingsLib = globalThis.NotionKitSettings;
  const svgUtils = globalThis.NotionKitDrawioSvg;

  const manifest = globalThis.chrome?.runtime?.getManifest?.();
  if (manifest) {
    document.getElementById('extensionLabel').textContent = `${manifest.name} v${manifest.version}`;
  }

  const statusText = document.getElementById('statusText');
  const insertBtn = document.getElementById('insertBtn');
  const toggleOutlineBtn = document.getElementById('toggleOutlineBtn');
  const feedback = document.getElementById('feedback');

  // Page Width controls
  const pwTiles = document.getElementById('pwTiles');
  const tileBtns = Array.from(pwTiles.querySelectorAll('.nk-tile'));
  const pwStepperRow = document.getElementById('pwStepperRow');
  const pwDec = document.getElementById('pwDec');
  const pwInc = document.getElementById('pwInc');
  const pwValue = document.getElementById('pwValue');
  const pwEnabled = document.getElementById('pwEnabled');

  // Core toggles
  const outlineEnabled = document.getElementById('outlineEnabled');
  const outlineHideNative = document.getElementById('outlineHideNative');
  const imageViewerEnabled = document.getElementById('imageViewerEnabled');
  const drawioEnabled = document.getElementById('drawioEnabled');
  const drawioPreload = document.getElementById('drawioPreload');
  const rowHideNative = document.getElementById('rowHideNative');
  const rowOutlineLevel = document.getElementById('rowOutlineLevel');
  const rowOutlineWidth = document.getElementById('rowOutlineWidth');
  const rowDrawioUi = document.getElementById('rowDrawioUi');
  const rowDrawioBg = document.getElementById('rowDrawioBg');
  const rowDrawioLang = document.getElementById('rowDrawioLang');
  const rowDrawioPreload = document.getElementById('rowDrawioPreload');
  const dragLink = document.getElementById('dragTemplateLink');

  // Collapsible More Settings
  const moreToggleBtn = document.getElementById('moreToggleBtn');
  const moreGroup = document.getElementById('moreGroup');

  // Custom Notion popover picker
  const pickerBackdrop = document.getElementById('pickerBackdrop');
  const pickerMenu = document.getElementById('pickerMenu');
  const pickerRows = Array.from(document.querySelectorAll('.nk-picker-row'));

  const PICKER_DEFS = {
    bodyFont: {
      options: [
        { value: 'notion', label: '默认' },
        { value: 'github', label: 'GitHub (Segoe + 思源)' },
        { value: 'noto', label: '思源黑体 (Noto Sans)' },
        { value: 'yahei', label: '微软雅黑 UI' },
      ],
      get: (cfg) => cfg.typography.bodyFont,
      set: (cfg, val) => ({ ...cfg, typography: { ...cfg.typography, bodyFont: val } }),
    },
    codeFont: {
      options: [
        { value: 'notion', label: '默认' },
        { value: 'github', label: 'GitHub 原生' },
        { value: 'cascadia-mono', label: 'Cascadia Mono' },
        { value: 'cascadia-code', label: 'Cascadia Code (连字)' },
        { value: 'source-code-pro', label: 'Source Code Pro' },
        { value: 'hack', label: 'Hack' },
        { value: 'consolas', label: 'Consolas' },
      ],
      get: (cfg) => cfg.typography.codeFont,
      set: (cfg, val) => ({ ...cfg, typography: { ...cfg.typography, codeFont: val } }),
    },
    codeSize: {
      options: [
        { value: '0', label: '默认' },
        { value: '12', label: '12px' },
        { value: '13', label: '13px' },
        { value: '14', label: '14px' },
        { value: '15', label: '15px' },
        { value: '16', label: '16px' },
      ],
      get: (cfg) => String([0, 12, 13, 14, 15, 16].includes(cfg.typography.codeSize) ? cfg.typography.codeSize : 0),
      set: (cfg, val) => ({ ...cfg, typography: { ...cfg.typography, codeSize: Number(val) } }),
    },
    outlineMaxLevel: {
      options: [
        { value: '2', label: 'H1 – H2' },
        { value: '3', label: 'H1 – H3' },
        { value: '4', label: 'H1 – H4' },
        { value: '5', label: 'H1 – H5' },
        { value: '6', label: 'H1 – H6' },
      ],
      get: (cfg) => String(cfg.outline.maxLevel),
      set: (cfg, val) => ({ ...cfg, outline: { ...cfg.outline, maxLevel: Number(val) } }),
    },
    outlineWidth: {
      options: [
        { value: '200', label: '200px' },
        { value: '240', label: '240px' },
        { value: '280', label: '280px' },
      ],
      get: (cfg) => String([200, 240, 280].includes(cfg.outline.width) ? cfg.outline.width : 240),
      set: (cfg, val) => ({ ...cfg, outline: { ...cfg.outline, width: Number(val) } }),
    },
    drawioUi: {
      options: [
        { value: 'kennedy', label: 'Kennedy 完整版' },
        { value: 'simple', label: 'Simple 简约' },
        { value: 'atlas', label: 'Atlas' },
        { value: 'min', label: 'Min 极简' },
        { value: 'sketch', label: 'Sketch 白板' },
      ],
      get: (cfg) => cfg.drawio.ui,
      set: (cfg, val) => ({ ...cfg, drawio: { ...cfg.drawio, ui: val } }),
    },
    drawioBg: {
      options: [
        { value: 'white', label: '纯白底' },
        { value: 'adaptive', label: '自适应亮/暗' },
      ],
      get: (cfg) => cfg.drawio.background,
      set: (cfg, val) => ({ ...cfg, drawio: { ...cfg.drawio, background: val } }),
    },
    drawioLang: {
      options: [
        { value: 'zh', label: '简体中文' },
        { value: 'en', label: 'English' },
        { value: 'auto', label: '跟随浏览器' },
      ],
      get: (cfg) => cfg.drawio.lang,
      set: (cfg, val) => ({ ...cfg, drawio: { ...cfg.drawio, lang: val } }),
    },
  };

  let activeTabId = null;
  let tabConnected = false;
  let tabEditable = false;
  let openPickerKey = null;
  let openTriggerEl = null;
  let current = settingsLib.normalizeSettings();

  function setFeedback(text, isErr = false) {
    feedback.textContent = text || '';
    feedback.className = 'nk-feedback' + (isErr ? ' is-err' : '');
  }

  function refreshDragLink() {
    const svg = svgUtils.createBlankDiagramSvg({
      label: current.drawio.lang === 'en' ? 'Double-click to edit' : '双击编辑图表',
      background: current.drawio.background,
    });
    dragLink.href = svgUtils.encodeSvgDataUri(svg);
    dragLink.download = svgUtils.makeDiagramFilename('diagram');
  }

  function syncQuickButtons() {
    insertBtn.disabled = !(tabConnected && tabEditable && current.drawio.enabled);
    toggleOutlineBtn.disabled = !(tabConnected && current.outline.enabled);
  }

  function renderForm(cfg) {
    // Page Width
    pwEnabled.checked = cfg.pageWidth.enabled;
    pwTiles.classList.toggle('is-disabled', !cfg.pageWidth.enabled);
    pwStepperRow.classList.toggle('is-disabled', !cfg.pageWidth.enabled);
    pwValue.textContent = `${cfg.pageWidth.width}px`;
    for (const btn of tileBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.width) === cfg.pageWidth.width);
    }

    // Core toggles
    outlineEnabled.checked = cfg.outline.enabled;
    outlineHideNative.checked = cfg.outline.hideNativeToc;
    imageViewerEnabled.checked = cfg.imageViewer.enabled;
    drawioEnabled.checked = cfg.drawio.enabled;
    drawioPreload.checked = cfg.drawio.preload;

    for (const row of [rowHideNative, rowOutlineLevel, rowOutlineWidth]) {
      row.classList.toggle('is-disabled', !cfg.outline.enabled);
    }
    for (const row of [rowDrawioUi, rowDrawioBg, rowDrawioLang, rowDrawioPreload]) {
      row.classList.toggle('is-disabled', !cfg.drawio.enabled);
    }

    // Custom picker display labels
    for (const [key, def] of Object.entries(PICKER_DEFS)) {
      const val = def.get(cfg);
      const found = def.options.find((o) => o.value === val) || def.options[0];
      const labelEl = document.getElementById(`val-${key}`);
      if (labelEl) {
        labelEl.textContent = found.label;
      }
    }

    refreshDragLink();
    syncQuickButtons();
  }

  function persist(nextSettings) {
    current = settingsLib.normalizeSettings(nextSettings);
    renderForm(current);
    settingsLib.saveSettings(current);
  }

  function closePicker() {
    openPickerKey = null;
    if (openTriggerEl) {
      openTriggerEl.classList.remove('is-open');
      openTriggerEl = null;
    }
    pickerMenu.hidden = true;
    pickerBackdrop.hidden = true;
    pickerMenu.innerHTML = '';
  }

  function openPicker(key, triggerEl) {
    const def = PICKER_DEFS[key];
    if (!def) return;
    if (openPickerKey === key) {
      closePicker();
      return;
    }
    closePicker();

    openPickerKey = key;
    openTriggerEl = triggerEl;
    triggerEl.classList.add('is-open');

    const activeVal = def.get(current);
    const frag = document.createDocumentFragment();
    for (const opt of def.options) {
      const isSel = opt.value === activeVal;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nk-picker-opt' + (isSel ? ' is-selected' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(isSel));
      btn.dataset.value = opt.value;
      btn.innerHTML =
        `<span>${opt.label}</span>` +
        (isSel
          ? '<svg class="nk-picker-check" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.2 8.4 6.4 11.6 12.8 4.8"/></svg>'
          : '');
      btn.addEventListener('click', () => {
        persist(def.set(current, opt.value));
        closePicker();
      });
      frag.appendChild(btn);
    }
    pickerMenu.appendChild(frag);
    pickerBackdrop.hidden = false;
    pickerMenu.hidden = false;

    // Position smartly strictly inside the 284px popup viewport (flip upward if near bottom!)
    const bodyRect = document.body.getBoundingClientRect();
    const rowRect = triggerEl.getBoundingClientRect();
    const menuRect = pickerMenu.getBoundingClientRect();
    const viewH = Math.min(window.innerHeight, bodyRect.height);
    const viewW = Math.min(window.innerWidth, bodyRect.width);
    const spaceBelow = viewH - rowRect.bottom - 8;
    const spaceAbove = rowRect.top - 8;

    let top;
    if (menuRect.height <= spaceBelow || spaceBelow >= spaceAbove) {
      top = Math.min(viewH - menuRect.height - 8, rowRect.bottom + 3);
    } else {
      top = Math.max(8, rowRect.top - menuRect.height - 3);
    }
    const left = Math.max(8, Math.min(viewW - menuRect.width - 8, rowRect.right - menuRect.width));
    pickerMenu.style.top = `${Math.round(Math.max(8, top))}px`;
    pickerMenu.style.left = `${Math.round(left)}px`;
  }

  async function detectActiveNotionTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) {
        statusText.textContent = '未检测到活动标签页';
        return;
      }
      activeTabId = tab.id;
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'nk:ping' });
      if (res && res.ok) {
        tabConnected = true;
        tabEditable = Boolean(res.editable);
        const hCount = res.outline ? res.outline.headingCount : 0;
        const dCount = res.drawio ? res.drawio.diagramCount : 0;
        statusText.textContent = tabEditable
          ? `当前页 · ${hCount} 个标题 · ${dCount} 张图表`
          : `只读页 · ${hCount} 个标题`;
        syncQuickButtons();
      } else {
        statusText.textContent = '请在 Notion 页面打开（或刷新）';
      }
    } catch {
      statusText.textContent = '请在 notion.so / app.notion.com 使用';
    }
  }

  for (const btn of tileBtns) {
    btn.addEventListener('click', () => {
      persist({ ...current, pageWidth: { ...current.pageWidth, width: Number(btn.dataset.width) } });
    });
  }

  pwDec.addEventListener('click', () => {
    persist({
      ...current,
      pageWidth: { ...current.pageWidth, width: Math.max(680, current.pageWidth.width - 40) },
    });
  });

  pwInc.addEventListener('click', () => {
    persist({
      ...current,
      pageWidth: { ...current.pageWidth, width: Math.min(1800, current.pageWidth.width + 40) },
    });
  });

  pwEnabled.addEventListener('change', () => {
    persist({ ...current, pageWidth: { ...current.pageWidth, enabled: pwEnabled.checked } });
  });

  outlineEnabled.addEventListener('change', () => {
    persist({ ...current, outline: { ...current.outline, enabled: outlineEnabled.checked } });
  });

  outlineHideNative.addEventListener('change', () => {
    persist({
      ...current,
      outline: { ...current.outline, hideNativeToc: outlineHideNative.checked },
    });
  });

  imageViewerEnabled.addEventListener('change', () => {
    persist({
      ...current,
      imageViewer: { ...current.imageViewer, enabled: imageViewerEnabled.checked },
    });
  });

  drawioEnabled.addEventListener('change', () => {
    persist({ ...current, drawio: { ...current.drawio, enabled: drawioEnabled.checked } });
  });

  drawioPreload.addEventListener('change', () => {
    persist({ ...current, drawio: { ...current.drawio, preload: drawioPreload.checked } });
  });

  for (const row of pickerRows) {
    row.addEventListener('click', () => openPicker(row.dataset.picker, row));
  }

  pickerBackdrop.addEventListener('click', closePicker);
  document.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && openPickerKey) {
      evt.preventDefault();
      closePicker();
    }
  });

  moreToggleBtn.addEventListener('click', () => {
    closePicker();
    const open = moreGroup.classList.toggle('is-open');
    moreToggleBtn.classList.toggle('is-open', open);
    moreToggleBtn.setAttribute('aria-expanded', String(open));
  });

  insertBtn.addEventListener('click', async () => {
    if (!activeTabId) return;
    setFeedback('正在插入图表并打开编辑器…');
    try {
      const res = await chrome.tabs.sendMessage(activeTabId, { type: 'nk:insertDiagram' });
      if (res && res.ok) {
        setTimeout(() => window.close(), 250);
      } else {
        setFeedback((res && res.error) || '请先在正文点击光标位置', true);
      }
    } catch {
      setFeedback('无法连接到页面，请刷新 Notion 后重试', true);
    }
  });

  toggleOutlineBtn.addEventListener('click', async () => {
    if (!activeTabId) return;
    try {
      const res = await chrome.tabs.sendMessage(activeTabId, { type: 'nk:toggleOutline' });
      if (!res || !res.ok) {
        setFeedback((res && res.error) || '当前页暂无标题目录', true);
      }
    } catch {
      setFeedback('无法连接到页面，请刷新 Notion 后重试', true);
    }
  });

  settingsLib.loadSettings((loaded) => {
    current = loaded;
    renderForm(current);
  });

  detectActiveNotionTab();
})();
