/**
 * Extension toolbar popup controller for Notion Draw.io Studio.
 */
(function initPopup() {
  'use strict';

  const svgUtils = globalThis.NotionDrawioStudioSvg;

  const statusText = document.getElementById('statusText');
  const insertBtn = document.getElementById('insertBtn');
  const dragLink = document.getElementById('dragTemplateLink');
  const feedback = document.getElementById('feedback');
  const uiSelect = document.getElementById('uiSelect');
  const langSelect = document.getElementById('langSelect');
  const bgSelect = document.getElementById('bgSelect');
  const borderSelect = document.getElementById('borderSelect');

  let activeTabId = null;
  let currentSettings = svgUtils.normalizeSettings();

  function setFeedback(text, kind) {
    feedback.textContent = text || '';
    feedback.className = 'feedback' + (kind ? ` is-${kind}` : '');
  }

  function refreshDragLink() {
    const svg = svgUtils.createBlankDiagramSvg({
      label: currentSettings.lang === 'en' ? 'Double-click to edit' : '双击编辑图表',
      background: currentSettings.background,
    });
    dragLink.href = svgUtils.encodeSvgDataUri(svg);
    dragLink.download = svgUtils.makeDiagramFilename('diagram');
  }

  function applySettingsToForm(cfg) {
    uiSelect.value = cfg.ui;
    langSelect.value = cfg.lang;
    bgSelect.value = cfg.background;
    borderSelect.value = String(cfg.border);
    refreshDragLink();
  }

  function saveSettingsFromForm() {
    currentSettings = svgUtils.normalizeSettings({
      ui: uiSelect.value,
      lang: langSelect.value,
      background: bgSelect.value,
      border: Number(borderSelect.value),
    });
    refreshDragLink();
    if (chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set(currentSettings, () => {
        if (!chrome.runtime.lastError) {
          setFeedback('偏好已保存', 'ok');
          setTimeout(() => setFeedback('', ''), 1400);
        }
      });
    }
  }

  async function detectActiveNotionTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) {
        statusText.textContent = '未检测到活动标签页';
        insertBtn.disabled = true;
        return;
      }
      activeTabId = tab.id;
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'nds:ping' });
      if (res && res.ok && res.editable) {
        statusText.textContent = `已就绪 · 当前页 ${res.diagramCount} 张可编辑图表`;
        statusText.classList.add('is-ready');
        insertBtn.disabled = false;
      } else if (res && res.ok) {
        statusText.textContent = '当前为只读 Notion 页面（仅预览）';
        insertBtn.disabled = true;
      } else {
        statusText.textContent = '请在 Notion 页面中使用（或刷新页面）';
        insertBtn.disabled = true;
      }
    } catch {
      statusText.textContent = '请打开 notion.so / app.notion.com（或刷新）';
      insertBtn.disabled = true;
    }
  }

  insertBtn.addEventListener('click', async () => {
    if (!activeTabId) return;
    setFeedback('正在插入空白图表并唤起编辑器…', '');
    try {
      const res = await chrome.tabs.sendMessage(activeTabId, { type: 'nds:insertDiagram' });
      if (res && res.ok) {
        setFeedback('已插入，正在打开完整版编辑器…', 'ok');
        setTimeout(() => window.close(), 350);
      } else {
        setFeedback((res && res.error) || '插入失败，请先在 Notion 正文中点一下光标', 'err');
      }
    } catch {
      setFeedback('无法连接到当前标签页，请刷新 Notion 后重试', 'err');
    }
  });

  for (const el of [uiSelect, langSelect, bgSelect, borderSelect]) {
    el.addEventListener('change', saveSettingsFromForm);
  }

  if (chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(svgUtils.DEFAULT_SETTINGS, (stored) => {
      currentSettings = svgUtils.normalizeSettings(stored);
      applySettingsToForm(currentSettings);
    });
  } else {
    applySettingsToForm(currentSettings);
  }

  detectActiveNotionTab();
})();
