/**
 * Notion web-session storage adapter for NotionKit's Draw.io feature.
 * Uploads updated .drawio.svg bytes and commits block metadata with block_preserve_scale: true.
 */
(function initNotionApi(root) {
  'use strict';

  const svgUtils = root.NotionKitDrawioSvg;

  function isEditableNotionHost(hostname) {
    if (root.NotionKitDom) {
      return root.NotionKitDom.isEditableNotionHost(hostname);
    }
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

  function extractSpaceIdFromUrl(rawSrc) {
    if (!rawSrc || typeof rawSrc !== 'string') return '';
    let decoded = rawSrc;
    for (let i = 0; i < 2; i++) {
      try {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      } catch {
        break;
      }
    }
    // Matches Notion S3 / img.notionusercontent.com / file.notion.so paths:
    // .../prod-files-secure/<spaceId>/<fileId>/<filename>
    // .../secure.notion-static.com/<fileId>/<filename>
    // .../f/f/<spaceId>/<fileId>/<filename>
    const s3Match = decoded.match(
      /(?:prod-files-secure(?:\.s3\.[^/]+)?|\/f\/[a-z])\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\//i
    );
    return s3Match ? s3Match[1].toLowerCase() : '';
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
    const spaceId = params.get('spaceId') || extractSpaceIdFromUrl(rawSrc) || '';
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

  function unwrapRecordValue(entry) {
    if (!entry || typeof entry !== 'object') return null;
    let cur = entry.value !== undefined ? entry.value : entry;
    if (cur && typeof cur === 'object' && cur.value && typeof cur.value === 'object' && cur.value.id) {
      cur = cur.value;
    }
    return cur && typeof cur === 'object' && cur.id ? cur : null;
  }

  async function fetchBlockRecord(blockId, spaceIdHint) {
    if (!blockId) return null;
    const pointer = spaceIdHint
      ? { table: 'block', id: blockId, spaceId: spaceIdHint }
      : { table: 'block', id: blockId };

    if (spaceIdHint) {
      try {
        const resSpace = await postNotionJson('syncRecordValuesSpace', {
          requests: [{ pointer, version: -1 }],
        });
        const entry = resSpace && resSpace.recordMap && resSpace.recordMap.block && resSpace.recordMap.block[blockId];
        const blk = unwrapRecordValue(entry);
        if (blk) return blk;
      } catch {
        // Fall through
      }
    }

    try {
      const resMain = await postNotionJson('syncRecordValuesMain', {
        requests: [{ pointer, version: -1 }],
      });
      const entry = resMain && resMain.recordMap && resMain.recordMap.block && resMain.recordMap.block[blockId];
      const blk = unwrapRecordValue(entry);
      if (blk) return blk;
    } catch {
      // Fall through
    }

    try {
      const rec = await postNotionJson('getRecordValues', {
        requests: [{ table: 'block', id: blockId }],
      });
      return unwrapRecordValue(rec && rec.results && rec.results[0]);
    } catch {
      return null;
    }
  }

  function looksLikeSvg(text) {
    return typeof text === 'string' && /<svg\b|<mxfile\b/i.test(text);
  }

  async function fetchTextSafe(url, credentials) {
    const res = await fetch(url, { method: 'GET', credentials });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  }

  async function fetchSvgSource(url) {
    return await fetchTextSafe(url, 'include');
  }

  /**
   * Resolve full block metadata (spaceId/userId/source) and fetch the unmodified raw SVG
   * (preserving embedded <mxfile> even when Notion renders via img.notionusercontent.com /size/ CDN).
   */
  async function resolveAndFetchDiagram(meta) {
    let spaceId = meta.spaceId || '';
    let userId = meta.userId || '';
    let filename = meta.filename || 'diagram.drawio.svg';
    let rawSource = '';

    const parsedUrl = new URL(meta.url, window.location.origin);
    const isSameOrigin = parsedUrl.origin === window.location.origin;

    // 1. If already same-origin (/image/...) and spaceId is known, fetch directly first
    if (isSameOrigin && spaceId) {
      try {
        const text = await fetchTextSafe(meta.url, 'include');
        if (looksLikeSvg(text)) {
          return { svgSource: text, blockId: meta.blockId, spaceId, userId, filename };
        }
      } catch {
        // Fall through to block-record resolution
      }
    }

    // 2. Query Notion block record same-origin to recover exact spaceId, userId, and original source URI
    if (meta.blockId) {
      try {
        const block = await fetchBlockRecord(meta.blockId, spaceId);
        if (block) {
          if (!spaceId && block.space_id) spaceId = block.space_id;
          if (!userId && block.last_edited_by_id) userId = block.last_edited_by_id;
          const srcArr = block.properties && block.properties.source;
          if (Array.isArray(srcArr) && Array.isArray(srcArr[0]) && typeof srcArr[0][0] === 'string') {
            rawSource = srcArr[0][0];
          }
          const titleArr = block.properties && block.properties.title;
          if (
            !svgUtils.isDrawioSvgFilename(filename) &&
            Array.isArray(titleArr) &&
            Array.isArray(titleArr[0]) &&
            typeof titleArr[0][0] === 'string'
          ) {
            filename = titleArr[0][0];
          }
        }
      } catch {
        // Continue with fallbacks
      }
    }

    // 3. Prefer Notion's same-origin /image/ proxy for rawSource (returns untouched original SVG + <mxfile>)
    if (rawSource && meta.blockId && spaceId) {
      const proxyUrl =
        `${window.location.origin}/image/${encodeURIComponent(rawSource)}` +
        `?table=block&id=${encodeURIComponent(meta.blockId)}` +
        `&spaceId=${encodeURIComponent(spaceId)}&cache=v2`;
      try {
        const text = await fetchTextSafe(proxyUrl, 'include');
        if (looksLikeSvg(text)) {
          return { svgSource: text, blockId: meta.blockId, spaceId, userId, filename };
        }
      } catch {
        // Try signed file URL next
      }

      // 4. Fallback: request a signed file download URL via Notion API
      try {
        const signed = await postNotionJson('getSignedFileUrls', {
          urls: [
            {
              url: rawSource,
              permissionRecord: { table: 'block', id: meta.blockId, spaceId },
            },
          ],
        });
        const signedUrl = signed && Array.isArray(signed.signedUrls) ? signed.signedUrls[0] : '';
        if (signedUrl) {
          const text = await fetchTextSafe(signedUrl, 'omit');
          if (looksLikeSvg(text)) {
            return { svgSource: text, blockId: meta.blockId, spaceId, userId, filename };
          }
        }
      } catch {
        // Try direct URL fallbacks next
      }
    }

    // 5. Fallback: try direct img URL (stripped of /size/... first, then raw)
    const strippedUrl = meta.url.replace(/\/size\/[^/?#]+/i, '');
    const candidates = strippedUrl !== meta.url ? [strippedUrl, meta.url] : [meta.url];
    let lastErr = null;
    for (const candidate of candidates) {
      try {
        const cred = new URL(candidate, window.location.origin).origin === window.location.origin ? 'include' : 'omit';
        const text = await fetchTextSafe(candidate, cred);
        if (looksLikeSvg(text)) {
          return { svgSource: text, blockId: meta.blockId, spaceId, userId, filename };
        }
      } catch (err) {
        lastErr = err;
      }
    }

    throw lastErr || new Error('无法获取该 Draw.io 图表的原始 SVG 内容，请刷新页面后重试。');
  }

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
    extractSpaceIdFromUrl,
    parseNotionImageMeta,
    fetchBlockRecord,
    fetchSvgSource,
    resolveAndFetchDiagram,
    buildImageFormatArgs,
    saveDiagramToBlock,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitDrawioApi = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
