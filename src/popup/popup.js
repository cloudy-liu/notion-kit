/**
 * NotionKit Unified Control Panel Popup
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
  const pwEnabled = document.getElementById('pwEnabled');
  const pwBody = document.getElementById('pwBody');
  const pwRange = document.getElementById('pwRange');
  const pwValue = document.getElementById('pwValue');
  const presetBtns = Array.from(document.querySelectorAll('.preset-btn'));

  // Outline controls
  const outlineEnabled = document.getElementById('outlineEnabled');
  const outlineBody = document.getElementById('outlineBody');
  const outlineMaxLevel = document.getElementById('outlineMaxLevel');
  const outlineWidth = document.getElementById('outlineWidth');
  const outlineHideNative = document.getElementById('outlineHideNative');

  // Draw.io controls
  const drawioEnabled = document.getElementById('drawioEnabled');
  const drawioBody = document.getElementById('drawioBody');
  const drawioUi = document.getElementById('drawioUi');
  const drawioBg = document.getElementById('drawioBg');
  const drawioLang = document.getElementById('drawioLang');
  const dragLink = document.getElementById('dragTemplateLink');

  let activeTabId = null;
  let tabConnected = false;
  let tabEditable = false;
  let current = settingsLib.normalizeSettings();
  let saveTimer = null;

  function setFeedback(text, kind) {
    feedback.textContent = text || '';
    feedback.className = 'feedback' + (kind ? ` is-${kind}` : '');
  }

  function refreshDragLink() {
    const svg = svgUtils.createBlankDiagramSvg({
      label: current.drawio.lang === 'en' ? 'Double-click to edit' : '双击编辑图表',
      background: current.drawio.background,
    });
    dragLink.href = svgUtils.encodeSvgDataUri(svg);
    dragLink.download = svgUtils.makeDiagramFilename('diagram');
  }

  function updatePresetActive(width) {
    for (const btn of presetBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.width) === Number(width));
    }
  }

  function syncQuickButtons() {
    insertBtn.disabled = !(tabConnected && tabEditable && current.drawio.enabled);
    toggleOutlineBtn.disabled = !(tabConnected && current.outline.enabled);
  }

  function renderForm(cfg) {
    // Page Width
    pwEnabled.checked = cfg.pageWidth.enabled;
    pwBody.classList.toggle('is-disabled', !cfg.pageWidth.enabled);
    pwRange.value = String(cfg.pageWidth.width);
    pwValue.textContent = `${cfg.pageWidth.width}px`;
    updatePresetActive(cfg.pageWidth.width);

    // Outline
    outlineEnabled.checked = cfg.outline.enabled;
    outlineBody.classList.toggle('is-disabled', !cfg.outline.enabled);
    outlineMaxLevel.value = String(cfg.outline.maxLevel);
    outlineWidth.value = String(
      [200, 240, 280].includes(cfg.outline.width) ? cfg.outline.width : 240
    );
    outlineHideNative.checked = cfg.outline.hideNativeToc;

    // Draw.io
    drawioEnabled.checked = cfg.drawio.enabled;
    drawioBody.classList.toggle('is-disabled', !cfg.drawio.enabled);
    drawioUi.value = cfg.drawio.ui;
    drawioBg.value = cfg.drawio.background;
    drawioLang.value = cfg.drawio.lang;
    refreshDragLink();
    syncQuickButtons();
  }

  function collectSettingsFromForm() {
    return settingsLib.normalizeSettings({
      pageWidth: {
        enabled: pwEnabled.checked,
        width: Number(pwRange.value),
      },
      outline: {
        ...current.outline,
        enabled: outlineEnabled.checked,
        maxLevel: Number(outlineMaxLevel.value),
        width: Number(outlineWidth.value),
        hideNativeToc: outlineHideNative.checked,
      },
      drawio: {
        ...current.drawio,
        enabled: drawioEnabled.checked,
        ui: drawioUi.value,
        background: drawioBg.value,
        lang: drawioLang.value,
      },
    });
  }

  function persistSettings({ debounce = false, showToast = true } = {}) {
    current = collectSettingsFromForm();
    renderForm(current);

    const commit = () => {
      settingsLib.saveSettings(current, (_saved, err) => {
        if (!err && showToast) {
          setFeedback('配置已实时同步', 'ok');
          setTimeout(() => setFeedback('', ''), 1200);
        }
      });
    };

    if (saveTimer) clearTimeout(saveTimer);
    if (debounce) {
      saveTimer = setTimeout(commit, 90);
    } else {
      commit();
    }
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
          ? `已连接 · ${hCount} 个标题 · ${dCount} 张图表`
          : `只读预览页 · ${hCount} 个标题`;
        statusText.classList.add('is-ready');
        syncQuickButtons();
      } else {
        statusText.textContent = '请在 Notion 页面使用（或刷新页面）';
      }
    } catch {
      statusText.textContent = '请打开 notion.so / app.notion.com（或刷新）';
    }
  }

  // Live width slider updates immediately while dragging
  pwRange.addEventListener('input', () => {
    pwValue.textContent = `${pwRange.value}px`;
    updatePresetActive(pwRange.value);
    persistSettings({ debounce: true, showToast: false });
  });

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      pwRange.value = btn.dataset.width;
      persistSettings();
    });
  }

  for (const el of [
    pwEnabled,
    outlineEnabled,
    outlineMaxLevel,
    outlineWidth,
    outlineHideNative,
    drawioEnabled,
    drawioUi,
    drawioBg,
    drawioLang,
  ]) {
    el.addEventListener('change', () => persistSettings());
  }

  insertBtn.addEventListener('click', async () => {
    if (!activeTabId) return;
    setFeedback('正在插入空白图表并打开完整编辑器…', '');
    try {
      const res = await chrome.tabs.sendMessage(activeTabId, { type: 'nk:insertDiagram' });
      if (res && res.ok) {
        setFeedback('已插入，正在打开编辑器…', 'ok');
        setTimeout(() => window.close(), 320);
      } else {
        setFeedback((res && res.error) || '请先在 Notion 正文中点一下光标', 'err');
      }
    } catch {
      setFeedback('无法连接到当前页面，请刷新 Notion 后重试', 'err');
    }
  });

  toggleOutlineBtn.addEventListener('click', async () => {
    if (!activeTabId) return;
    try {
      const res = await chrome.tabs.sendMessage(activeTabId, { type: 'nk:toggleOutline' });
      if (res && res.ok) {
        setFeedback(res.isOpen ? '目录已展开' : '目录已收起', 'ok');
        setTimeout(() => setFeedback('', ''), 1200);
      } else {
        setFeedback((res && res.error) || '当前页暂无可切换目录', 'err');
      }
    } catch {
      setFeedback('无法连接到当前页面，请刷新 Notion 后重试', 'err');
    }
  });

  settingsLib.loadSettings((loaded) => {
    current = loaded;
    renderForm(current);
  });

  detectActiveNotionTab();
})();
