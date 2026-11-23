# Changelog

All notable changes to Corn UI will be documented in this file.

## [0.1.0] - 2026-11-23

### Added
- **Design Tokens (`@corn-ui/tokens`)**：以 `tokens.json` 为单一数据源，生成带 CSS Cascade Layer（`@layer corn.tokens`）的 `corn-tokens.css` 与压缩版 `corn-tokens.min.css`，内置浅色与深色两套语义变量。
- **CSS & JS 组件层（`@corn-ui/css`）**：18 个组件、6 大分组、36+ 示例与 3 个完整交互场景；CSS 按 `@layer corn.tokens, corn.base, corn.components, corn.utilities` 分层输出，兼容 Tailwind v4 等宿主样式体系。
- **ESM / SSR / TypeScript 支持**：自动生成 SSR 安全的 `corn.esm.js`（具名导出全部 `Corn` API 与默认导出）、完整类型声明 `corn.d.ts`，以及压缩产物 `corn.min.css` / `corn.min.js`。
- **工程防线与发布流水线**：纯 Python 标准库构建与静态校验（生成物防漂移、74 组双主题对比度、`@layer` 校验、手写文件体积与生成包 gzip 体积预算）、跨浏览器 Playwright E2E 门禁，以及 tag 触发的 npm 发布工作流（`.github/workflows/publish.yml`）。
- **AI Design Skill**：`SKILL.md` + `references/` 设计语言规范、工作流与评审清单。
