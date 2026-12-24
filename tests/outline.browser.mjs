// Optional integration test: run from the repo root with Playwright and Chromium.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const scripts = JSON.parse(readFileSync('manifest.json')).content_scripts[0].js.filter(
  (path) => path.startsWith('src/core/') || path.includes('/outline/')
);

async function setup(page, mode) {
  await page.setContent(`
    <style>
      body { margin: 0 }
      .notion-frame { position: relative; height: 800px }
      .notion-scroller { height: 800px; overflow: auto; overflow-anchor: none }
      .notion-page-content { position: relative; width: 850px }
      .notion-page-content > div { position: absolute; left: 0; right: 0 }
    </style>
    <div class="notion-frame" data-block-id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa">
      <div class="notion-scroller vertical"><div class="notion-page-content"></div></div>
    </div>`);
  await page.addStyleTag({ path: 'src/content.css' });
  await page.evaluate((mode) => {
    const root = document.querySelector('.notion-frame').dataset.blockId;
    const block = { [root]: { id: root, type: 'page', content: [] } };
    const scroller = document.querySelector('.notion-scroller');
    const doc = document.querySelector('.notion-page-content');
    let height = 0;
    const items = Array.from({ length: 200 }, (_, i) => {
      const id = 'bbbbbbbb-bbbb-bbbb-bbbb-' + String(i).padStart(12, '0');
      let size = i < 100 ? 220 : 20;
      if (mode === 'tall') size = i === 31 ? 8000 : 45;
      if (mode === 'up') size = i % 8 === 0 ? 600 : 52;
      if (mode === 'near') size = 40;
      const heading = mode !== 'empty' && (mode === 'stale' ? i === 0 || i === 100 : i % 20 === 0);
      block[root].content.push(id);
      block[id] = { id, type: heading ? 'header' : 'text', properties: { title: [['B' + i]] } };
      height += size;
      return { id, heading, top: height - size, size, i };
    });
    doc.style.height = height + 'px';
    let full = mode === 'mounted' || mode === 'stale' || mode === 'near';
    function render() {
      const y = scroller.scrollTop;
      for (const { id, heading, top, size, i } of items) {
        const existing = document.getElementById(id);
        const pinned = mode === 'pinned' && i === 100;
        if (!full && !pinned && (top + size < y - 150 || top > y + 950 || (mode === 'missing' && i === 100))) {
          existing?.remove();
        } else if (!existing) {
          const el = document.createElement('div');
          el.id = el.dataset.blockId = id;
          el.className = heading ? 'notion-header-block' : 'notion-text-block';
          el.style.cssText = 'top:' + top + 'px;height:' + size + 'px';
          el.textContent = 'B' + i;
          doc.append(el);
        }
      }
    }
    render();
    scroller.addEventListener('scroll', () => {
      if (mode === 'held') return;
      if (mode === 'delayed' || mode === 'pinned') setTimeout(render, 120);
      else render();
    });
    if (mode === 'up') scroller.scrollTop = scroller.scrollHeight;
    window.fetch = async () => ({ ok: true, json: async () => ({ recordMap: { block } }) });
    window.fixture = {
      scroller,
      render,
      unmount() { full = false; render(); },
      button(i) {
        return document.querySelector('#notion-kit-outline-root')?.shadowRoot.querySelector('[title="B' + i + '"]');
      },
      active() {
        return document.querySelector('#notion-kit-outline-root')?.shadowRoot.querySelector('.is-active .nk-item-btn')?.title;
      },
      goal(i) { return Math.min(height - scroller.clientHeight, Math.max(0, items[i].top - 24)); },
    };
  }, mode);
  for (const path of scripts) await page.addScriptTag({ path });
  await page.evaluate(() => {
    fixture.savedWidths = [];
    window.feature = NotionKitOutlineFeature.create({}, {
      onWidthPersist: (width) => fixture.savedWidths.push(width),
    });
  });
  if (mode === 'empty') {
    await page.waitForSelector('#notion-kit-outline-root', { state: 'attached' });
    return;
  }
  await page.waitForFunction(() => fixture.button(100), null, { timeout: 2500 });
  if (mode === 'stale') {
    await page.evaluate(() => fixture.unmount());
    await page.waitForTimeout(300);
  }
}

test('native scrollbars stay isolated from page CSS and center the open and collapsed layouts', async (t) => {
  // Playwright hides scrollbars by default, masking the classic gutter on Windows.
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
  await setup(page, 'mounted');
  const nativeWidth = await page.evaluate(() => NotionKitDom.measureNativeScrollbarWidth());
  await page.addStyleTag({ content: `
    ::-webkit-scrollbar { display: none; width: 37px; background: red }
    .notion-page-content { margin: 0 auto }
  ` });
  assert.equal(await page.evaluate(() => NotionKitDom.measureNativeScrollbarWidth()), nativeWidth);

  for (const open of [true, false]) {
    if (!open) {
      await page.evaluate(() => {
        feature.handleMessage({ type: 'nk:toggleOutline' });
        document.body.classList.add('dark');
      });
    }
    const layout = await page.evaluate(() => {
      const { scroller } = fixture;
      const rect = scroller.getBoundingClientRect();
      const content = scroller.firstElementChild.getBoundingClientRect();
      return {
        pushed: document.documentElement.classList.contains('nk-outline-push'),
        classic: document.documentElement.classList.contains('nk-classic-scrollbar'),
        gutter: getComputedStyle(scroller).scrollbarGutter,
        background: getComputedStyle(scroller, '::-webkit-scrollbar').backgroundColor,
        thumb: getComputedStyle(scroller, '::-webkit-scrollbar-thumb').backgroundColor,
        reserved: scroller.offsetWidth - scroller.clientWidth,
        drift: content.left + content.width / 2 - rect.left - rect.width / 2,
      };
    });
    assert.equal(layout.pushed, open);
    assert.equal(layout.classic, nativeWidth > 0);
    if (nativeWidth > 0) {
      assert.equal(layout.gutter, 'stable both-edges');
      assert.equal(layout.background, 'rgba(0, 0, 0, 0)');
      assert.equal(layout.thumb, open ? 'rgba(55, 53, 47, 0.16)' : 'rgba(255, 255, 255, 0.18)');
      assert.equal(layout.reserved, 12);
      assert.equal(layout.drift, 0);
    } else {
      assert.equal(layout.gutter, 'auto');
    }
  }
  await page.evaluate(() => feature.updateSettings({ enabled: false }));
  assert.equal(await page.evaluate(() => getComputedStyle(fixture.scroller).scrollbarGutter), 'auto');

  const empty = await browser.newPage();
  await setup(empty, 'empty');
  assert.equal(await empty.evaluate(() => getComputedStyle(fixture.scroller).scrollbarGutter), 'auto');
});

test('outline scrollbar and resize interactions in Chrome', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  t.after(() => browser.close());

  await t.test('rechecks native scrollbars on resize and clears styles for overlay scrollbars', async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await setup(page, 'mounted');
    await page.evaluate(() => {
      NotionKitDom.measureNativeScrollbarWidth = () => 17;
      window.dispatchEvent(new Event('resize'));
    });
    await page.waitForSelector('html.nk-classic-scrollbar');
    await page.evaluate(() => {
      NotionKitDom.measureNativeScrollbarWidth = () => 0;
      window.dispatchEvent(new Event('resize'));
    });
    await page.waitForSelector('html:not(.nk-classic-scrollbar)');
    assert.equal(await page.evaluate(() => getComputedStyle(fixture.scroller).scrollbarGutter), 'auto');
  });

  await t.test('resize ignores secondary buttons and restores page styles on release and blur', async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await setup(page, 'mounted');
    await page.addStyleTag({ content: '.notion-page-content { cursor: text; user-select: text }' });
    const handle = page.locator('.nk-resize-handle');
    const styles = () => page.evaluate(() => {
      const { cursor, userSelect } = getComputedStyle(fixture.scroller.firstElementChild);
      return [cursor, userSelect];
    });
    await handle.hover();
    await page.mouse.down({ button: 'right' });
    assert.deepEqual(await styles(), ['text', 'text']);
    await page.mouse.up({ button: 'right' });

    const { x, y } = await handle.boundingBox();
    await page.mouse.move(x + 2, y + 8);
    await page.mouse.down();
    await page.mouse.click(x + 2, y + 8, { button: 'right' });
    await page.mouse.move(x - 38, y + 8);
    assert.deepEqual(await styles(), ['col-resize', 'none']);
    await page.mouse.up();
    assert.deepEqual(await styles(), ['text', 'text']);
    assert.deepEqual(await page.evaluate(() => fixture.savedWidths), [280]);

    await handle.hover();
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.mouse.up();
    assert.deepEqual(await styles(), ['text', 'text']);
    assert.deepEqual(await page.evaluate(() => fixture.savedWidths), [280, 280]);

    await handle.hover();
    await page.mouse.down();
    await page.mouse.move(x - 80, y + 8);
    await page.evaluate(() => feature.updateSettings({ enabled: false }));
    await page.mouse.up();
    assert.deepEqual(await styles(), ['text', 'text']);
    assert.deepEqual(await page.evaluate(() => fixture.savedWidths), [280, 280]);
  });
});

test('outline navigation in Chrome', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  t.after(() => browser.close());

  await t.test('keeps right-side Outline visible and never triggers View Transition zoom', async (t) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
    t.after(() => page.close());
    await setup(page, 'virtual');
    const checks = await page.evaluate(async () => {
      let sawViewTransition = false;
      let outlineEverHidden = false;
      fixture.button(100).click();
      const start = performance.now();
      while (performance.now() - start < 450) {
        await new Promise(requestAnimationFrame);
        if (document.activeViewTransition || document.documentElement.hasAttribute('data-nk-jump')) {
          sawViewTransition = true;
        }
        const panel = document.querySelector('#notion-kit-outline-root')?.shadowRoot.querySelector('.nk-outline');
        if (!panel || getComputedStyle(panel).display === 'none') {
          outlineEverHidden = true;
        }
      }
      return { sawViewTransition, outlineEverHidden };
    });
    assert.equal(checks.sawViewTransition, false);
    assert.equal(checks.outlineEverHidden, false);
  });

  await t.test('rapid re-click inside Outline does not flicker active heading on pointerdown', async (t) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
    t.after(() => page.close());
    await setup(page, 'near');
    const titles = await page.evaluate(async () => {
      const seen = [];
      fixture.button(60).click();
      seen.push(fixture.active());
      await new Promise((r) => setTimeout(r, 40));
      fixture.button(20).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      await new Promise((r) => setTimeout(r, 20));
      seen.push(fixture.active());
      fixture.button(20).click();
      seen.push(fixture.active());
      return seen;
    });
    assert.deepEqual(titles, ['B60', 'B60', 'B20']);
  });

  for (const mode of ['near', 'mounted', 'virtual', 'pinned', 'stale', 'delayed', 'tall', 'up', 'bottom', 'reduced', 'reclick', 'cancel', 'missing']) {
    await t.test(mode, async (t) => {
      const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
      t.after(() => page.close());
      if (mode === 'reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
      await setup(page, mode);
      const result = await page.evaluate(async (mode) => {
        const { scroller, active, button, goal } = fixture;
        const frames = [];
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const start = performance.now();
        const initial = mode === 'bottom' ? 180 : mode === 'near' ? 40 : 100;
        const from = scroller.scrollTop;
        button(initial).click();
        const firstMove = scroller.scrollTop - from;
        if (mode === 'reclick' || mode === 'cancel') {
          await wait(55);
          if (mode === 'reclick') button(20).click();
          else {
            scroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -500 }));
            scroller.scrollTop = 500;
          }
        }
        const target = mode === 'reclick' ? 20 : initial;
        const expected = mode === 'cancel' ? 500 : goal(target);
        const duration = mode === 'missing' ? 900 : 550;
        while (performance.now() - start < duration) {
          await new Promise(requestAnimationFrame);
          frames.push({
            at: performance.now() - start,
            top: scroller.scrollTop,
            title: active(),
          });
        }
        return {
          firstMove,
          error: Math.abs(expected - scroller.scrollTop),
          active: active(),
          target: 'B' + target,
          titles: [...new Set(frames.map((f) => f.title))],
          positions: new Set(frames.map((f) => Math.round(f.top))).size,
          flash: document.querySelector('.nk-heading-flash')?.textContent,
        };
      }, mode);

      if (mode === 'missing') {
        assert.ok(result.active && result.active !== result.target, JSON.stringify(result));
        assert.equal(result.flash, undefined);
        return;
      }
      assert.ok(result.error <= 1, JSON.stringify(result));
      if (mode === 'cancel') {
        assert.equal(result.active, 'B0');
        assert.equal(result.flash, undefined);
      } else {
        assert.deepEqual(result.titles, [result.target]);
        if (mode === 'reduced') assert.ok(result.positions <= 2);
        else {
          assert.equal(result.flash, result.target);
          if (mode !== 'reclick') {
            assert.equal(result.firstMove, 0, 'click must schedule rAF instead of blocking synchronously');
            assert.ok(result.positions >= 3, JSON.stringify(result));
          }
        }
      }
    });
  }
});
