/**
 * NotionKit MV3 Background Service Worker
 * Handles CORS-free asset reads/writes for Notion CDN & S3 attachment URLs
 * (content scripts inherit the web page's CORS rules and cannot directly fetch
 * img.notionusercontent.com or 302-redirected S3 signed URLs).
 */
'use strict';

const ALLOWED_HOST_SUFFIXES = [
  'notion.so',
  'notion.com',
  'notion.site',
  'notionusercontent.com',
  'notion-static.com',
  'amazonaws.com',
];

function isAllowedAssetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  if (sender && sender.id && sender.id !== chrome.runtime.id) return false;

  if (msg.type === 'nk:fetchText') {
    const url = msg.url;
    if (!isAllowedAssetUrl(url)) {
      sendResponse({ ok: false, error: 'Disallowed URL host' });
      return false;
    }

    const credentials = msg.credentials === 'include' ? 'include' : 'omit';
    fetch(url, { method: 'GET', credentials, redirect: 'follow' })
      .then(async (res) => {
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status, error: `HTTP ${res.status}` });
          return;
        }
        const text = await res.text();
        sendResponse({ ok: true, status: res.status, text });
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
      });
    return true;
  }

  if (msg.type === 'nk:putSvg') {
    const url = msg.url;
    if (!isAllowedAssetUrl(url)) {
      sendResponse({ ok: false, error: 'Disallowed upload URL host' });
      return false;
    }

    const headers = Object.assign({ 'Content-Type': 'image/svg+xml' }, msg.headers || {});
    const body = new TextEncoder().encode(String(msg.svgText || ''));
    fetch(url, { method: 'PUT', headers, body })
      .then((res) => {
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status, error: `HTTP ${res.status}` });
          return;
        }
        sendResponse({ ok: true, status: res.status });
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
      });
    return true;
  }

  return false;
});
