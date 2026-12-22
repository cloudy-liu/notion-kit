<div align="center">

<img src="./docs/logo.svg" width="80" height="80" alt="NotionKit Logo" />

# NotionKit

**模块化 Notion 网页版效率增强套件（Chrome / Edge）—— 常驻目录 · 自定义栏宽 · 增强看图 · 完整版 Draw.io。**

[English](./README.md) · **简体中文**

[![Release](https://img.shields.io/github/v/release/cloudy-liu/notion-kit?color=2383E2&label=Release)](https://github.com/cloudy-liu/notion-kit/releases/latest)
[![Browser](https://img.shields.io/badge/Chrome%20%7C%20Edge-Manifest%20V3-2383E2)](https://github.com/cloudy-liu/notion-kit/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-64748B)](./LICENSE)

[下载最新 Release 压缩包](https://github.com/cloudy-liu/notion-kit/releases/latest)

</div>

---

### 右侧常驻目录 & 自定义栏宽

无边框融入 Notion 纸面，默认展示 4 级标题树（**H1 – H4**，可在更多设置中扩展到 **H1 – H6**）：支持折叠分支、筛选、拖拽调宽、滚动高亮定位，突破长文档虚拟滚动完整展示全页章节、单段 `ease-out` 顺滑定位，自动隐藏原生目录；支持 `760 / 960 / 1120 / 1360px` 全局栏宽（可 `680–1800px` 精细微调）与亮/暗主题同步。

<img src="./docs/screenshots/hero-outline-width.png" alt="亮色模式：常驻目录与自定义栏宽" />

<details>
  <summary>查看暗色模式效果</summary>
  <br />
  <img src="./docs/screenshots/dark-mode.png" alt="暗色模式同步" />
</details>

---

### 增强看图预览

双击任意图片进入沉浸预览：**点空白背景或 `Esc` 即关**、单击不乱缩放、**滚轮以指针为中心缩放（`25%–500%`）**、**拖拽平移**，工具栏提供 **适应 / 1:1**，识别到 Draw.io 图表一键直达编辑。

<img src="./docs/screenshots/image-lightbox.png" alt="增强看图预览" />

---

### 完整版 Draw.io 编辑器

悬停图表点右上角 **「编辑」**（或在看图预览点 **「编辑 Draw.io」**）打开完整 `embed.diagrams.net`：普通滚轮上下滑动、`Ctrl + 滚轮` 缩放，原地写回 SVG（`block_page_width: true`，桌面端 / 手机端零插件正常看）。默认开启 **后台静默预热与隐藏保活复用**：打开 Notion 后空闲时静默预热编辑器，点击编辑并行拉取 SVG 并复用已初始化实例，二次打开几乎秒开，同时提供分阶段加载进度与超时一键重载。**更多设置**可选编辑器界面（`Kennedy / Simple / Atlas / Min / Sketch`）、编辑器语言、纯白 / 自适应导出背景及是否开启后台预热；`Alt + Shift + D` 或把弹窗底部的空白图表拖进页面即可新建图表。

<img src="./docs/screenshots/drawio-editor.png" alt="完整版 Draw.io 编辑器" />

---

### 模块化控制面板 & 快捷键

所有模块独立开关；正文字体、代码字体与代码字号默认不修改，按需启用。**更多设置**可调目录层级（`H1 – H2` 至 `H1 – H6`，默认 `H1 – H4`）、目录宽度、隐藏原生右侧目录条，以及 Draw.io 界面、导出背景、编辑器语言与后台预热开关。

<table>
  <tr>
    <td width="300" align="center" valign="top">
      <img src="./docs/screenshots/popup-panel.png" width="276" alt="NotionKit 控制面板" />
    </td>
    <td valign="top">

| 功能 | 快捷键 / 操作 |
|---|---|
| 展开 / 收起目录 | `Alt + Shift + O` |
| 筛选目录章节 | 点目录右上角 🔍 |
| 调整目录宽度 | 拖动目录左边缘 |
| 增强看图预览 | 双击页面任意图片 |
| 退出看图预览 | 点击空白背景或 `Esc` |
| 缩放图片 | 滚轮，或 `+` / `-`（`0` 适应，`1` 1:1） |
| 编辑 Draw.io | 悬停点「编辑」或预览内按 `E` |
| 新建 Draw.io | `Alt + Shift + D`，或拖动弹窗底部空白图表到页面 |

</td>
  </tr>
</table>

---

### 安装（Chrome & Edge 通用）

1. 前往 [Releases](https://github.com/cloudy-liu/notion-kit/releases/latest) 下载 **`notion-kit-v*.zip`** 并解压到本地文件夹。
2. 打开 `chrome://extensions/`（Chrome）或 `edge://extensions/`（Edge）。
3. 开启 **开发者模式** → 点 **加载已解压的扩展程序** → 选择解压后的目录（含 `manifest.json`）。
4. 刷新 Notion 页面（`app.notion.com` / `www.notion.so`）即可生效。

---

<div align="center">

<sub>非官方开源项目 · 与 Notion Labs, Inc. 及 draw.io AG 无关 · <a href="./LICENSE">MIT License</a></sub>

</div>
