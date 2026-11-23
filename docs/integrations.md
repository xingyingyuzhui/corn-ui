# 框架与工程集成指南（Integrations）

Corn UI 的样式层全部包裹在 CSS Cascade Layers（`@layer corn.tokens, corn.base, corn.components, corn.utilities;`）中，运行时 `@corn-ui/css/esm` 原生 SSR 安全并提供幂等的 `init(root)` 与清理函数 `destroy(root)`，可直接接入 React、Next.js、Vue 3 与 Tailwind CSS v4。

```bash
pnpm add @corn-ui/tokens @corn-ui/css
```

## 1. React + Vite

在入口导入一次 CSS，然后用一个轻量 `useCorn` Hook 在组件挂载时初始化 `[data-corn-*]` 钩子，并在卸载（含 StrictMode 双重挂载）时调用 `destroy` 清理 `ResizeObserver` / `IntersectionObserver` 与事件监听：

```tsx
// src/main.tsx
import '@corn-ui/tokens/css';
import '@corn-ui/css';
```

```tsx
// src/hooks/useCorn.ts
import { useEffect, type RefObject } from 'react';
import { destroy, init } from '@corn-ui/css/esm';

export function useCorn(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    init(el);
    return () => destroy(el);
  }, [ref]);
}
```

```tsx
// src/components/SettingsTabs.tsx
import { useEffect, useRef, useState } from 'react';
import { useCorn } from '../hooks/useCorn';

export function SettingsTabs() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState('常规');
  useCorn(rootRef);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ index: number; value: string }>).detail;
      setActive(detail.value);
    };
    el.addEventListener('corn:change', onChange);
    return () => el.removeEventListener('corn:change', onChange);
  }, []);

  return (
    <div ref={rootRef} data-corn-tabs>
      <div className="corn-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="true">常规</button>
        <button type="button" role="tab" aria-selected="false">安全</button>
      </div>
      <div className="corn-tab-panel" role="tabpanel">当前：{active}</div>
      <div className="corn-tab-panel" role="tabpanel" hidden>双因素与密钥</div>
    </div>
  );
}
```

## 2. Next.js App Router（SSR 安全）

`@corn-ui/css/esm` 内部已做 `typeof window !== 'undefined' && typeof document !== 'undefined'` 守卫，服务端渲染不会抛出 `window is not defined`；建议在根布局引入 CSS，在客户端壳组件里按需初始化交互容器：

```tsx
// app/layout.tsx
import '@corn-ui/tokens/css';
import '@corn-ui/css';
import type { ReactNode } from 'react';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-corn-theme="auto">
      <body className="corn-body">{children}</body>
    </html>
  );
}
```

```tsx
// app/components/CornIsland.tsx
'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { destroy, init } from '@corn-ui/css/esm';

export function CornIsland({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    init(el);
    return () => destroy(el);
  }, []);
  return <div ref={ref}>{children}</div>;
}
```

## 3. Vue 3（`<script setup>` 与自定义指令）

在 `main.ts` 导入样式后，既可在单个组件里用 `onMounted` / `onBeforeUnmount`，也可注册全局 `v-corn` 指令：

```ts
// src/directives/corn.ts
import type { Directive } from 'vue';
import { destroy, init } from '@corn-ui/css/esm';

export const vCorn: Directive<HTMLElement> = {
  mounted(el) { init(el); },
  updated(el) { init(el); }, // init 幂等，动态插入的子节点会自动挂载
  beforeUnmount(el) { destroy(el); },
};
```

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { destroy, init, toast } from '@corn-ui/css/esm';

const box = ref<HTMLElement | null>(null);
onMounted(() => box.value && init(box.value));
onBeforeUnmount(() => box.value && destroy(box.value));

const notify = () => toast({ title: '已保存', message: '配置已同步', tone: 'brand' });
</script>

<template>
  <div ref="box" class="corn-cluster">
    <button type="button" class="corn-btn corn-btn-maize" @click="notify">保存配置</button>
  </div>
</template>
```

## 4. Tailwind CSS v4 共存（`@layer` + `@theme inline`）

Corn UI 的样式全部声明在具名层中，且 `@corn-ui/tokens/tailwind` 提供了官方 `@theme inline` 映射，确保 Tailwind 工具类可以直接使用 Corn UI 的主题感知变量，并且无需 `!important` 即可覆写组件样式：

```css
/* src/app.css — 务必在最顶部先声明完整层序，避免 Tailwind @layer base（Preflight）覆盖 Corn 样式 */
@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;
@import "tailwindcss";
@import "@corn-ui/tokens/css";
@import "@corn-ui/tokens/tailwind";
@import "@corn-ui/css";
```

层叠顺序说明：
1. 顶部 `@layer` 声明固定了合并后的层序：`theme, base`（Tailwind Preflight）在最底层，`corn.tokens → corn.base → corn.components → corn.utilities` 居中，Tailwind `components, utilities` 位于最顶层。
2. `@layer corn.tokens` 与 `@corn-ui/tokens/tailwind` 的 `@theme inline` 建立语义变量与 `bg-corn-*` / `text-corn-*` / `border-corn-*` / `rounded-corn-*` 工具类。
3. Tailwind 的 `@layer utilities` 优先级高于 `@layer corn.components`，因此直接在 `.corn-card` 或 `.corn-btn` 上叠加 `p-6`、`w-full`、`bg-corn-surface-raised` 会干净生效，同时 Preflight 不会清零按钮/表单/排版样式。
4. `@theme inline` 绑定的是 `var(--corn-*)` 运行时变量，切换 `data-corn-theme="dark"` / `"auto"` 或覆写 `--corn-maize` 时，Tailwind 工具类与 `.corn-*` 组件会同步变色。

```html
<div class="corn-card bg-corn-surface-raised border-corn-border p-6">
  <span class="corn-eyebrow">Tailwind v4</span>
  <p class="text-corn-fg-muted mt-2">与 Corn UI 共享同一套语义 Token。</p>
</div>
```
