import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SVG_UTILS_SRC = fs.readFileSync(
  path.resolve(__dirname, '../src/features/drawio/svg-utils.js'),
  'utf8'
);
const MODAL_SRC = fs.readFileSync(
  path.resolve(__dirname, '../src/features/drawio/editor-modal.js'),
  'utf8'
);

function createClassList(el) {
  const set = new Set();
  const sync = () => {
    el._className = Array.from(set).join(' ');
  };
  return {
    add(...names) {
      for (const n of names) if (n) set.add(n);
      sync();
    },
    remove(...names) {
      for (const n of names) set.delete(n);
      sync();
    },
    toggle(name, force) {
      if (force === undefined) {
        if (set.has(name)) set.delete(name);
        else set.add(name);
      } else if (force) {
        set.add(name);
      } else {
        set.delete(name);
      }
      sync();
      return set.has(name);
    },
    contains(name) {
      return set.has(name);
    },
    _reset(str) {
      set.clear();
      for (const part of String(str || '').split(/\s+/)) {
        if (part) set.add(part);
      }
      sync();
    },
  };
}

function createFakeEnv() {
  const listeners = { message: new Set(), keydown: new Set() };
  const iframes = [];

  class FakeElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.id = '';
      this._className = '';
      this.classList = createClassList(this);
      this.attributes = new Map();
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.textContent = '';
      this.title = '';
      this.disabled = false;
      this.inert = false;
      this._events = new Map();
      this._shadow = null;
      this._innerHTML = '';
      if (this.tagName === 'IFRAME') {
        this.sentMessages = [];
        this.contentWindow = {
          postMessage: (data) => {
            this.sentMessages.push(JSON.parse(data));
          },
        };
        iframes.push(this);
      }
    }
    get className() {
      return this._className;
    }
    set className(v) {
      this.classList._reset(v);
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    addEventListener(type, fn) {
      if (!this._events.has(type)) this._events.set(type, new Set());
      this._events.get(type).add(fn);
    }
    click() {
      const handlers = this._events.get('click');
      if (handlers) for (const fn of handlers) fn({});
    }
    attachShadow() {
      this._shadow = new FakeElement('SHADOW');
      return this._shadow;
    }
    set innerHTML(html) {
      this._innerHTML = html;
      // Build the known modal widget subtree so querySelector works cleanly
      if (html.includes('nk-dialog')) {
        const map = {
          '.nk-dialog': new FakeElement('div'),
          '.nk-filename': new FakeElement('span'),
          '.nk-status': new FakeElement('span'),
          '.nk-meta-hint': new FakeElement('span'),
          '.nk-error-banner': new FakeElement('div'),
          '[data-action="save"]': new FakeElement('button'),
          '[data-action="save-exit"]': new FakeElement('button'),
          '[data-action="close"]': new FakeElement('button'),
          '[data-action="retry"]': new FakeElement('button'),
          '.nk-iframe': new FakeElement('iframe'),
          '.nk-loading': new FakeElement('div'),
          '.nk-spinner': new FakeElement('div'),
          '.nk-loading-text': new FakeElement('div'),
          '.nk-loading-sub': new FakeElement('div'),
          '.nk-loading-actions': new FakeElement('div'),
        };
        map['[data-action="save"]'].disabled = true;
        map['[data-action="save-exit"]'].disabled = true;
        this._queryMap = map;
      }
    }
    querySelector(sel) {
      if (this._queryMap && this._queryMap[sel]) return this._queryMap[sel];
      if (sel === 'link[data-nk-drawio-preconnect="1"]') {
        return (
          this.children.find(
            (c) => c.tagName === 'LINK' && c.getAttribute('data-nk-drawio-preconnect') === '1'
          ) || null
        );
      }
      return null;
    }
  }

  const head = new FakeElement('head');
  const body = new FakeElement('body');
  body.style.overflow = '';

  const document = {
    head,
    body,
    createElement: (tag) => new FakeElement(tag),
  };

  const windowObj = {
    addEventListener(type, fn) {
      if (listeners[type]) listeners[type].add(fn);
    },
    removeEventListener(type, fn) {
      if (listeners[type]) listeners[type].delete(fn);
    },
    emitFromIframe(iframe, payload) {
      const evt = { source: iframe.contentWindow, data: JSON.stringify(payload) };
      for (const fn of Array.from(listeners.message)) fn(evt);
    },
  };

  const sandbox = {
    window: windowObj,
    document,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    NotionKitDom: { isNotionDarkTheme: () => false },
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(SVG_UTILS_SRC, sandbox);
  vm.runInNewContext(MODAL_SRC, sandbox);

  return {
    modal: sandbox.NotionKitDrawioModal,
    svgUtils: sandbox.NotionKitDrawioSvg,
    document,
    window: windowObj,
    iframes,
    getBackdrop() {
      const host = document.body.children.find((c) => c.id === 'notion-kit-drawio-modal');
      if (!host || !host._shadow) return null;
      return host._shadow.children.find((c) => c.classList.contains('nk-backdrop')) || null;
    },
    getHost() {
      return document.body.children.find((c) => c.id === 'notion-kit-drawio-modal') || null;
    },
  };
}

const SAMPLE_SVG_A =
  '<svg xmlns="http://www.w3.org/2000/svg" content="&lt;mxfile&gt;&lt;diagram id=&quot;a&quot;&gt;A&lt;/diagram&gt;&lt;/mxfile&gt;"><g/></svg>';
const SAMPLE_SVG_B =
  '<svg xmlns="http://www.w3.org/2000/svg" content="&lt;mxfile&gt;&lt;diagram id=&quot;b&quot;&gt;B&lt;/diagram&gt;&lt;/mxfile&gt;"><g/></svg>';

test('prewarm boots dormant iframe, reuses it across open/close cycles, and swaps XML via action:load', () => {
  const env = createFakeEnv();
  const { modal, window: win, iframes, document } = env;

  const started = modal.prewarm({ enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' });
  assert.equal(started, true);
  assert.equal(iframes.length, 1);
  assert.equal(modal.getWarmState(), 'booting');
  assert.equal(env.getBackdrop().classList.contains('is-dormant'), true);
  assert.equal(env.getHost().inert, true);
  assert.ok(document.head.querySelector('link[data-nk-drawio-preconnect="1"]'));

  // Calling prewarm again with same instance settings is a no-op
  assert.equal(modal.prewarm({ enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' }), false);
  assert.equal(iframes.length, 1);

  // Draw.io completes configure -> init while hidden in background
  win.emitFromIframe(iframes[0], { event: 'configure' });
  assert.equal(modal.getWarmState(), 'configured');
  assert.equal(iframes[0].sentMessages[0].action, 'configure');

  win.emitFromIframe(iframes[0], { event: 'init' });
  assert.equal(modal.getWarmState(), 'ready');

  // Open diagram A -> reuses exact same iframe and sends action:load immediately
  modal.open({
    filename: 'diagram-a.drawio.svg',
    svgSource: SAMPLE_SVG_A,
    settings: { enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' },
    onSave: async () => {},
  });
  assert.equal(iframes.length, 1);
  assert.equal(modal.isOpen(), true);
  assert.equal(env.getBackdrop().classList.contains('is-dormant'), false);
  assert.equal(env.getHost().inert, false);

  const loadA = iframes[0].sentMessages.find((m) => m.action === 'load');
  assert.ok(loadA);
  assert.equal(loadA.title, 'diagram-a.drawio.svg');
  assert.ok(loadA.xml.includes('id="a"'));

  win.emitFromIframe(iframes[0], { event: 'load' });
  assert.equal(env.getBackdrop().querySelector('.nk-loading').classList.contains('is-hidden'), true);
  assert.equal(env.getBackdrop().querySelector('[data-action="save"]').disabled, false);

  // Close modal -> iframe stays alive in dormant mode (not removed from DOM)
  modal.close();
  assert.equal(modal.isOpen(), false);
  assert.equal(modal.getWarmState(), 'ready');
  assert.ok(env.getHost());
  assert.equal(env.getBackdrop().classList.contains('is-dormant'), true);
  assert.equal(env.getHost().inert, true);

  // Open diagram B -> still exact same iframe, immediately loads diagram B
  modal.open({
    filename: 'diagram-b.drawio.svg',
    svgSource: SAMPLE_SVG_B,
    settings: { enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' },
    onSave: async () => {},
  });
  assert.equal(iframes.length, 1);
  const loads = iframes[0].sentMessages.filter((m) => m.action === 'load');
  assert.equal(loads.length, 2);
  assert.equal(loads[1].title, 'diagram-b.drawio.svg');
  assert.ok(loads[1].xml.includes('id="b"'));

  modal.close();
  modal.destroyWarm();
});

test('parallel open via svgSourcePromise waits for both engine init and SVG fetch before sending load', async () => {
  const env = createFakeEnv();
  const { modal, window: win, iframes } = env;

  let resolveFetch;
  const svgSourcePromise = new Promise((resolve) => {
    resolveFetch = resolve;
  });

  modal.open({
    filename: 'pending.drawio.svg',
    svgSourcePromise,
    settings: { enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' },
    onSave: async () => {},
  });
  assert.equal(iframes.length, 1);

  // Engine reaches ready first while Notion SVG fetch is still in flight
  win.emitFromIframe(iframes[0], { event: 'configure' });
  win.emitFromIframe(iframes[0], { event: 'init' });
  assert.equal(iframes[0].sentMessages.filter((m) => m.action === 'load').length, 0);
  assert.equal(
    env.getBackdrop().querySelector('.nk-loading-text').textContent,
    '正在读取 Notion 图表数据…'
  );

  // SVG fetch completes -> immediately dispatches action:load
  resolveFetch({ svgSource: SAMPLE_SVG_A, filename: 'resolved-name.drawio.svg' });
  await new Promise((r) => setImmediate(r));

  try {
    const loads = iframes[0].sentMessages.filter((m) => m.action === 'load');
    assert.equal(loads.length, 1);
    assert.equal(loads[0].title, 'resolved-name.drawio.svg');
    assert.ok(loads[0].xml.includes('id="a"'));
  } finally {
    modal.close();
    modal.destroyWarm();
  }
});

test('disabling preload tears down dormant iframe and prevents keep-alive after close', () => {
  const env = createFakeEnv();
  const { modal, window: win, iframes } = env;

  modal.prewarm({ enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' });
  win.emitFromIframe(iframes[0], { event: 'init' });
  assert.equal(modal.getWarmState(), 'ready');

  // Turning off preload immediately releases dormant background iframe
  modal.syncSettings({ enabled: true, preload: false, ui: 'kennedy', lang: 'zh', background: 'white' });
  assert.equal(modal.getWarmState(), 'none');
  assert.equal(env.getHost(), null);

  // Opening manually still works on demand, and closing destroys iframe immediately
  modal.open({
    filename: 'adhoc.drawio.svg',
    svgSource: SAMPLE_SVG_A,
    settings: { enabled: true, preload: false, ui: 'kennedy', lang: 'zh', background: 'white' },
    onSave: async () => {},
  });
  assert.equal(iframes.length, 2);
  win.emitFromIframe(iframes[1], { event: 'init' });
  win.emitFromIframe(iframes[1], { event: 'load' });
  assert.equal(modal.isOpen(), true);

  modal.close();
  assert.equal(modal.getWarmState(), 'none');
  assert.equal(env.getHost(), null);
});

test('changing UI/lang/background rebuilds warm frame while changing border preserves it', () => {
  const env = createFakeEnv();
  const { modal, window: win, iframes } = env;

  modal.prewarm({ enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white', border: 16 });
  win.emitFromIframe(iframes[0], { event: 'init' });

  // Border-only change keeps the warm iframe intact
  modal.syncSettings({ enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white', border: 32 });
  assert.equal(iframes.length, 1);
  assert.equal(modal.getWarmState(), 'ready');

  // Switching UI to simple rebuilds the warm iframe
  modal.syncSettings({ enabled: true, preload: true, ui: 'simple', lang: 'zh', background: 'white', border: 32 });
  assert.equal(iframes.length, 2);
  assert.equal(modal.getWarmState(), 'booting');
  assert.ok(iframes[1].src.includes('ui=simple'));

  modal.destroyWarm();
});

test('stale load ack from rapidly closed diagram does not reveal next diagram prematurely and load errors surface cleanly', () => {
  const env = createFakeEnv();
  const { modal, window: win, iframes } = env;

  modal.prewarm({ enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' });
  win.emitFromIframe(iframes[0], { event: 'init' });

  // Open A (load #1 sent), close BEFORE draw.io acks load #1
  modal.open({
    filename: 'a.drawio.svg',
    svgSource: SAMPLE_SVG_A,
    settings: { enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' },
    onSave: async () => {},
  });
  modal.close();

  // Open B (load #2 sent)
  modal.open({
    filename: 'b.drawio.svg',
    svgSource: SAMPLE_SVG_B,
    settings: { enabled: true, preload: true, ui: 'kennedy', lang: 'zh', background: 'white' },
    onSave: async () => {},
  });

  // Late ack for load #1 must be ignored
  win.emitFromIframe(iframes[0], { event: 'load' });
  assert.equal(env.getBackdrop().querySelector('.nk-loading').classList.contains('is-hidden'), false);
  assert.equal(env.getBackdrop().querySelector('[data-action="save"]').disabled, true);

  // Ack for load #2 with an error surfaces error UI instead of enabling save
  win.emitFromIframe(iframes[0], { event: 'load', error: 'Corrupt XML' });
  assert.equal(env.getBackdrop().querySelector('.nk-loading').classList.contains('is-hidden'), false);
  assert.equal(env.getBackdrop().querySelector('[data-action="save"]').disabled, true);
  assert.ok(env.getBackdrop().querySelector('.nk-error-banner').textContent.includes('Corrupt XML'));

  modal.close();
  modal.destroyWarm();
});
