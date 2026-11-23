# Changelog

All notable changes to Corn UI will be documented in this file.

## [0.1.0] - 2026-11-23

### Added
- **跨端 Design Tokens (`@corn-ui/tokens`)**：以 `tokens.json`（108 个 Token）为单一数据源，内置浅色、6 阶深色表面与系统自动深色（`data-corn-theme="auto"`），以及独立于品牌色的 `success`/`warning`/`info`/`danger` 状态语义色；基于 `color-mix()` 实现换肤零残色联动，同步生成 `corn-tokens.{css,min.css}`（`@layer corn.tokens`）、W3C DTCG `tokens.dtcg.json`、SwiftUI `CornTokens.swift` 与 Tailwind CSS v4 `corn-tailwind.css`。
- **CSS & JS 组件层（`@corn-ui/css`）**：25 个组件、6 大分组、57 个组件示例 + 3 个完整交互场景（共 60 个示例），涵盖 Select、Drawer、Popover、Avatar、Badge、Breadcrumb、Pagination 等核心组件；CSS 按 `@layer corn.tokens, corn.base, corn.components, corn.utilities` 分层输出，兼容 Tailwind CSS v4 共存。
- **ESM / SSR / TypeScript 支持**：自动生成完整 SSR 安全的 `corn.esm.js`（默认导出 `Corn` 与全部具名导出均具备无 DOM stub 契约）、完整 `corn.d.ts`（含 `CornConfig` / `CornI18n` 与事件明细类型），以及压缩产物 `corn.min.css` / `corn.min.js`。
- **展示站与交互工具**：31 页静态展示站、组件目录检索、7 个组件参数工作台、交互式 Theme Studio 换肤器与 Motion Lab 动效实验室。
- **工程防线与发布流水线**：纯 Python 标准库构建与静态校验（全生成物防漂移、116 组双主题对比度、`@layer` 与压缩器校验、7 源版本号一致校验、手写文件 300 行 / 16 KB 门槛与生成包 gzip 预算）、14 项单元测试（`pnpm test:unit`）、11 个 Playwright E2E 套件与 3 个 GitHub Actions 工作流（`test.yml`、`deploy.yml`、`publish.yml` 含 `--provenance` 与发包预检）。
- **AI Design Skill**：`SKILL.md` + `references/`（含自动生成的自包含速查目录 `references/catalog.md`、设计语言规范、工作流与评审清单），以及框架集成（`docs/integrations.md`）与主题定制（`docs/theming.md`）文档。
