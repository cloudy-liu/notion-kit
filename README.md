# NotionKit

> 模块化的 Notion 网页版效率增强套件（Chrome MV3）：**右侧全量常驻目录** + **全局自定义页面宽度** + **增强看图预览（点空白退出 / 滚轮缩放 / 拖拽平移）** + **可选正文/代码字体与字号** + **完整版 Draw.io 图表编辑器**。零构建步骤、零后端、零常驻开销，每个模块独立开关。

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

### 3. 可选字体与代码字号（默认不修改）
- **默认完全保持 Notion 原生字体与字号**，不做任何侵入式外观改动；
- 需要时可在弹窗中按需单独选择：
  - **正文字体**：`默认` / `GitHub (Segoe + 思源)` / `思源黑体 (Noto Sans)` / `微软雅黑 UI`；
  - **代码字体**：`默认` / `GitHub 原生` / `Cascadia Mono` / `Cascadia Code (连字)` / `Source Code Pro` / `Hack` / `Consolas`；
  - **代码字号**：`默认` / `12px ~ 16px`（精准作用在代码与行号区，不影响代码块右上角工具栏）。

### 4. 增强看图预览（Enhanced Image Lightbox）
- 彻底替代 Notion 原生看图器「单击放大/缩小死循环、点空白关不掉」的反直觉交互：
  - **双击任意页面图片**：立即打开沉浸式暗色浮层预览（Shadow DOM 隔离，SVG 自动补齐纯白底板防透底）；
  - **点击空白暗色背景 / `Esc` / `×`**：立即关闭退出；
  - **单击图片不乱缩放**：彻底消除原生的放大/缩小死循环；
  - **滚轮以鼠标为中心平滑缩放（`25% ~ 500%`）** + **按住左键拖拽平移** + **预览内双击切换「适应屏幕 ↔ 放大」**；
  - **无缝衔接 Draw.io**：检测到 `.drawio.svg` / `<mxfile>` 图表时，顶部悬浮工具栏自动亮起 Notion 蓝 **`✎ 编辑 Draw.io`** 按钮（快捷键 `E`），一键切入完整编辑器。

### 5. Draw.io 完整编辑器（Full Draw.io Studio）
- **查看模式零干扰**：页面内保持 Notion 原生 `.drawio.svg` 矢量渲染，写回时严格保持 `block_preserve_scale: true` + 精确宽高比例，彻底修掉官方插件保存后变超大裁切图的 Bug；默认导出不透明纯白底板（也支持自适应亮/暗模式），解决放大预览透底重影；**Notion 桌面端、手机端零插件正常查看**；
- **双入口进入完整桌面版 draw.io**：
  - 鼠标悬停在页面中的 `.drawio.svg` 图表上，点左上角 Notion 原生风格悬浮 **「✎ 编辑」** 按钮直接进入编辑；
  - 或**双击图表**先在增强看图预览中放大细看，需要修改时再点顶部 **「✎ 编辑 Draw.io」**（若在弹窗中关闭「增强看图预览」，则双击 `.drawio.svg` 直接进入 Draw.io 编辑器）；
  - 弹出 96% 视口完整版 `embed.diagrams.net`（默认 `ui=kennedy` 中文版，完整图形搜索、便笺本、通用/杂项/高级/箭头全图形库，打开自动居中画布）；
- **原地即时写回**：支持 **保存（继续画，`Ctrl+S`）** 与 **保存并退出**，导出自包含 `<mxfile>` 源码的 `xmlsvg` 并原地更新当前 Notion 图片块；
- **一键新建图表**：工具栏弹窗或快捷键 **`Alt+Shift+D`** 在当前光标处插入空白 `.drawio.svg` 并自动弹出完整编辑器。

---

## 安装方式（Chrome / Edge 通用）

### 方式一：下载 Release 压缩包（推荐，无需 Git）
1. 前往 [GitHub Releases](https://github.com/cloudy-liu/notion-kit/releases/latest) 下载 `notion-kit-v*.zip` 并解压到本地任意文件夹（不要删除该解压目录）。
2. 在 Chrome 地址栏打开 `chrome://extensions/`（Edge 打开 `edge://extensions/`）。
3. 打开 **「开发者模式」** 开关（Chrome 在右上角，Edge 在左侧栏）。
4. 点击 **「加载已解压的扩展程序」**（Edge 为 **「加载解压缩的扩展」**），选择刚刚解压出来的文件夹（包含 `manifest.json` 的那一层）。
5. 刷新已打开的 `app.notion.com` 或 `www.notion.so` 页面即可生效。

### 方式二：Git 克隆（方便随时 `git pull` 更新）
1. 克隆本仓库到本地：
   ```bash
   git clone https://github.com/cloudy-liu/notion-kit.git
   ```
2. 按上述步骤在 Chrome / Edge 扩展管理页加载 `notion-kit` 目录即可。

> *(建议)* 若此前装过官方 `draw.io for Notion` 或旧版 `Notion Draw.io Studio`，先将其关闭或移除，避免重复监听。

---

## 快捷键与操作一览

| 功能 | 操作方式 |
|---|---|
| **切换右侧目录** | `Alt+Shift+O`，或点目录右上角 `»` / 右侧原生目录指示条 |
| **过滤目录章节** | 点目录右上角 🔍 图标输入关键词 |
| **调整目录宽度** | 拖动目录左侧边缘，或在插件弹窗选择宽度 |
| **调整页面宽度** | 点工具栏 NotionKit 图标 → 选择 `760 / 960 / 1120 / 1360` 或用 `− / +` 精细步进 |
| **自定义字体 / 代码字号** | 点工具栏 NotionKit 图标 → 按需选择正文字体 / 代码字体 / 代码字号（默认不改） |
| **看图预览（缩放 / 拖拽 / 退出）** | **双击**任意图片打开增强预览；滚轮缩放、拖拽平移、点击空白背景或 `Esc` 立即关闭 |
| **编辑 Draw.io 图表** | 悬停图表点左上角「✎ 编辑」，或在看图预览顶部点「✎ 编辑 Draw.io」（快捷键 `E`） |
| **新建 Draw.io 图表** | `Alt+Shift+D`，或点工具栏弹窗「新建 Draw.io 图表」/ 拖拽空白图表 |

---

## 项目结构（模块化易扩展）

```text
notion-kit/
├── manifest.json                   # Chrome Manifest V3 清单（零构建，直接加载）
├── icons/                          # 扩展图标（16/32/48/128）
├── src/
│   ├── background.js               # MV3 Service Worker：无 CORS 代理读写 Notion CDN / S3 SVG 源文件
│   ├── core/
│   │   ├── settings.js             # 统一配置模型、chrome.storage.sync 持久化与旧版迁移
│   │   └── dom-utils.js            # Notion 宿主检测、SPA 路由监听、亮/暗主题同步
│   ├── features/
│   │   ├── outline/
│   │   │   ├── heading-parser.js   # 纯函数：标题树构建、搜索过滤、Scroll Spy、布局计算
│   │   │   ├── navigation.js       # 虚拟章节定位、可中断滚动动画与落位提示
│   │   │   └── index.js            # Shadow DOM 右侧常驻目录、推开让位、拖拽调宽
│   │   ├── page-width/
│   │   │   └── index.js            # 全局自定义页面宽度（自动跳过全页数据库）
│   │   ├── typography/
│   │   │   └── index.js            # 可选正文字体、代码字体与代码字号（默认关闭）
│   │   ├── image-viewer/
│   │   │   └── index.js            # Shadow DOM 增强看图预览（点空白退出、滚轮缩放、拖拽平移、衔接 Draw.io）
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
    ├── outline.browser.mjs         # 可选的 Chromium 目录跳转集成测试
    ├── svg-utils.test.mjs          # Draw.io SVG 与 Notion 格式单元测试
    └── outline-and-settings.test.mjs # 目录树、Scroll Spy、布局算法与配置单元测试
```

---

## 运行测试

无需安装任何 npm 依赖（要求 Node.js 18+）：

```bash
node --test
```

可选的浏览器测试在本地模拟 Notion 分段渲染，无需登录。安装 Playwright 和 Chromium 后，在仓库根目录运行 `node tests/outline.browser.mjs`。也可以设置 `CHROME_PATH` 指向已有的 Chrome 可执行文件。

---

## License

[MIT](./LICENSE)
