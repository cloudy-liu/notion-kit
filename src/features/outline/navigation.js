/**
 * Smooth, cancellable heading navigation for NotionKit's Sticky Outline.
 * - Single-stage cubic ease-out scroll (140-260ms) with immediate first-frame response.
 * - Velocity-continuous mid-flight retargeting when Notion shifts layout during scroll.
 * - Teleport-then-glide for ultra-far / virtualized unmounted sections without ever
 *   using View Transitions (so the right-side Outline stays rock-solid visible and text
 *   never zooms or blurs).
 */
(function initOutlineNavigation(root) {
  'use strict';

  const OFFSET = 24;
  const TIMEOUT = 1800;
  const SETTLE_IDLE_MS = 480;
  const FAR_SCREENS = 3.5;
  const APPROACH_SCREENS = 1.05;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function easeOutCubic(t) {
    const u = 1 - clamp(t, 0, 1);
    return 1 - u * u * u;
  }

  function computeGlideDuration(distance, viewportHeight) {
    const screens = Math.abs(distance) / Math.max(1, viewportHeight);
    return Math.round(clamp(140 + 55 * Math.log2(1 + screens), 140, 260));
  }

  /**
   * Adjust an in-flight ease-out glide when the destination moves mid-scroll
   * (e.g., lazy images or virtualized blocks shifting document height),
   * keeping current scroll position continuous without slamming velocity to zero.
   */
  function retargetGlide(anim, currentTop, newGoal, now, viewportHeight) {
    const progress = clamp((now - anim.start) / Math.max(1, anim.duration), 0, 1);
    const eased = easeOutCubic(progress);
    const shift = Math.abs(newGoal - anim.goal);

    if (progress < 0.82 && eased < 0.96 && shift <= Math.max(240, viewportHeight * 0.45)) {
      const virtualFrom = (currentTop - newGoal * eased) / (1 - eased);
      return {
        ...anim,
        from: virtualFrom,
        goal: newGoal,
      };
    }

    const duration =
      progress >= 0.82 && shift < 240
        ? Math.round(clamp(90 + shift * 0.2, 90, 140))
        : computeGlideDuration(Math.abs(newGoal - currentTop), viewportHeight);

    return {
      from: currentTop,
      goal: newGoal,
      start: now,
      duration,
    };
  }

  // Use nearby mounted blocks to project an unmounted block's position.
  // If the projection overshoots, interpolate between known blocks on either side.
  function projectTop(order, first, last, before, after, fallback) {
    if (before && after && after.top > before.top) {
      return before.top + ((after.top - before.top) * (order - before.order)) / (after.order - before.order);
    }
    if (first && last && last.order > first.order && last.top > first.top) {
      return first.top + ((last.top - first.top) * (order - first.order)) / (last.order - first.order);
    }
    return fallback;
  }

  function isEventInsideOutline(evt) {
    const dom = root.NotionKitDom;
    if (dom && evt.target && dom.isOwnUiNode(evt.target)) return true;
    if (typeof evt.composedPath === 'function') {
      for (const node of evt.composedPath()) {
        if (node && node.id === 'notion-kit-outline-root') return true;
      }
    }
    return false;
  }

  function create({ getBlocks, getOrder, onFinish }) {
    let current = null;
    let flashed = null;
    let flashTimer;

    function clearFlash() {
      clearTimeout(flashTimer);
      flashed?.classList.remove('nk-heading-flash');
      flashed = null;
    }

    function cancel({ silent = false } = {}) {
      if (current) current.finish(null, { silent });
    }

    function jump(target, scroller, totalBlocks) {
      clearFlash();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const controller = new AbortController();
      const options = { passive: true, capture: true, signal: controller.signal };
      const order = target.orderIndex;
      let before = null;
      let after = null;
      let frame = 0;
      let animation = null;
      let lastProbe = null;
      let probeCount = 0;
      let idleTimer = null;
      const timer = setTimeout(() => cancel(), TIMEOUT);

      function clearIdle() {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
      }

      function finish(el, { silent = false } = {}) {
        clearTimeout(timer);
        clearIdle();
        cancelAnimationFrame(frame);
        frame = 0;
        controller.abort();
        current = null;
        if (el && !reduced) {
          flashed = el;
          el.classList.add('nk-heading-flash');
          flashTimer = setTimeout(clearFlash, 780);
        }
        if (!silent) {
          onFinish(el);
        }
      }

      function interrupt(evt) {
        if (isEventInsideOutline(evt)) return;
        if (
          evt.type === 'keydown' &&
          !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(evt.key)
        ) {
          return;
        }
        cancel();
      }

      function schedule() {
        if (!frame && !controller.signal.aborted) {
          frame = requestAnimationFrame(step);
        }
      }

      function setScrollTop(top) {
        scroller.scrollTo({ top, behavior: 'instant' });
      }

      function startGlide(goal, now, max) {
        const currentTop = scroller.scrollTop;
        const delta = goal - currentTop;
        const absDelta = Math.abs(delta);
        if (absDelta < 1) return false;

        if (reduced) {
          setScrollTop(goal);
          return false;
        }

        const vh = Math.max(1, scroller.clientHeight);
        let from = currentTop;

        // For ultra-far jumps (> 3.5 screens), hop to the destination neighborhood first
        // so we don't strobe through dozens of screens, then glide smoothly into place.
        if (absDelta > vh * FAR_SCREENS) {
          const approach = Math.round(vh * APPROACH_SCREENS);
          from = Math.round(clamp(goal - Math.sign(delta) * approach, 0, max));
          setScrollTop(from);
        }

        const duration = computeGlideDuration(Math.abs(goal - from), vh);
        animation = { from, goal, start: now, duration };
        return true;
      }

      function seek(viewTop, max, now) {
        if (!Number.isFinite(order)) return finish(null);

        let first = null;
        let last = null;
        let minHeight = Infinity;
        let maxHeight = 0;
        for (const [id, el] of getBlocks()) {
          const index = getOrder(id);
          if (!Number.isFinite(index)) continue;
          const rect = el.getBoundingClientRect();
          const y = rect.top - viewTop;
          if (!rect.height || y + rect.height <= 0 || y >= scroller.clientHeight) continue;
          if (el.querySelector('[data-block-id]')) continue;
          minHeight = Math.min(minHeight, rect.height);
          maxHeight = Math.max(maxHeight, rect.height);
          const sample = { order: index, top: y + scroller.scrollTop, height: rect.height };
          if (!first || index < first.order) first = sample;
          if (!last || index > last.order) last = sample;
        }

        // Wait for Notion to mount blocks before retrying on an unchanged window.
        if (!first && lastProbe !== null) return;
        if (first && first.order <= order && order <= last.order) {
          // Target's order is already inside the visible window but the block didn't mount (e.g., deleted/missing).
          if (!idleTimer) {
            idleTimer = setTimeout(() => cancel(), SETTLE_IDLE_MS);
          }
          return;
        }
        if (last && last.order < order && (!before || last.order > before.order)) before = last;
        if (first && first.order > order && (!after || first.order < after.order)) after = first;

        const mixed = maxHeight > minHeight * 3;
        const low = before ? before.top + before.height : 0;
        const high = after ? after.top : scroller.scrollHeight;
        const firstUnknown = before ? before.order + 1 : 1;
        const end = after ? after.order : totalBlocks;
        const fraction = (order - firstUnknown) / Math.max(1, end - firstUnknown);
        const fallback = low + (high - low) * fraction;
        const estimate = projectTop(order, first, last, before, after, fallback);
        const probe = mixed || estimate < low || estimate > high ? fallback : estimate;

        // If the estimated destination is within ~3.5 screens on the first probe,
        // glide smoothly from the current scroll position instead of teleporting;
        // once Notion mounts the target mid-flight, retargetGlide locks onto it seamlessly.
        const rawTarget = Math.round(clamp(probe - OFFSET, 0, max));
        const vh = Math.max(1, scroller.clientHeight);
        if (!reduced && probeCount === 0 && Math.abs(rawTarget - scroller.scrollTop) <= vh * FAR_SCREENS) {
          if (Math.abs(rawTarget - scroller.scrollTop) < 1) {
            if (!idleTimer) idleTimer = setTimeout(() => cancel(), SETTLE_IDLE_MS);
            return;
          }
          clearIdle();
          lastProbe = rawTarget;
          probeCount++;
          const duration = computeGlideDuration(Math.abs(rawTarget - scroller.scrollTop), vh);
          animation = { from: scroller.scrollTop, goal: rawTarget, start: now - 12, duration };
          const firstNext = animation.from + (rawTarget - animation.from) * easeOutCubic(clamp(12 / duration, 0, 0.25));
          setScrollTop(firstNext);
          schedule();
          return;
        }

        // For ultra-far virtualized jumps, hop slightly ahead of target on first probe so once
        // Notion mounts it, we finish with a short forward ease-out settle (zero backwards twitch).
        const dir = probe >= scroller.scrollTop ? 1 : -1;
        const lead =
          reduced || probeCount > 0 ? 0 : Math.min(dir > 0 ? 110 : 88, Math.round(vh * 0.14));
        const top = Math.round(clamp(probe - OFFSET - dir * lead, 0, max));

        if (top === lastProbe || Math.abs(top - scroller.scrollTop) < 1) {
          if (!idleTimer) {
            idleTimer = setTimeout(() => cancel(), SETTLE_IDLE_MS);
          }
          return;
        }

        clearIdle();
        lastProbe = top;
        probeCount++;
        setScrollTop(top);
        schedule();
      }

      function step(now) {
        frame = 0;
        if (controller.signal.aborted || !scroller.isConnected) return finish(null);

        const el =
          getBlocks().get(target.id) ||
          (target.id.startsWith('nk-h-') && target.el?.isConnected && target.el);
        const viewTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
        const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        const top = scroller.scrollTop;
        const goal =
          el && el.getClientRects().length
            ? clamp(top + el.getBoundingClientRect().top - viewTop - OFFSET, 0, max)
            : null;

        if (goal !== null) {
          clearIdle();
        }

        if (goal !== null && Math.abs(goal - top) < 1 && !animation) {
          return finish(el);
        }

        if (animation) {
          if (goal !== null && Math.abs(goal - animation.goal) > 2) {
            animation = retargetGlide(animation, top, goal, now, scroller.clientHeight);
          }
          const targetGoal = goal ?? animation.goal;
          const progress = clamp((now - animation.start) / Math.max(1, animation.duration), 0, 1);
          const eased = easeOutCubic(progress);
          const next = animation.from + (targetGoal - animation.from) * eased;
          setScrollTop(next);

          if (progress >= 1 || Math.abs(targetGoal - next) < 0.75) {
            setScrollTop(targetGoal);
            animation = null;
            if (el) return finish(el);
          }
          schedule();
          return;
        }

        if (goal !== null) {
          const started = startGlide(goal, now, max);
          if (!started) return finish(el);
          // Immediately advance frame 1 slightly if we were already on a rAF tick,
          // ensuring zero sluggish dead-frame feel.
          const firstProgress = clamp(12 / Math.max(1, animation.duration), 0, 0.25);
          const firstNext = animation.from + (animation.goal - animation.from) * easeOutCubic(firstProgress);
          animation.start = now - 12;
          setScrollTop(firstNext);
          schedule();
          return;
        }

        seek(viewTop, max, now);
      }

      current = { finish, schedule };
      for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(event, interrupt, options);
      }
      // Schedule on the next animation frame so synchronous click handlers finish cleanly
      // and the first visual frame starts moving immediately.
      schedule();
    }

    return {
      jump,
      cancel,
      isActive: () => current !== null,
      onMount: () => current?.schedule(),
    };
  }

  const api = {
    create,
    easeOutCubic,
    computeGlideDuration,
    retargetGlide,
    projectTop,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NotionKitOutlineNavigation = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
