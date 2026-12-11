/**
 * NotionKit Popup Controller — Native Notion popover interactions
 */
(function initPopup() {
  'use strict';

  const settingsLib = globalThis.NotionKitSettings;
  const svgUtils = globalThis.NotionKitDrawioSvg;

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

  // GitHub Style & Code Typography controls
  const githubStyle = document.getElementById('githubStyle');
  const bodyFont = document.getElementById('bodyFont');
  const codeFont = document.getElementById('codeFont');
  const codeSizeDec = document.getElementById('codeSizeDec');
  const codeSizeInc = document.getElementById('codeSizeInc');
  const codeSizeVal = document.getElementById('codeSizeVal');

  // Outline controls
  const outlineEnabled = document.getElementById('outlineEnabled');
  const outlineHideNative = document.getElementById('outlineHideNative');
  const outlineMaxLevel = document.getElementById('outlineMaxLevel');
  const outlineWidth = document.getElementById('outlineWidth');
  const rowHideNative = document.getElementById('rowHideNative');
  const rowOutlineLevel = document.getElementById('rowOutlineLevel');
  const rowOutlineWidth = document.getElementById('rowOutlineWidth');

  // Draw.io controls
  const drawioEnabled = document.getElementById('drawioEnabled');
  const drawioUi = document.getElementById('drawioUi');
  const drawioBg = document.getElementById('drawioBg');
  const drawioLang = document.getElementById('drawioLang');
  const rowDrawioUi = document.getElementById('rowDrawioUi');
  const rowDrawioBg = document.getElementById('rowDrawioBg');
  const rowDrawioLang = document.getElementById('rowDrawioLang');
  const dragLink = document.getElementById('dragTemplateLink');

  // Collapsible More Settings
  const moreToggleBtn = document.getElementById('moreToggleBtn');
  const moreGroup = document.getElementById('moreGroup');

  let activeTabId = null;
  let tabConnected = false;
  let tabEditable = false;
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

    // Typography & GitHub style
    githubStyle.checked = cfg.typography.githubStyle;
    bodyFont.value = cfg.typography.bodyFont;
    codeFont.value = cfg.typography.codeFont;
    codeSizeVal.textContent = `${cfg.typography.codeSize}px`;

    // Outline
    outlineEnabled.checked = cfg.outline.enabled;
    outlineHideNative.checked = cfg.outline.hideNativeToc;
    outlineMaxLevel.value = String(cfg.outline.maxLevel);
    outlineWidth.value = String(
      [200, 240, 280].includes(cfg.outline.width) ? cfg.outline.width : 240
    );
    for (const row of [rowHideNative, rowOutlineLevel, rowOutlineWidth]) {
      row.classList.toggle('is-disabled', !cfg.outline.enabled);
    }

    // Draw.io
    drawioEnabled.checked = cfg.drawio.enabled;
    drawioUi.value = cfg.drawio.ui;
    drawioBg.value = cfg.drawio.background;
    drawioLang.value = cfg.drawio.lang;
    for (const row of [rowDrawioUi, rowDrawioBg, rowDrawioLang]) {
      row.classList.toggle('is-disabled', !cfg.drawio.enabled);
    }

    refreshDragLink();
    syncQuickButtons();
  }

  function persist(nextPartial) {
    current = settingsLib.normalizeSettings(nextPartial);
    renderForm(current);
    settingsLib.saveSettings(current);
  }

  function collectFromControls({ overrideWidth, overrideCodeSize } = {}) {
    return {
      pageWidth: {
        enabled: pwEnabled.checked,
        width: overrideWidth !== undefined ? overrideWidth : current.pageWidth.width,
      },
      typography: {
        githubStyle: githubStyle.checked,
        bodyFont: bodyFont.value,
        codeFont: codeFont.value,
        codeSize: overrideCodeSize !== undefined ? overrideCodeSize : current.typography.codeSize,
      },
      outline: {
        ...current.outline,
        enabled: outlineEnabled.checked,
        hideNativeToc: outlineHideNative.checked,
        maxLevel: Number(outlineMaxLevel.value),
        width: Number(outlineWidth.value),
      },
      drawio: {
        ...current.drawio,
        enabled: drawioEnabled.checked,
        ui: drawioUi.value,
        background: drawioBg.value,
        lang: drawioLang.value,
      },
    };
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
      persist(collectFromControls({ overrideWidth: Number(btn.dataset.width) }));
    });
  }

  pwDec.addEventListener('click', () => {
    persist(collectFromControls({ overrideWidth: Math.max(680, current.pageWidth.width - 40) }));
  });

  pwInc.addEventListener('click', () => {
    persist(collectFromControls({ overrideWidth: Math.min(1800, current.pageWidth.width + 40) }));
  });

  codeSizeDec.addEventListener('click', () => {
    persist(collectFromControls({ overrideCodeSize: Math.max(11, current.typography.codeSize - 1) }));
  });

  codeSizeInc.addEventListener('click', () => {
    persist(collectFromControls({ overrideCodeSize: Math.min(18, current.typography.codeSize + 1) }));
  });

  moreToggleBtn.addEventListener('click', () => {
    const open = moreGroup.classList.toggle('is-open');
    moreToggleBtn.classList.toggle('is-open', open);
    moreToggleBtn.setAttribute('aria-expanded', String(open));
  });

  for (const el of [
    pwEnabled,
    githubStyle,
    bodyFont,
    codeFont,
    outlineEnabled,
    outlineHideNative,
    outlineMaxLevel,
    outlineWidth,
    drawioEnabled,
    drawioUi,
    drawioBg,
    drawioLang,
  ]) {
    el.addEventListener('change', () => persist(collectFromControls()));
  }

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
