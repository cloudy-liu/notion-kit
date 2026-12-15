/**
 * Pure heading tree, search filter, Scroll Spy, and layout math helpers
 * for NotionKit's Sticky Outline feature.
 */
(function initOutlineParser(root) {
  'use strict';

  /**
   * Convert flat headings [{ id, level, text }] into a nested tree.
   * Gracefully handles documents starting at H2/H3 or skipping heading levels.
   */
  function buildHeadingTree(flatHeadings, maxLevel = 3) {
    if (!Array.isArray(flatHeadings) || flatHeadings.length === 0) {
      return [];
    }

    const roots = [];
    const stack = []; // monotonic stack of ancestors by level

    for (const item of flatHeadings) {
      const level = Number(item.level);
      if (!Number.isFinite(level) || level < 1 || level > maxLevel) {
        continue;
      }
      const text = String(item.text || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const node = {
        id: item.id,
        level,
        text,
        children: [],
      };

      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }

      if (stack.length === 0) {
        roots.push(node);
      } else {
        stack[stack.length - 1].children.push(node);
      }
      stack.push(node);
    }

    return roots;
  }

  /**
   * Filter a heading tree by case-insensitive substring query.
   * Keeps matching nodes along with their ancestor chain so hierarchy remains clear.
   */
  function filterHeadingTree(tree, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return tree;

    function visit(nodes) {
      const out = [];
      for (const node of nodes) {
        const filteredChildren = visit(node.children || []);
        const selfMatch = node.text.toLowerCase().includes(q);
        if (selfMatch || filteredChildren.length > 0) {
          out.push({
            ...node,
            matched: selfMatch,
            children: filteredChildren,
          });
        }
      }
      return out;
    }

    return visit(tree);
  }

  /**
   * Given headings in document order with their current viewport top coordinate,
   * return the ID of the active section being read.
   */
  function computeActiveHeadingId(positions, thresholdY = 120, { atBottom = false } = {}) {
    if (!Array.isArray(positions) || positions.length === 0) {
      return null;
    }
    if (atBottom) {
      return positions[positions.length - 1].id;
    }
    let activeId = positions[0].id;
    for (const pos of positions) {
      if (pos.top <= thresholdY) {
        activeId = pos.id;
      } else {
        break;
      }
    }
    return activeId;
  }

  /**
   * Decide whether the Outline should be hidden, collapsed to a slim tab,
   * floating in unused right whitespace, or pushing the scrollable content left.
   */
  function computeOutlineLayout({
    viewportWidth,
    contentRight,
    outlineWidth = 240,
    isOpen = true,
    hasHeadings = true,
    narrowBreakpoint = 1100,
    manualOverride = false,
  }) {
    if (!hasHeadings) {
      return { mode: 'hidden', pushPx: 0 };
    }
    if (!isOpen) {
      return { mode: 'collapsed', pushPx: 0 };
    }
    if (!manualOverride && Number.isFinite(viewportWidth) && viewportWidth < narrowBreakpoint) {
      return { mode: 'collapsed', pushPx: 0 };
    }

    const neededRightSpace = outlineWidth + 28;
    const rightGap =
      Number.isFinite(viewportWidth) && Number.isFinite(contentRight)
        ? viewportWidth - contentRight
        : neededRightSpace;

    if (rightGap >= neededRightSpace) {
      return { mode: 'float', pushPx: 0 };
    }
    return { mode: 'push', pushPx: outlineWidth + 24 };
  }

  /**
   * Normalize a 32-char hex string or hyphenated UUID into canonical lowercase Notion UUID.
   */
  function formatNotionUuid(raw) {
    if (!raw) return null;
    const cleaned = String(raw).replace(/-/g, '').trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(cleaned)) return null;
    return (
      cleaned.slice(0, 8) +
      '-' +
      cleaned.slice(8, 12) +
      '-' +
      cleaned.slice(12, 16) +
      '-' +
      cleaned.slice(16, 20) +
      '-' +
      cleaned.slice(20)
    );
  }

  /**
   * Extract the active Notion page UUID from a Notion URL (pathname slug or ?p= param).
   */
  function extractPageIdFromUrl(href) {
    if (!href) return null;
    let parsed;
    try {
      parsed = new URL(href);
    } catch {
      return formatNotionUuid(href);
    }

    const pathMatch = parsed.pathname.match(
      /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})(?:\/)?$/i
    );
    if (pathMatch) {
      return formatNotionUuid(pathMatch[1]);
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    for (let i = segments.length - 1; i >= 0; i--) {
      const m = segments[i].match(/([0-9a-f]{32})$/i);
      if (m) return formatNotionUuid(m[1]);
    }

    const pParam = parsed.searchParams.get('p');
    if (pParam) {
      return formatNotionUuid(pParam);
    }
    return null;
  }

  /**
   * Unwrap both Notion recordMap v2 ({ value: block }) and v3 ({ value: { value: block, role } }).
   */
  function unwrapNotionBlock(entry) {
    if (!entry || typeof entry !== 'object') return null;
    let cur = entry.value !== undefined ? entry.value : entry;
    if (cur && typeof cur === 'object' && cur.value && typeof cur.value === 'object' && cur.value.id) {
      cur = cur.value;
    }
    return cur && typeof cur === 'object' && cur.id ? cur : null;
  }

  /**
   * Flatten Notion's rich-text properties.title array into clean plain text.
   */
  function extractRichTextTitle(titleArray) {
    if (!Array.isArray(titleArray)) return '';
    const parts = [];
    for (const seg of titleArray) {
      if (!Array.isArray(seg) || seg.length === 0) continue;
      const text = typeof seg[0] === 'string' ? seg[0] : '';
      if (text === '‣') {
        const decos = Array.isArray(seg[1]) ? seg[1] : [];
        for (const d of decos) {
          if (Array.isArray(d) && d[0] === 'e' && typeof d[1] === 'string') {
            parts.push(d[1]);
          }
        }
        continue;
      }
      parts.push(text);
    }
    return parts.join('').replace(/\s+/g, ' ').trim();
  }

  const INLINE_CONTAINER_TYPES = new Set([
    'column_list',
    'column',
    'callout',
    'quote',
    'transclusion_container',
    'transclusion_reference',
    'synced_block',
    'bulleted_list',
    'numbered_list',
    'to_do',
    'paragraph',
  ]);

  // Hydration and extraction must follow the same children, including synced blocks.
  function outlineChildren(block, isRoot) {
    if (!isRoot && !INLINE_CONTAINER_TYPES.has(block.type)) return [];
    const content = Array.isArray(block.content) ? block.content : [];
    const pointer = block.type === 'transclusion_reference' && block.format?.transclusion_reference_pointer;
    return pointer?.id ? [pointer.id, ...content] : content;
  }

  const HEADING_TYPE_LEVEL = {
    header: 1,
    sub_header: 2,
    sub_sub_header: 3,
  };

  // Notion's H4+ blocks use `header_4` and follow the same naming pattern.
  function headingLevelFromBlockType(type) {
    if (HEADING_TYPE_LEVEL[type]) return HEADING_TYPE_LEVEL[type];
    const m = typeof type === 'string' && /^header_([4-6])$/.exec(type);
    return m ? Number(m[1]) : 0;
  }

  /**
   * Traverse a Notion recordMap.block dictionary from rootPageId in exact document DFS order,
   * extracting all headings (even off-screen virtualized ones) plus a full blockOrderMap.
   */
  function extractHeadingsFromRecordMap(blocksById, rootPageId, maxLevel = 3) {
    const empty = { headings: [], blockOrderMap: Object.create(null), totalBlocks: 0 };
    if (!blocksById || typeof blocksById !== 'object' || !rootPageId) {
      return empty;
    }

    const rootBlock = unwrapNotionBlock(blocksById[rootPageId]);
    if (!rootBlock) return empty;

    const visited = new Set();
    const blockOrderMap = Object.create(null);
    const headings = [];
    let orderIndex = 0;

    function walk(blockId, isRoot) {
      if (!blockId || visited.has(blockId)) return;
      visited.add(blockId);

      const block = unwrapNotionBlock(blocksById[blockId]);
      if (!block || block.alive === false) return;

      const curIndex = orderIndex++;
      blockOrderMap[block.id] = curIndex;

      if (!isRoot) {
        const level = headingLevelFromBlockType(block.type);
        if (level >= 1 && level <= maxLevel) {
          const text = extractRichTextTitle(block.properties && block.properties.title);
          if (text) {
            headings.push({
              id: block.id,
              level,
              text,
              orderIndex: curIndex,
              el: null,
            });
          }
        }
      }

      for (const childId of outlineChildren(block, isRoot)) {
        walk(childId, false);
      }
    }

    walk(rootPageId, true);

    const totalBlocks = Math.max(1, orderIndex);
    for (const h of headings) {
      h.ratio = Math.min(1, Math.max(0, h.orderIndex / totalBlocks));
    }

    return { headings, blockOrderMap, totalBlocks };
  }

  /**
   * Merge full-page API headings with currently mounted live DOM headings.
   * Preserves off-screen virtualized headings while keeping live DOM elements and edits fresh.
   */
  function mergeOutlineHeadings(apiHeadings, domHeadings) {
    const safeApi = Array.isArray(apiHeadings) ? apiHeadings : [];
    const safeDom = Array.isArray(domHeadings) ? domHeadings : [];

    if (safeApi.length === 0) {
      // DOM heading rank is not comparable with an API block order.
      return safeDom.slice();
    }

    const domById = new Map();
    for (const dh of safeDom) {
      domById.set(dh.id, dh);
    }

    const merged = [];
    const seenIds = new Set();

    for (const ah of safeApi) {
      const live = domById.get(ah.id);
      merged.push({
        id: ah.id,
        level: live ? live.level : ah.level,
        text: live && live.text ? live.text : ah.text,
        orderIndex: ah.orderIndex,
        ratio: ah.ratio,
        el: live ? live.el : null,
      });
      seenIds.add(ah.id);
    }

    // Splice any brand-new DOM headings not yet present in the API snapshot near their live neighbor
    for (let i = 0; i < safeDom.length; i++) {
      const dh = safeDom[i];
      if (seenIds.has(dh.id)) continue;

      let insertIdx = merged.length;
      for (let prev = i - 1; prev >= 0; prev--) {
        const anchorIdx = merged.findIndex((m) => m.id === safeDom[prev].id);
        if (anchorIdx !== -1) {
          insertIdx = anchorIdx + 1;
          break;
        }
      }
      if (insertIdx === merged.length) {
        for (let next = i + 1; next < safeDom.length; next++) {
          const anchorIdx = merged.findIndex((m) => m.id === safeDom[next].id);
          if (anchorIdx !== -1) {
            insertIdx = anchorIdx;
            break;
          }
        }
      }

      merged.splice(insertIdx, 0, {
        id: dh.id,
        level: dh.level,
        text: dh.text,
        el: dh.el || null,
      });
      seenIds.add(dh.id);
    }

    return merged;
  }

  const api = {
    buildHeadingTree,
    filterHeadingTree,
    computeActiveHeadingId,
    computeOutlineLayout,
    formatNotionUuid,
    extractPageIdFromUrl,
    unwrapNotionBlock,
    outlineChildren,
    extractRichTextTitle,
    extractHeadingsFromRecordMap,
    mergeOutlineHeadings,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitOutlineParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
