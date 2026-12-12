/**
 * NotionKit Content Orchestrator
 * Boots enabled feature modules (Draw.io, Sticky Outline, Custom Page Width)
 * and routes settings changes & popup messages cleanly.
 */
(function initNotionKit(root) {
  'use strict';

  const dom = root.NotionKitDom;
  const settingsLib = root.NotionKitSettings;

  if (dom.isAuxNotionFrame(window.location.hostname)) {
    return;
  }

  let currentSettings = settingsLib.normalizeSettings();
  let drawioFeature = null;
  let outlineFeature = null;
  let pageWidthFeature = null;
  let imageViewerFeature = null;
  let typographyFeature = null;

  function boot(initialSettings) {
    currentSettings = settingsLib.normalizeSettings(initialSettings);

    drawioFeature = root.NotionKitDrawioFeature.create(currentSettings.drawio, {
      isImageViewerEnabled: () => Boolean(currentSettings.imageViewer && currentSettings.imageViewer.enabled),
    });

    imageViewerFeature = root.NotionKitImageViewerFeature.create(currentSettings.imageViewer, {
      probeDrawio: (img) => (drawioFeature ? drawioFeature.probeDrawioImage(img) : { isDrawio: false }),
      openDrawioEditor: (img, info) => {
        if (drawioFeature) drawioFeature.openEditorForImage(img, info);
      },
      isModalOpen: () => Boolean(drawioFeature && drawioFeature.isModalOpen()),
    });

    outlineFeature = root.NotionKitOutlineFeature.create(currentSettings.outline, {
      onWidthPersist(newWidth) {
        currentSettings = settingsLib.normalizeSettings({
          ...currentSettings,
          outline: { ...currentSettings.outline, width: newWidth },
        });
        settingsLib.saveSettings(currentSettings);
      },
    });

    pageWidthFeature = root.NotionKitPageWidthFeature.create(currentSettings.pageWidth, {
      onLayoutChange() {
        if (outlineFeature) {
          outlineFeature.recalculateLayout();
        }
      },
    });

    typographyFeature = root.NotionKitTypographyFeature.create(currentSettings.typography);
  }

  settingsLib.loadSettings((loaded) => {
    boot(loaded);
  });

  settingsLib.subscribeSettings((next) => {
    currentSettings = settingsLib.normalizeSettings(next);
    if (drawioFeature) drawioFeature.updateSettings(currentSettings.drawio);
    if (imageViewerFeature) imageViewerFeature.updateSettings(currentSettings.imageViewer);
    if (pageWidthFeature) pageWidthFeature.updateSettings(currentSettings.pageWidth);
    if (outlineFeature) outlineFeature.updateSettings(currentSettings.outline);
    if (typographyFeature) typographyFeature.updateSettings(currentSettings.typography);
  });

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'nk:ping') {
        sendResponse({
          ok: true,
          editable: dom.isEditableNotionHost(window.location.hostname),
          drawio: drawioFeature ? drawioFeature.getStatus() : null,
          imageViewer: imageViewerFeature ? imageViewerFeature.getStatus() : null,
          outline: outlineFeature ? outlineFeature.getStatus() : null,
          pageWidth: pageWidthFeature ? pageWidthFeature.getStatus() : null,
          typography: typographyFeature ? typographyFeature.getStatus() : null,
        });
        return false;
      }

      if (drawioFeature) {
        const res = drawioFeature.handleMessage(msg);
        if (res !== null) {
          sendResponse(res);
          return false;
        }
      }

      if (outlineFeature) {
        const res = outlineFeature.handleMessage(msg);
        if (res !== null) {
          sendResponse(res);
          return false;
        }
      }

      return false;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
