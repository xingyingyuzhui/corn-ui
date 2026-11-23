# 主题定制与换肤指南（Theming）

Corn UI 将 Token 明确分为两层：**原始色板变量（Primitive）** 与 **语义变量（Semantic）**。所有组件只消费语义变量，所有半透明边框、焦点光晕、卡片 hover 描边与 `*-soft` 浅底均通过 `color-mix(in srgb, ...)` 派生，因此改一处品牌色即可全站同步联动、零残色泄漏。

## 1. 原始变量 vs 语义变量

| 层级 | 示例 | 职责 | 何时覆写 |
| --- | --- | --- | --- |
| 原始变量 | `--corn-maize`、`--corn-husk`、`--corn-paper`、`--corn-ink` | 定义色板与基础阶梯（声明在 `:root`） | 整站品牌换肤（推荐入口） |
| 语义变量 | `--corn-bg`、`--corn-surface`、`--corn-accent`、`--corn-brand`、`--corn-focus-glow` | 描述界面角色，随浅/深/自动主题切换 | 局部微调某个角色或兼容深/浅差异 |
| 状态语义 | `--corn-success`、`--corn-warning`、`--corn-info`、`--corn-danger-text`（及 `*-soft`） | 独立于品牌色的业务状态表达 | 仅在需要调整状态色相时覆写 |

覆写 `--corn-maize` 时，以下派生变量全部自动跟随：

- `--corn-accent`、`--corn-accent-hover`、`--corn-accent-soft`
- `--corn-selection`、`--corn-focus-glow`、`--corn-shadow-card-hover`
- 深色模式下同时联动 `--corn-accent-text` 与 `--corn-focus`

覆写 `--corn-husk` 时，`--corn-brand`、`--corn-brand-hover`、`--corn-brand-soft`（以及浅色 `--corn-brand-text`）全部同步更新。

## 2. 品牌换肤示例

在引入 `corn-tokens.css` 之后、未包裹 `@layer` 的普通样式中覆写即可（因为 `corn-tokens.css` 位于 `@layer corn.tokens`，业务层 CSS 天然优先级更高，无需 `!important`）：

```css
/* 切为深海蓝 + 苔青品牌，同步微调浅底高对比文字色与圆角 */
:root {
  --corn-maize: #2563eb;
  --corn-maize-deep: #1d4ed8; /* 浅底文字与焦点描边，确保 ≥ 4.5 对比度 */
  --corn-husk: #0f766e;
  --corn-radius-md: 6px;
}

/* 若新强调色偏深，让按钮上的文字自动改用浅纸色 */
:root,
.corn-light,
[data-corn-theme="light"],
[data-corn-theme="auto"] {
  --corn-accent-fg: var(--corn-paper);
}
```

> 提示：若新品牌强调色亮度较暗（如 `#2563eb`），请同步把 `--corn-accent-fg` 设为 `var(--corn-paper)`，避免深底深字。

## 3. 浅色、深色与系统自动深色（`auto`）

`corn-tokens.css` 支持四种声明方式，且允许在页面内部任意嵌套局部反转区块：

```html
<!-- 1. 默认浅色 -->
<html lang="zh-CN">

<!-- 2. 强制深色 / 强制浅色 -->
<html lang="zh-CN" data-corn-theme="dark">
<html lang="zh-CN" data-corn-theme="light">

<!-- 3. 跟随操作系统 prefers-color-scheme: dark -->
<html lang="zh-CN" data-corn-theme="auto">
```

局部区块切换只需添加 `.corn-dark` 或 `.corn-light`：

```html
<section class="corn-dark corn-block">
  <!-- 即使整页为浅色或 auto-light，此区块内部仍以深色语义渲染 -->
</section>
```

运行时可通过 JS 或声明式属性平滑切换（自动应用渐变过渡并尊重 `prefers-reduced-motion`）：

```html
<button class="corn-btn corn-btn-ghost" data-corn-set-theme="auto">跟随系统</button>
<button class="corn-btn corn-btn-ghost" data-corn-set-theme="dark">深色</button>
```

```js
import { setTheme } from '@corn-ui/css/esm';
setTheme('auto'); // 'light' | 'dark' | 'auto'
```

## 4. 用 `check.py` 验证自定义品牌色对比度

修改 `packages/tokens/tokens.json`（或在独立副本中测试新配色）后，可直接用内置无依赖检查器校验浅/深双主题下 116 组语义色对（含 `color-mix()` 混合结果、非文本 3:1、正文 4.5:1）：

```bash
# 仓库内修改 tokens.json 后重新生成并全面体检
python3 scripts/build.py && python3 scripts/check.py
```

若只想验证某套实验色板而不改动原文件，可直接调用 `corn_check.contrast`：

```bash
python3 - <<'PY'
import sys; sys.path.insert(0, "scripts")
from corn_build import tokens as tk
from corn_check import contrast

class R:
    def fail(self, m): print("FAIL:", m)
    def info(self, m): print("INFO:", m)

data = tk.load()
data["color"]["maize"] = "#2563eb"
data["color"]["maize-deep"] = "#1d4ed8"
data["theme"]["light"]["accent-fg"] = "{color.paper}"
data["theme"]["dark"]["accent-fg"] = "{color.paper}"
contrast.check(R(), data=data)
PY
```

## 5. 多端 Token 产物

运行 `python3 scripts/build.py` 会从 `packages/tokens/tokens.json` 同步产出 4 份多端文件，均受 `python3 scripts/build.py --check` 防漂移守护：

- `@corn-ui/tokens/css`（`corn-tokens.css` / `corn-tokens.min.css`）：Web `@layer corn.tokens` 变量表
- `@corn-ui/tokens/dtcg`（`tokens.dtcg.json`）：标准 W3C Design Tokens Community Group 格式（`$value` / `$type`）
- `@corn-ui/tokens/swift`（`CornTokens.swift`）：SwiftUI `public enum CornTokens`（含 `light`/`dark`/`theme(for:)`、`Spacing`、`Radius`）
- `@corn-ui/tokens/tailwind`（`corn-tailwind.css`）：Tailwind CSS v4 `@theme inline` 映射片段
