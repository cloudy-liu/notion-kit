# NotionKit

> 模块化的 Notion 网页版效率增强套件（Chrome MV3）：**右侧全量常驻目录** + **全局自定义页面宽度** + **一键 GitHub Markdown 排版风格** + **双击完整版 Draw.io 编辑器**。零构建步骤、零后端、零常驻开销，每个模块独立开关。

*(Unofficial open-source Chrome extension — not affiliated with Notion Labs, Inc. or draw.io AG / JGraph Ltd.)*

---

## 核心特性

### 1. 右侧常驻目录（Sticky Outline）
- **默认常驻可见**：不再需要把鼠标凑到右侧几条灰色小横杠上才能偷看目录，长技术笔记骨架一眼看清；采用 Notion 原生无边框纸面融入风格，零卡片割裂感；
- **智能让位不遮正文**：宽屏普通页直接停靠在右侧留白区；全宽页或中等宽度窗口自动给滚动正文区增加右侧留白（Push 模式），绝不遮挡文字、代码与宽表格；窄屏（`< 1100px`）自动收成 Notion 原生右侧四条极简目录指示杠；
- **完整全页目录（突破 Notion 虚拟滚动限制）**：通过同源读取当前页块结构并与实时 DOM 合并，即便长文档被 Notion 虚拟化卸载了屏幕外的章节，目录仍 100% 完整展示全部章节；点击未挂载章节时自动引导滚动并精准落位闪烁提示；
- **阅读跟随 & 流畅交互**：Scroll Spy 自动高亮当前章节（支持虚拟化区间推算）、点击平滑定位并轻闪烁提示、支持 `H1–H3` 层级折叠、按需点击 🔍 过滤章节、拖动左边缘自由调节目录宽、自动隐藏 Notion 原生右侧小横杠与无标题页自动隐藏；
- 快捷键 **`Alt+Shift+O`** 一键展开/收起。

### 2. 全局自定义页面宽度（Custom Page Width）
- 解决 Notion **默认栏宽太窄、全宽又太宽且需逐页手动切换** 的老痛点；
- 支持弹窗内 **Notion 原生风格 4 档一键预设（`760 / 960 / 1120 / 1360`）** 与 **±40px 精细宽度步进调节（`680px ~ 1600px`）**，页面标题、图标、属性与正文同步居中对齐；
- 自动跳过全页数据库（表格 / 看板 / 画廊），不影响宽表浏览；
- 与右侧常驻目录实时联动计算留白，拉宽时绝不互相遮挡。

### 3. 一键 GitHub Markdown 排版与代码字体（GitHub Style & Typography）
- **一键切换 GitHub Primer 风格**（完整适配浅色与深色模式）：
  - **正文与标题**：自动切换 GitHub Windows 最佳中英混排栈（`Segoe UI + Noto Sans SC`），为 H1 / H2 加上 GitHub 标志性细底边分割线；
  - **表格与引用**：简单表格升级为 GitHub 边框、浅灰表头与斑马纹；引用块升级为 `3.5px` 冷灰左竖线与柔和正文色；
  - **行内代码与代码块**：行内代码替换为 GitHub 沉稳中性灰底胶囊（告别刺眼珊瑚红）；代码块加上 GitHub `#f6f8fa` / `#161b22` 边框卡片；
- **代码字体 & 字号独立精调**：支持切换本机 `GitHub 原生 / Cascadia Mono / Cascadia Code (连字) / Source Code Pro / Hack / Consolas`，以及 `11px ~ 18px` 实时调节代码块字号（精准作用在代码与行号区，不影响代码块右上角工具栏）。

### 4. Draw.io 完整编辑器（Full Draw.io Studio）
- **查看模式零干扰**：页面内保持 Notion 原生 `.drawio.svg` 矢量渲染，写回时严格保持 `block_preserve_scale: true` + 精确宽高比例，彻底修掉官方插件保存后变超大裁切图的 Bug；默认导出不透明纯白底板（也支持自适应亮/暗模式），解决点击放大浮层透底重影；**Notion 桌面端、手机端零插件正常查看**；
- **双击进完整桌面版 draw.io**：单击保持 Notion 原有查看/预览，**双击 `.drawio.svg` 图块**（或点图块左上角 Notion 风格悬浮「编辑」按钮）即弹出 96% 视口完整版 `embed.diagrams.net`（默认 `ui=kennedy` 中文版，完整图形搜索、便笺本、通用/杂项/高级/箭头全图形库，打开自动居中画布）；
- **原地即时写回**：支持 **保存（继续画，`Ctrl+S`）** 与 **保存并退出**，导出自包含 `<mxfile>` 源码的 `xmlsvg` 并原地更新当前 Notion 图片块；
- **一键新建图表**：工具栏弹窗或快捷键 **`Alt+Shift+D`** 在当前光标处插入空白 `.drawio.svg` 并自动弹出完整编辑器。

---

## 安装方式（Chrome / Edge 开发者模式）

1. 克隆或下载本仓库到本地：
   ```bash
   git clone https://github.com/cloudy-liu/notion-kit.git
   ```
2. 在 Chrome 地址栏打开 `chrome://extensions/`（Edge 为 `edge://extensions/`）。
3. 打开右上角 **「开发者模式」** 开关。
4. 点击 **「加载已解压的扩展程序」**，选择本项目根目录 `notion-kit`。
5. *(建议)* 若此前装过官方 `draw.io for Notion` 或旧版 `Notion Draw.io Studio`，先将其关闭或移除，避免重复监听。
6. 刷新已打开的 `app.notion.com` 或 `www.notion.so` 页面即可生效。

---

## 快捷键与操作一览

| 功能 | 操作方式 |
|---|---|
| **切换右侧目录** | `Alt+Shift+O`，或点目录右上角 `»` / 右侧原生目录指示条 |
| **过滤目录章节** | 点目录右上角 🔍 图标输入关键词 |
| **调整目录宽度** | 拖动目录左侧边缘，或在插件弹窗选择宽度 |
| **调整页面宽度** | 点工具栏 NotionKit 图标 → 选择 `760 / 960 / 1120 / 1360` 或用 `− / +` 精细步进 |
| **一键切 GitHub 风格** | 点工具栏 NotionKit 图标 → 开关「GitHub 排版风格」，并调节代码字体 / 代码字号 |
| **编辑 Draw.io 图表** | **双击**任意 `.drawio.svg` 图片，或点图块左上角悬浮「编辑」按钮 |
| **新建 Draw.io 图表** | `Alt+Shift+D`，或点工具栏弹窗「新建 Draw.io 图表」/ 拖拽空白图表 |

---

## 项目结构（模块化易扩展）

```text
notion-kit/
├── manifest.json                   # Chrome Manifest V3 清单（零构建，直接加载）
├── icons/                          # 扩展图标（16/32/48/128）
├── src/
│   ├── core/
│   │   ├── settings.js             # 统一配置模型、chrome.storage.sync 持久化与旧版迁移
│   │   └── dom-utils.js            # Notion 宿主检测、SPA 路由监听、亮/暗主题同步
│   ├── features/
│   │   ├── outline/
│   │   │   ├── heading-parser.js   # 纯函数：标题树构建、搜索过滤、Scroll Spy、布局计算
│   │   │   └── index.js            # Shadow DOM 右侧常驻目录、推开让位、拖拽调宽
│   │   ├── page-width/
│   │   │   └── index.js            # 全局自定义页面宽度（自动跳过全页数据库）
│   │   ├── typography/
│   │   │   └── index.js            # 一键 GitHub Markdown 排版风格、正文字体、代码字体与字号
│   │   └── drawio/
│   │       ├── svg-utils.js        # SVG 尺寸解析、白底归一化、mxfile 提取、空白图生成
│   │       ├── notion-api.js       # Notion 同源上传与 block_preserve_scale: true 事务写回
│   │       ├── editor-modal.js     # Shadow DOM 隔离的完整版 draw.io 弹窗编辑器
│   │       └── index.js            # 双击分流、悬浮编辑提示条、新建图表投放
│   ├── content.css                 # 轻量全局样式（自定义宽、目录让位、SVG 防裁切）
│   ├── content.js                  # 特性注册与消息路由中枢
│   └── popup/
│       ├── popup.html / .css / .js # 统一模块化控制面板
└── tests/
    ├── svg-utils.test.mjs          # Draw.io SVG 与 Notion 格式单元测试
    └── outline-and-settings.test.mjs # 目录树、Scroll Spy、布局算法与配置单元测试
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
