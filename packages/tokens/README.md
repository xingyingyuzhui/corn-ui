# @corn-ui/tokens

Corn UI design tokens — 纸田青釉底色、墨绿近黑文字与玉米黄点缀的单一数据源，同步输出多端格式并内置浅色、深色与系统自动深色（`data-corn-theme="auto"`）。

## 安装

```bash
pnpm add @corn-ui/tokens
```

## 导出入口

| 入口 | 文件 | 用途 |
| --- | --- | --- |
| `@corn-ui/tokens/css` | `corn-tokens.css` | CSS 变量表（声明于 `@layer corn.tokens`） |
| `@corn-ui/tokens/min` | `corn-tokens.min.css` | 压缩版 CSS 变量表 |
| `@corn-ui/tokens/tailwind` | `corn-tailwind.css` | Tailwind CSS v4 `@theme inline` 映射 |
| `@corn-ui/tokens/dtcg` | `tokens.dtcg.json` | 标准 W3C DTCG JSON |
| `@corn-ui/tokens/swift` | `CornTokens.swift` | SwiftUI `public enum CornTokens` |
| `@corn-ui/tokens` / `./json` | `tokens.json` | 原始单一数据源 |

## 快速使用

### Web CSS

```ts
import '@corn-ui/tokens/css'; // 或 '@corn-ui/tokens/min'
```

```html
<html lang="zh-CN" data-corn-theme="auto">
  <!-- 支持 light / dark / auto，局部区块可用 .corn-dark 或 .corn-light -->
</html>
```

### Tailwind CSS v4

在样式入口**最顶部**先声明合并 `@layer` 顺序，确保 Tailwind Preflight（`@layer base`）不会覆盖 Corn 样式，同时 Tailwind `@layer utilities` 仍可直接覆写组件样式：

```css
@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;
@import "tailwindcss";
@import "@corn-ui/tokens/css";
@import "@corn-ui/tokens/tailwind";
@import "@corn-ui/css";
```

### 品牌换肤

所有半透明边框、焦点光晕、`*-soft` 浅底与卡片悬停描边均通过 `color-mix(in srgb, ...)` 派生。覆写 `--corn-maize` 或 `--corn-husk` 即可联动全站：

```css
:root {
  --corn-maize: #2563eb;
  --corn-maize-deep: #1d4ed8;
  --corn-husk: #0f766e;
}
```

## 链接

- 仓库与完整文档：<https://github.com/xingyingyuzhui/corn-ui>
- 主题定制与对比度校验：<https://github.com/xingyingyuzhui/corn-ui/blob/main/docs/theming.md>
- 协议：MIT
