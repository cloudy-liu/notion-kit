/**
 * Notion web-session storage adapter for Notion Draw.io Studio.
 * Uses same-origin Notion web API endpoints to upload and commit updated .drawio.svg blocks
 * while preserving natural aspect ratio (block_preserve_scale: true).
 */
(function initNotionApi(root) {
  'use strict';

  const svgUtils = root.NotionDrawioStudioSvg;

  function isEditableNotionHost(hostname) {
    if (!hostname) return false;
    const h = hostname.toLowerCase();
    return (
      h === 'notion.so' ||
      h.endsWith('.notion.so') ||
      h === 'notion.com' ||
      h.endsWith('.notion.com')
    );
  }

  function findBlockIdFromDom(node) {
    let cur = node;
    while (cur && cur !== document.body) {
      if (cur.getAttribute) {
        const bid = cur.getAttribute('data-block-id');
        if (bid) return bid;
      }
      cur = cur.parentNode;
    }
    return null;
  }

  function parseNotionImageMeta(img) {
    if (!img) return null;
    const rawSrc = img.getAttribute('src') || img.src || '';
    if (!rawSrc || rawSrc.startsWith('data:')) {
      return null;
    }

    let parsed;
    try {
      parsed = new URL(rawSrc, window.location.origin);
    } catch {
      return null;
    }

    const params = parsed.searchParams;
    const filename = svgUtils.extractFilenameFromUrl(rawSrc);
    const blockId = params.get('id') || findBlockIdFromDom(img);
    const spaceId = params.get('spaceId') || '';
    const userId = params.get('userId') || '';

    return {
      url: rawSrc,
      filename,
      blockId,
      spaceId,
      userId,
    };
  }

  function createUuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15) >> (c === 'x' ? 0 : 2);
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  async function postNotionJson(endpoint, payload) {
    const apiBase = `${window.location.origin}/api/v3/`;
    const res = await fetch(apiBase + endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }

    if (!res.ok) {
      const msg = (json && (json.message || json.name)) || `HTTP ${res.status}`;
      const err = new Error(`Notion ${endpoint} failed (${res.status}): ${msg}`);
      err.status = res.status;
      err.details = json;
      throw err;
    }
    return json;
  }

  async function fetchSvgSource(url) {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch SVG (${res.status})`);
    }
    return await res.text();
  }

  /**
   * Compute Notion image block format args that always preserve the diagram's natural
   * aspect ratio and prevent oversized/cropped rendering.
   */
  function buildImageFormatArgs({ url, width, height }) {
    const safeW = Number.isFinite(width) && width > 0 ? Math.round(width) : 640;
    const safeH = Number.isFinite(height) && height > 0 ? Math.round(height) : 360;
    const aspect = safeH / safeW;

    return {
      display_source: url,
      block_full_width: false,
      block_page_width: false,
      block_preserve_scale: true,
      block_aspect_ratio: aspect,
      block_width: safeW,
    };
  }

  /**
   * Upload the updated .drawio.svg bytes and commit the block transaction in Notion.
   */
  async function saveDiagramToBlock({ blockId, spaceId, userId, filename, svgText, width, height }) {
    if (!blockId || !spaceId) {
      throw new Error(
        'Missing Notion blockId or spaceId on this image block. Try reloading the page.'
      );
    }

    const bytes = new TextEncoder().encode(svgText);
    const byteLength = bytes.byteLength;
    const safeFilename = svgUtils.isDrawioSvgFilename(filename)
      ? filename
      : `${(filename || 'diagram').replace(/\.svg$/i, '')}.drawio.svg`;

    // 1. Request presigned upload URL from Notion
    const uploadInfo = await postNotionJson('getUploadFileUrl', {
      bucket: 'secure',
      name: safeFilename,
      contentType: 'image/svg+xml',
      supportExtraHeaders: true,
      contentLength: byteLength,
      record: {
        table: 'block',
        id: blockId,
        spaceId,
      },
    });

    // 2. Sync block version prior to write
    await postNotionJson('syncRecordValuesSpace', {
      requests: [
        {
          pointer: {
            table: 'block',
            id: blockId,
            spaceId,
          },
          version: 5,
        },
      ],
    });

    // 3. Upload SVG bytes to signed S3 URL
    const putHeaders = { 'Content-Type': 'image/svg+xml' };
    if (Array.isArray(uploadInfo.putHeaders)) {
      for (const h of uploadInfo.putHeaders) {
        if (h && h.name) {
          putHeaders[h.name] = h.value;
        }
      }
    }

    const putRes = await fetch(uploadInfo.signedPutUrl, {
      method: 'PUT',
      headers: putHeaders,
      body: new Blob([bytes], { type: 'image/svg+xml' }),
    });
    if (!putRes.ok) {
      throw new Error(`Upload to storage failed (HTTP ${putRes.status})`);
    }

    // 4. Commit updated source, filename, and aspect-preserving format to Notion
    const fileUrl = uploadInfo.url;
    const sizeLabel = `${(Math.round((byteLength / 1024) * 10) / 10).toFixed(1)}KB`;
    const formatArgs = buildImageFormatArgs({ url: fileUrl, width, height });
    const pointer = { table: 'block', id: blockId, spaceId };

    const operations = [
      {
        pointer,
        path: ['properties'],
        command: 'updateBlockPropertyValue',
        args: {
          primitiveOp: {
            command: 'update',
            args: {
              source: [[fileUrl]],
              size: [[sizeLabel]],
            },
          },
        },
      },
      {
        pointer,
        path: ['properties', 'title'],
        command: 'set',
        args: [[safeFilename]],
      },
      {
        pointer,
        path: ['format'],
        command: 'update',
        args: formatArgs,
      },
      {
        pointer,
        path: [],
        command: 'update',
        args: { type: 'image' },
      },
    ];

    if (userId) {
      operations.push({
        pointer,
        path: [],
        command: 'update',
        args: {
          last_edited_by_id: userId,
          last_edited_by_table: 'notion_user',
          last_edited_time: Date.now(),
        },
      });
    }

    await postNotionJson('saveTransactionsFanout', {
      requestId: createUuid(),
      transactions: [
        {
          id: createUuid(),
          spaceId,
          debug: { userAction: 'embedBlockActions.initializeEmbedBlock' },
          operations,
        },
      ],
    });

    return {
      url: fileUrl,
      filename: safeFilename,
      byteLength,
      format: formatArgs,
    };
  }

  const api = {
    isEditableNotionHost,
    findBlockIdFromDom,
    parseNotionImageMeta,
    fetchSvgSource,
    buildImageFormatArgs,
    saveDiagramToBlock,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionDrawioStudioApi = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
