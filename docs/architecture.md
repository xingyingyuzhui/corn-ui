# 架构

## 职责划分

| 层 | 位置 | 手写 / 生成 | 职责 |
| --- | --- | --- | --- |
| Token 源 | `packages/tokens/tokens.json` | 手写 | 原始色、字体、圆角、间距、动效、布局，以及 `theme.light` / `theme.dark` 两套语义变量（共 108 个 Token） |
| 多端 Token | `packages/tokens/corn-tokens.{css,min.css}`、`tokens.dtcg.json`、`CornTokens.swift`、`corn-tailwind.css` | **生成** | Web `@layer corn.tokens`（含 `data-corn-theme="auto"` 与 6 阶深色表面）、标准 W3C DTCG JSON、SwiftUI 枚举、Tailwind v4 `@theme inline` |
| 基础层 | `packages/ui/src/{base,motion,utilities}.css` | 手写 | 字体排版、焦点、链接、动效变量与减少动效开关、布局工具 |
| 运行时 | `packages/ui/src/{core,motion}.js` | 手写 | `Corn.define/init/destroy/config`、共享模态/浮层协调、`afterAnimation`、`motion`、`flip`、`emit`、通用关闭 |
| 组件 | `packages/ui/components/<name>/` | 手写 | 29 个组件，每组件独立目录，详见 `docs/adding-a-component.md` |
| 分发包 | `packages/ui/corn.{css,min.css,js,min.js,esm.js,d.ts}` | **生成** | 按 `groups.json` 顺序拼接的分层 CSS、IIFE / SSR 安全 ESM 运行时、压缩包与 TypeScript 类型 |
| AI 速查 | `references/catalog.md` | **生成** | 自包含全量 Token / 类名 / 钩子 / API / 最小 HTML 速查目录，供独立安装的 Skill 使用 |
| 站点 | `demo/` | 手写 | 布局、局部模板、页面、4 个场景、7 个工作台配置、Theme Studio 与站点专用 CSS/JS（不进组件层） |
| 构建 | `scripts/corn_build/` | 手写 | `tokens` → `tokens_export` / `registry` → `bundle` / `catalog` → `templating` / `directives` / `specimen` → `site` |
| 校验 | `scripts/corn_check/`、`tests/unit/`、`tests/e2e/` | 手写 | 静态检查、Python 单元测试与 Playwright 浏览器回归（见下文“防线”） |

生成文件也提交在仓库里，这样使用者无需构建即可直接拷贝或消费；但严禁手改。`build.py --check` 与 `check.py` 会核对全部 12 份生成文件是否与源文件一致，不一致立即报错。

## 关键决策

- **组件只读语义变量**，如 `--corn-fg`、`--corn-surface`、`--corn-control-border`、`--corn-success`。浅色、6 阶深色与 `data-corn-theme="auto"` 只需改写语义层，组件不写主题特例；所有半透明边框、阴影、焦点光晕与 `*-soft` 浅底经 `color-mix()` 派生，品牌换肤零残色泄漏。
- **别名在每个主题块里重新声明**。`var()` 在声明它的元素上解析，只写在 `:root` 的别名会冻结浅色值；DTCG 导出同样将主题别名按 `theme.light` / `theme.dark` 分置。
- **CSS Cascade Layers 分层**：声明 `@layer corn.tokens, corn.base, corn.components, corn.utilities;`，无分层业务 CSS 与 Tailwind v4（顶部声明合并层序后）可直接覆写组件而无需 `!important`。
- **同源示例**：`examples/*.html` 在页面上原样插入运行一次，再转义放入 `<template>` 一次，保证复制代码与实机渲染一致。
- **动效全走变量**：`--corn-dur*`、`--corn-lift*`、`--corn-loop`，减少动效只需覆写变量，组件无需特判。
- **border-box 作用域隔离**：仅在 `.corn-root` / `.corn-body` 内以及 `.corn-shell` 和输入控件自身声明，避免污染宿主项目布局。
- **依赖最小化**：构建、静态检查与单元测试全用 Python 标准库；E2E 仅用锁定的开发依赖 `playwright@1.64.0`（不进分发包）。

## 防线

CI 分为 3 个工作流：
- `.github/workflows/test.yml`：可复用的核心门禁（PR 独立触发），在 `chromium / firefox / webkit` 矩阵上依次运行 `build.py --check` → `build.py` → `check.py` → `pnpm test:unit` → Node SSR ESM 默认/具名导出烟测 → Playwright E2E（Chromium 跑全量 11 套件，Firefox / WebKit 跑 `edges components workbench regressions theme` 5 套件）。
- `.github/workflows/deploy.yml`：主分支推送触发，通过 `workflow_call` 复用 `test.yml`（`needs: browser`），随后再跑 `build.py --check` → `build.py` → `check.py` → 单元测试，通过后部署 `dist/` 到 GitHub Pages。
- `.github/workflows/publish.yml`：`v*` tag 或手动 `workflow_dispatch`（默认 `dry_run: true`）触发，先过 `test.yml`，随后校验 tag 与 `package.json` 版本一致、静态检查、单元测试、SSR 烟测与 `NPM_TOKEN` 非空预检，最后通过 `pnpm -r publish --access public --provenance` 按拓扑顺序发布 `@corn-ui/tokens` 与 `@corn-ui/css`。

`python3 scripts/check.py` 静态防线覆盖：

- 全量 12 份生成文件是否最新；所有构建 workflow 中 `build.py --check` 是否严格排在 `build.py` 之前。
- Token 引用完整且 light/dark 键完全对称；**116 组**双主题语义前景/背景对比度（含 `surface-hover` 与 `success`/`warning`/`info` 独立状态色）：正文 ≥ 4.5，控件边框/焦点 ≥ 3.0。
- 组件库 CSS 零颜色字面量；所有 CSS 注释/转义引号/花括号配平及 `@layer` 完整声明。
- 示例 hygiene（共 71 例）：行内 `style` 仅允许 `--*` 变量；同页 `id` 唯一；`for`/`aria-*`/`data-corn-dialog-open`/`data-corn-drawer-open`/`data-corn-popover`/`data-corn-copy` 目标存在；用到 JS 钩子的示例必标 `"js": true`。
- **版本号一致性**：校验根/两子包 `package.json`、`tokens.json`、`core.js`、`bundle.py`、`SKILL.md` 共 7 处版本号完全一致。
- 手写文件体积门槛（默认 300 行 / 16 KB，例外须在 `scripts/size-budget.json` 注明理由）与 4 个压缩/ESM 分发包 gzip 体积预算。
- 所有 JS 通过 `node --check`（CI / `--strict` 模式下缺 Node 直接失败）；`dist/` 本地链接全部可解析且无模板标记泄漏。

`pnpm test:unit`（`tests/unit/test_build_and_check.py`）覆盖 Token 生成与 `color-mix()`、W3C DTCG 规范校验、CSS/JS 压缩器边界、Node SSR 默认/具名导出契约、Catalog 私有 API 过滤与静态检查器回归。

`node tests/e2e/run.mjs` 运行 **11 个**浏览器回归套件：

- `pages`：全站 35 页控制台错误、4xx、横向溢出与模板完整性。
- `home`：首页玉米粒剧场、模式切换、移动锚点与响应式布局。
- `codePop`：代码浮层键盘打开、5 页签内容、剪贴板精确一致、视口定位、移动端 Bottom Sheet 与焦点回归。
- `components`：全部交互组件（含 Select、Drawer、Popover 等）的键盘、状态与 ARIA 路径。
- `theme`：动态发现全部 **29 个组件页**双主题逐元素文字对比度（正文 ≥ 4.5、大字 ≥ 3）、6 阶深色表面单调阶梯、`data-corn-theme="auto"` 系统跟随与品牌换肤零残色。
- `motion`：系统/站内减少动效与主题平滑切换。
- `motionLab`：动效页缓动/时长/签名动效实验室与代码片段。
- `fidelity`：全部示例按“整页”与“引入”两条独立用户路径复现并比对样式与零报错。
- `edges`：浮层定位回退、翻转限高、Tooltip 悬停/触摸/Esc 行为与 Toast 计时器边界。
- `workbench`：组件目录 `<search>` 筛选、7 个参数工作台实时生成/转义/复制，以及 Theme Studio 换肤预览与导出。
- `regressions`：历次审查缺陷的专项自动化防回归集合（含 Modal 竞态、嵌套浮层 Esc 栈序、表单与 Select 边界、forced-colors 等）。
