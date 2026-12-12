<div align="center">

<img src="./docs/logo.svg" width="80" height="80" alt="NotionKit Logo" />

# NotionKit

**Modular Chrome & Edge extension for Notion Web — Sticky Outline, Custom Width, Image Lightbox & Full Draw.io Studio.**

**English** · [简体中文](./README.zh-CN.md)

[![Release](https://img.shields.io/github/v/release/cloudy-liu/notion-kit?color=2383E2&label=Release)](https://github.com/cloudy-liu/notion-kit/releases/latest)
[![Browser](https://img.shields.io/badge/Chrome%20%7C%20Edge-Manifest%20V3-2383E2)](https://github.com/cloudy-liu/notion-kit/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-64748B)](./LICENSE)

[Download Latest Release (ZIP)](https://github.com/cloudy-liu/notion-kit/releases/latest)

</div>

---

### Sticky Outline & Custom Page Width

Always-visible right-side TOC (works across Notion's virtualized long pages, smooth `ease-out` jump, auto-hides native TOC) paired with global comfortable page widths (`760 / 960 / 1120 / 1360px`) and native Light/Dark sync.

<img src="./docs/screenshots/hero-outline-width.png" alt="Light Mode: Sticky Outline and Custom Width" />

<details>
  <summary>Dark Mode Preview</summary>
  <br />
  <img src="./docs/screenshots/dark-mode.png" alt="Dark Mode Sync" />
</details>

---

### Enhanced Image Lightbox

Double-click any image to inspect smoothly: **click dark backdrop or `Esc` to close**, cursor-centered **wheel zoom (`25%–500%`)**, **drag to pan**, zero zoom-loop, and one-click **Edit Draw.io** handoff.

<img src="./docs/screenshots/image-lightbox.png" alt="Enhanced Image Lightbox" />

---

### Full Draw.io Studio

Hover **`Edit`** on any `.drawio.svg` diagram (or click from Lightbox) to launch full `embed.diagrams.net` with wheel vertical scrolling, `Ctrl + Wheel` zoom, and responsive white-background in-place save (`block_page_width: true`).

<img src="./docs/screenshots/drawio-editor.png" alt="Full Draw.io Studio Modal" />

---

### Modular Popup & Shortcuts

Every module toggles independently. Body font, code font, and code size remain untouched by default.

<table>
  <tr>
    <td width="300" align="center" valign="top">
      <img src="./docs/screenshots/popup-panel.png" width="276" alt="NotionKit Control Panel" />
    </td>
    <td valign="top">

| Action | Shortcut / Gesture |
|---|---|
| Toggle Outline | `Alt + Shift + O` |
| Filter Outline | Click 🔍 in Outline header |
| Resize Outline | Drag Outline left border |
| Inspect Image | Double-click any image |
| Close Lightbox | Click backdrop or `Esc` |
| Edit Draw.io | Hover `Edit` or press `E` in Lightbox |
| New Draw.io | `Alt + Shift + D` |

</td>
  </tr>
</table>

---

### Install (Chrome & Edge)

1. Download **`notion-kit-v*.zip`** from [Releases](https://github.com/cloudy-liu/notion-kit/releases/latest) and unzip it.
2. Open `chrome://extensions/` (Chrome) or `edge://extensions/` (Edge).
3. Enable **Developer mode** → click **Load unpacked** → select the unzipped folder (`manifest.json`).
4. Refresh Notion (`app.notion.com` / `www.notion.so`).

---

<div align="center">

<sub>Unofficial open-source project · Not affiliated with Notion Labs, Inc. or draw.io AG · <a href="./LICENSE">MIT License</a></sub>

</div>
