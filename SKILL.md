---
name: corn-ui
description: "用 Corn UI 设计语言构建、改进和评审界面：纸田青釉底色、墨绿文字、玉米黄点缀、宋体标题的识别性风格。提供统一 design tokens（CSS 变量 / DTCG JSON / SwiftUI / Tailwind v4）、零构建 CSS 组件层与自包含速查目录，覆盖网页、后台、App 界面与组件级打磨；同时沉淀设计规范并执行截图评审。不用于纯业务逻辑或与界面无关的代码整理。"
metadata:
  version: "0.1.0"
  compatibility: "核心是 CSS 变量与 HTML 片段，不依赖构建工具或框架；独立安装本 Skill 后仅凭 references/catalog.md 即可零幻觉使用全量 Token 与组件。"
---

# corn-ui

Corn UI 是一套有明确识别性的设计语言：纸田青釉的暖底、墨绿近黑的文字、一抹玉米黄做点缀；宋体标题、黑体正文、等宽体数据。克制是删掉没有贡献的元素，不是把风格磨成中庸。

## 优先阅读（脱离源码仓也能独立工作）

> **在外部项目中使用本 Skill 时，请先读取 `references/catalog.md`**。该文件由构建流水线自动汇总全量语义 Token、全部组件类名与变体、`data-corn-*` 钩子、JS API、自定义事件、最小可用 HTML 片段与接入命令，无需访问源码仓即可零幻觉产出合规代码。

- `references/catalog.md`：自包含 Token + 组件 + API + 最小 HTML 速查目录（**外部项目首选入口**）
- `references/design-language.md`：语言规范——色彩阶梯、独立状态语义色、字体分工、圆角例外与禁止项
- `references/workflow.md`：从需求到交付的设计流程
- `references/review.md`：视觉/交互评审清单（含圆角例外与对比度要求）

## 源码仓文件地图（本仓开发时参考）

- `packages/tokens/tokens.json`：token 唯一来源；`scripts/build.py` 自动生成 `corn-tokens.css`（含 `[data-corn-theme="auto"]`）、`tokens.dtcg.json`、`CornTokens.swift`、`corn-tailwind.css`
- `packages/ui/src/` & `packages/ui/components/<name>/`：基础排版/动效/布局、`core.js` 运行时与各组件源码及示例
- `packages/ui/corn.css` / `corn.js` / `corn.esm.js` / `corn.d.ts`：生成的分发包
- `docs/theming.md`、`docs/integrations.md`、`docs/architecture.md`、`docs/adding-a-component.md`：换肤、框架集成与扩展指南

## 使用方式

- **新项目界面**：先读 `references/catalog.md`，按需引入 `corn-tokens.css` + `corn.css`（交互组件加 `corn.js` 或 `@corn-ui/css/esm`），仅使用语义 token（`--corn-fg`、`--corn-surface`、`--corn-success`…）与 `.corn-` 类；支持 `data-corn-theme="light" | "dark" | "auto"`。
- **已有项目 / 品牌换肤**：按 `docs/theming.md` 覆写 `--corn-maize` / `--corn-husk` 等品牌原色或映射到项目变量，所有 `*-soft` / `focus-glow` / `shadow-card-hover` 会通过 `color-mix()` 自动联动、零残色泄漏。
- **React / Next.js / Vue / Tailwind v4**：参见 `docs/integrations.md`，在挂载/卸载调用 `Corn.init` / `Corn.destroy`；Tailwind v4 务必先在入口顶部声明 `@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;` 再引入 `tailwindcss` 与 `@corn-ui/tokens/tailwind`。
- **SwiftUI / 多端**：直接使用生成的 `packages/tokens/CornTokens.swift`（`CornTokens.light` / `CornTokens.dark` / `CornTokens.theme(for: colorScheme)`、`Spacing`、`Radius`）或 W3C DTCG 格式的 `tokens.dtcg.json`。
- **评审界面**：结合 `references/catalog.md` 与 `references/review.md` 清单执行，交付证据与建议，不直接改文件。

## 语言三句话

1. 颜色从田里来：纸、青釉、墨、玉米黄、苞叶绿，配克制独立的 `success`/`warning`/`info`/`danger` 状态语义色，不引入花哨霓虹色。
2. 字体有分工：serif 标题、sans 正文、mono 数据与标签，eyebrow 是签名细节。
3. 形状要克制：2–9px 圆角为主（开关轨道与 50% 状态点/圆形头像为例外）、细边框、浅阴影；hover 浮起 1–2px + 强调色描边是签名交互。

详细规则见 `references/design-language.md`，全量组件与 Token 见 `references/catalog.md`。
