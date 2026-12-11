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

  const api = {
    buildHeadingTree,
    filterHeadingTree,
    computeActiveHeadingId,
    computeOutlineLayout,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitOutlineParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
