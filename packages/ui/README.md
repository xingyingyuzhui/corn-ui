# @corn-ui/css

Corn UI 组件层：29 个原生语义 HTML + 分层 CSS 组件（`@layer corn.tokens, corn.base, corn.components, corn.utilities`）与可选的零依赖 IIFE / SSR 安全 ESM 运行时及完整 TypeScript 类型声明。

## 安装

```bash
pnpm add @corn-ui/tokens @corn-ui/css
```

## 快速开始

### ESM（Vite / React / Next.js / Vue 3）

```ts
import '@corn-ui/tokens/css'; // 或 '@corn-ui/tokens/min'
import '@corn-ui/css';        // 或 '@corn-ui/css/min'
import Corn, { init, destroy, setTheme, toast, config } from '@corn-ui/css/esm';
```

`@corn-ui/css/esm` 内置完整 SSR 保护：在无 `window`/`document` 环境下，默认导出 `Corn` 与全部具名导出均可安全调用（`reducedMotion()` 返回 `true`，`afterAnimation` / `flip` 直接执行回调）。SPA 组件挂载/卸载时调用 `init(el)` 与 `destroy(el)` 即可。

### 零构建 CDN

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@corn-ui/tokens@0.1.0/corn-tokens.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@corn-ui/css@0.1.0/corn.min.css">
<script src="https://cdn.jsdelivr.net/npm/@corn-ui/css@0.1.0/corn.min.js" defer></script>
```

### Tailwind CSS v4 共存

在 CSS 入口最顶部先声明层叠顺序，再引入 Tailwind 与 Corn CSS：

```css
@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;
@import "tailwindcss";
@import "@corn-ui/tokens/css";
@import "@corn-ui/tokens/tailwind";
@import "@corn-ui/css";
```

## 导出入口

| 入口 | 说明 |
| --- | --- |
| `@corn-ui/css` / `./css` | 分层完整样式 `corn.css` |
| `@corn-ui/css/min` | 压缩版 `corn.min.css` |
| `@corn-ui/css/esm` | SSR 安全 ESM 运行时（附带 `corn.d.ts` 类型声明） |
| `@corn-ui/css/js` / `./js/min` | 浏览器 IIFE 脚本（挂在 `window.Corn`） |
| `@corn-ui/css/components/<name>/<name>.css` | 单组件源码（未包裹 `@layer`，直引时请自行管理层序） |

## 链接

- 仓库与文档：<https://github.com/xingyingyuzhui/corn-ui>
- 框架集成指南：<https://github.com/xingyingyuzhui/corn-ui/blob/main/docs/integrations.md>
- 主题定制指南：<https://github.com/xingyingyuzhui/corn-ui/blob/main/docs/theming.md>
- 协议：MIT


## 状态反馈与列表重排

用 `Corn.motion(element, preset)` 标记一次已经发生的变化。新条目用 `enter`，读数或状态更新用 `change`，操作成功用 `confirm`。同一元素连续触发时，新反馈会接替旧反馈。方法返回浏览器的 `Animation`，减少动效或服务端渲染时返回 `null`。

```js
import { motion, flip } from '@corn-ui/css/esm';

status.textContent = '已签收';
motion(status, 'confirm');
flip(list, () => list.prepend(item));
```

`flip` 会立即执行重排回调。直接子项超过 80 个时跳过逐项测量，切换到减少动效时会停止正在播放的反馈与位移。
