# Notion Draw.io Studio

> 在 Chrome 中为 Notion 提供**完整版 draw.io 桌面级编辑体验**，同时保持原生 `.drawio.svg` 图片块的**正常全貌预览、白底防透底重影、双击进入编辑**。

*(Unofficial open-source Chrome extension — not affiliated with Notion Labs, Inc. or draw.io AG / JGraph Ltd.)*

---

## 为什么做这个项目？

官方的 `draw.io for Notion` 扩展虽然支持把 `.drawio.svg` 存进 Notion 页面，但日常高频画架构图时有几个明显痛点：

1. **编辑器过于简陋**：官方扩展硬编码了 `embedInline=1` 极简白板模式，隐藏了左侧完整的图形搜索、便笺本、通用/杂项/高级/基本/箭头/UML 图形库与顶部菜单工具栏。
2. **保存后容易变超大裁切图**：写回 Notion 时设置 `block_preserve_scale: false` 且未补齐合理块宽，刷新后图表容易被放大裁切、看不到全貌。
3. **单击误触编辑**：阅读笔记时点一下图片就会弹出编辑器，而不是双击才进入编辑。
4. **透明画布透底重影**：透明背景 SVG 在 Notion 点击放大浮层（Lightbox）或深色模式下会出现底层文字重影、黑色连线不可读。

**Notion Draw.io Studio** 针对以上痛点从零干净实现：

- **查看模式（零干扰、全端正常全貌）**：页面内就是 Notion 原生 SVG 图片块，写回时严格保持 `block_preserve_scale: true` + 精确 `block_width` 与 `block_aspect_ratio`，告别超大裁切；默认导出不透明纯白底板（也支持切换为亮/暗色自适应），**Notion 桌面端、手机端无需任何插件也能清晰完整查看**。
- **编辑模式（双击直达完整版 draw.io）**：单击保留 Notion 原有选中与查看体验，**双击任意 `.drawio.svg` 图块**（或点击左下角悬浮提示条）即弹出 96% 视口大弹窗，加载完整 `embed.diagrams.net` 桌面界面（默认 `ui=kennedy` 中文版，完整图形库 + 便笺本 + 右侧格式面板）。
- **即时保存写回**：支持 **保存（不退出继续画，`Ctrl+S`）** 和 **保存并退出**，导出为自包含 `<mxfile>` 源码的 `xmlsvg` 并原地更新当前 Notion 图片块，退出瞬间刷新成最新图表。
- **一键新建图表**：点击工具栏图标里的 **「＋ 新建 Draw.io 图表」**（或按快捷键 `Alt+Shift+D`，也支持拖拽空白图表到指定行），自动上传空白 `.drawio.svg` 并直接弹出完整编辑器。
- **零后台常驻开销**：纯 Chrome Manifest V3 扩展，无后端服务器、无第三方图床、无常驻空闲 iframe，阅读普通页面零额外内存占用。

---

## 安装方式（Chrome / Edge 开发者模式）

1. 克隆或下载本仓库到本地：
   ```bash
   git clone https://github.com/<your-username>/notion-drawio-studio.git
   ```
2. 在 Chrome 地址栏打开 `chrome://extensions/`（Edge 为 `edge://extensions/`）。
3. 打开右上角的 **「开发者模式」** 开关。
4. 点击 **「加载已解压的扩展程序」**，选择本项目根目录 `notion-drawio-studio`。
5. *(建议)* 若此前装过官方 `draw.io for Notion` 插件，先将其关闭或卸载，避免两个插件同时响应点击事件。
6. 刷新已打开的 `app.notion.com` 或 `www.notion.so` 页面即可使用。

---

## 使用说明

| 场景 | 操作方式 |
|---|---|
| **正常查看 / 缩放** | 直接浏览或单击图片，保持 Notion 原生体验，完整比例不裁切 |
| **编辑现有图表** | **双击** Notion 中的 `.drawio.svg` 图片，或点击悬停时左下角出现的 `双击编辑 · draw.io` 按钮 |
| **保存修改** | 编辑器内按 `Ctrl+S` / 点顶部 **保存**（继续画），或点 **保存并退出** |
| **新建图表** | 点浏览器工具栏扩展图标 → **＋ 新建 Draw.io 图表**，或在 Notion 页面按 `Alt+Shift+D` |
| **切换主题 / 语言 / 背景** | 点击扩展图标，在「编辑器偏好」中切换界面主题（Kennedy / Simple / Atlas / Min / Sketch）、语言、导出底色（纯白底 / 自适应亮暗）和四周留白 |

> **提示**：你的图表依然 100% 存储在 Notion 自己的附件空间里，文件名以 `.drawio.svg` 结尾且内嵌完整 `<mxfile>` 源码。即使以后卸载扩展或在没有扩展的设备上，依然可以正常预览，也可以随时下载原图拖进 [app.diagrams.net](https://app.diagrams.net) 或本地 draw.io 客户端继续编辑。

---

## 项目结构

```text
notion-drawio-studio/
├── manifest.json            # Chrome Manifest V3 清单（零构建步骤，可直接加载）
├── icons/                   # 扩展图标（16/32/48/128）
├── src/
│   ├── svg-utils.js         # 纯函数：SVG 尺寸解析、白底/自适应底板归一化、URL 文件名提取、空白图生成
│   ├── notion-api.js        # Notion 同源上传与事务提交（block_preserve_scale: true）
│   ├── editor-modal.js      # Shadow DOM 隔离的全屏/大视窗 draw.io 完整编辑器（proto=json）
│   ├── content.css          # 浏览态防裁切与亮暗色同步样式
│   ├── content.js           # 事件委托双击触发、悬浮编辑提示条、新建图表注入
│   ├── popup.html           # 工具栏弹窗界面
│   ├── popup.css            # 弹窗样式（亮/暗自适应）
│   └── popup.js             # 弹窗交互与 chrome.storage.sync 偏好持久化
└── tests/
    └── svg-utils.test.mjs   # Node.js 内置测试套件（node --test）
```

---

## 运行测试

无需安装任何 npm 依赖（要求 Node.js 18+）：

```bash
node --test
```

---

## License

[MIT](./LICENSE)
