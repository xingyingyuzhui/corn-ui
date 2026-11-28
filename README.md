# Corn UI

玉米设计语言体系：一套有识别性的设计语言 + 跨端 Token + 零依赖组件层。

- **设计语言**：纸田青釉底色、墨绿近黑文字、玉米黄点缀；宋体标题、黑体正文、等宽数据；内置 6 阶深色表面与克制独立的 `success`/`warning`/`info`/`danger` 状态语义色。
- **跨端 Token（`@corn-ui/tokens`）**：`packages/tokens/tokens.json` 是唯一来源（108 个 Token），自动生成 `@layer corn.tokens` 样式（`corn-tokens.{css,min.css}`，支持浅色 / 深色 / `data-corn-theme="auto"` 系统跟随）、W3C DTCG（`tokens.dtcg.json`）、SwiftUI（`CornTokens.swift`）与 Tailwind CSS v4（`corn-tailwind.css`）。
- **组件层（`@corn-ui/css`）**：29 个组件（6 大分组、67 个组件示例 + 4 个完整场景共 71 个示例），按 `@layer corn.tokens, corn.base, corn.components, corn.utilities` 分层输出。步骤指示器用语义化列表和 CSS 呈现。文件选择、标签页、可搜索下拉选择、表格排序、菜单、对话框、抽屉、浮层卡片、通知、文字提示、指标计数与复制等交互放在可选的零依赖运行时（IIFE `corn.js` + SSR 安全 ESM `corn.esm.js` + `corn.d.ts`）。
- **AI 设计 Skill**：`SKILL.md` + `references/`（含自动生成的自包含速查目录 `references/catalog.md`），脱离源码仓独立安装也能零幻觉使用全量 Token 与组件。

## 快速开始

```sh
pnpm preview      # 构建并在 http://127.0.0.1:4789/ 预览（等价：python3 scripts/build.py && python3 -m http.server 4789 --bind 127.0.0.1 --directory dist）
pnpm build        # 重新生成多端 Token、CSS/JS 分发包、catalog.md 和 dist/ 站点
pnpm check        # 静态检查：生成物防漂移、116 组双主题对比度、颜色只用 token、版本号一致、体积与 gzip 预算、链接
pnpm test:unit    # 单元测试（Python unittest：Token / DTCG / 压缩器边界 / SSR 契约 / Catalog / 检查器）
pnpm test:e2e     # 浏览器回归（11 套件，默认 chromium；CORN_BROWSER=firefox|webkit 换引擎）
pnpm test         # 全量门禁：build + check + test:unit + test:e2e
```

直接运行 Python 构建、静态检查与单元测试只需要 Python ≥ 3.10（纯标准库）；Node（≥ 20）与 pnpm 用于 JS 语法检查、SSR 烟测和浏览器回归。首次本地跑 E2E：

```sh
pnpm install --frozen-lockfile          # 安装固定开发依赖 playwright@1.64.0
pnpm exec playwright install chromium   # 下载浏览器（firefox / webkit 同理）
```

> 别直接打开 `demo/` 下的源文件：那是模板，必须先构建。预览请看 `dist/`。

## 在项目里用

### 1. 包管理器 + ESM（Vite / React / Vue 3 / Next.js / Tailwind v4）

```sh
pnpm add @corn-ui/tokens @corn-ui/css
```

```ts
import '@corn-ui/tokens/css';      // 或 '@corn-ui/tokens/min'
import '@corn-ui/css';             // 或 '@corn-ui/css/min'
import Corn, { init, destroy, toast, setTheme, config } from '@corn-ui/css/esm'; // SSR 安全，内置 .d.ts
```

与 **Tailwind CSS v4** 共存时，务必在样式入口**最顶部**先声明合并 `@layer` 顺序，避免 Tailwind Preflight（`@layer base`）覆盖 Corn 样式：

```css
@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;
@import "tailwindcss";
@import "@corn-ui/tokens/css";
@import "@corn-ui/tokens/tailwind";
@import "@corn-ui/css";
```

### 2. jsDelivr CDN（压缩版）

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@corn-ui/tokens@0.1.0/corn-tokens.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@corn-ui/css@0.1.0/corn.min.css">
<script src="https://cdn.jsdelivr.net/npm/@corn-ui/css@0.1.0/corn.min.js" defer></script>
```

### 3. 直接拷贝本地文件（零构建）

```html
<html lang="zh-CN" data-corn-theme="auto">
  <head>
    <link rel="stylesheet" href="corn-tokens.css">
    <link rel="stylesheet" href="corn.css">
    <script src="corn.js" defer></script> <!-- 可选：交互组件 -->
  </head>
  <body class="corn-body">               <!-- 或局部 .corn-root -->
    <button class="corn-btn corn-btn-maize">保存</button>
  </body>
</html>
```

- **CSS 级联分层**：`corn-tokens.css` 与 `corn.css` 声明 `@layer corn.tokens, corn.base, corn.components, corn.utilities;`，无分层样式与 Tailwind 工具类可直接覆写组件而无需 `!important`。
- **主题切换**：整页支持 `<html data-corn-theme="light" | "dark" | "auto">`（`auto` 跟随系统 `prefers-color-scheme: dark`），局部区块可用 `.corn-dark` / `.corn-light` 任意嵌套反转；品牌换肤见 [docs/theming.md](docs/theming.md)。
- **减少动效**：跟随系统偏好，也可手动设 `<html data-corn-motion="reduce">`。
- **示例与代码浮层**：每个组件页示例右上角均有“代码”按钮，提供 **HTML** / **CSS** / **JS** / **引入** / **整页** 五种视图。
- 组件元素上可直接用 `hidden` 属性切换显隐（`corn.css` 已保证其优先级高于组件自身 `display`）。

## 结构

```
packages/tokens/tokens.json                       token 单一来源（手写）
packages/tokens/corn-tokens.{css,min.css}         生成：Web CSS 变量（@layer corn.tokens）
packages/tokens/{tokens.dtcg.json,CornTokens.swift,corn-tailwind.css}  生成：DTCG / SwiftUI / Tailwind v4
packages/ui/src/                                  base / motion / utilities / core.js（手写）
packages/ui/components/<name>/                    29 个组件：<name>.css、可选 <name>.js、component.json、examples/*.html
packages/ui/corn.{css,min.css,js,min.js,esm.js,d.ts}  生成：分层分发包、压缩版、ESM+SSR、TS 类型
references/                                       AI Skill 规范与自动生成的 references/catalog.md
demo/                                             站点模板：layouts / partials / pages / patterns / assets
scripts/build.py, scripts/check.py                构建与静态检查（Python 标准库）
scripts/size-budget.json                          手写文件门槛（300 行 / 16 KB）与生成包 gzip 预算
tests/unit/, tests/e2e/                           Python 单元测试与 Playwright 跨浏览器回归
dist/                                             构建产物（gitignore），部署即拷贝此目录
```

更多文档：
- 架构与工程防线：[docs/architecture.md](docs/architecture.md)
- 主题定制与对比度校验：[docs/theming.md](docs/theming.md)
- React / Next.js / Vue 3 / Tailwind v4 集成：[docs/integrations.md](docs/integrations.md)
- 浏览器兼容性与手工核对清单：[docs/compatibility.md](docs/compatibility.md)
- 新增组件指南：[docs/adding-a-component.md](docs/adding-a-component.md)

## 站点附加功能

- **场景手册**：巡田手记支持查看地块、切换统计周期和派维修单；Corn Studio 示例演示导出队列的筛选、重试和交付记录。场景在本地使用示例数据。

- **组件目录筛选**：组件总览页顶部 `<search>` 提供中英文 NFKC 规范化搜索与分组筛选（交集匹配）；无 JS 时全量展示。
- **7 个参数工作台**：Button、Tag、Alert、Form、Select、Progress 与 Avatar / Badge 页内置交互式参数面板，实时生成真实组件预览与可复制 HTML；无 JS 时保留静态预览。
- **Theme Studio**：色板页内置交互式换肤器，支持实时调节品牌原色与圆角、预览浅/深双主题真实对比度，并一键导出不破坏深色模式的覆盖 CSS。
- **Motion Lab**：动效页可以按时间码重排样片、勾选复核、签收和撤销，并可单独试用缓动、时长与签名动效。

## 已知限制

- **浏览器覆盖**：CI 与本地 E2E 覆盖 Chromium（全量 11 套件）及 Firefox / WebKit（`edges` / `components` / `workbench` / `regressions` / `theme` 5 套件）；Playwright WebKit 不是正式版 Safari。真实手机功耗、读屏器（NVDA / VoiceOver）与真实 Windows 高对比度需真机核对，见 [docs/compatibility.md](docs/compatibility.md)。
- **折叠面板高度动画**依赖 `interpolate-size`（Chromium 131+）；其他浏览器直接展开，无动画。
- **浮层定位**：Menu 支持原生 Popover + CSS Anchor Positioning 时优先走原生；其余 Popover / Select / Menu 及无锚定浏览器由 `Corn._place` 做视口夹紧与翻转；不支持 Popover 时退回 `hidden` + 绝对定位。Tooltip 支持视口夹紧与上下自动翻转（亦可手动 `data-placement="bottom"`）。
- **代码高亮**为站内轻量实现，仅区分注释、标签、属性、字符串与关键字。

## 设计来源

色板提炼自 CornStudio `Theme.swift`（Hull）与玉米 AI 官网 `styles.css`，两端统一于 `packages/tokens/tokens.json`。SwiftUI 端直接引入自动生成的 `packages/tokens/CornTokens.swift`（`@corn-ui/tokens/swift`）即可使用 `CornTokens.light` / `CornTokens.dark` / `CornTokens.theme(for: colorScheme)`、`Spacing` 与 `Radius`。
