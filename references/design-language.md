# Corn UI 设计语言规范

> 单一来源：`packages/tokens/tokens.json`（`corn-tokens.css`、`tokens.dtcg.json`、`CornTokens.swift`、`corn-tailwind.css` 与 `references/catalog.md` 均由 `scripts/build.py` 生成）。外部项目查阅具体变量名与组件类名请直接读 `references/catalog.md`。

## 色彩

### 层级规则

- **纸面阶梯**：`void → paper → panel → paper-3` 由浅入深，背景用 `void`/`paper`，面板用 `panel`，更深的纸面（`surface-sunken`）只用于需要沉下去的区域。`raised` 只给浮起元素（popover、hover 卡片、输入框底）。
- **墨绿阶梯（6 阶深色表面）**：由深至浅依次为 `ink-deep`（`surface-sunken` `#141713`）→ `ink-sunken`（`bg-subtle` `#171a16`）→ `ink`（`bg` `#1b1e1a`）→ `ink-2`（`surface` `#252922`）→ `ink-elevated`（`surface-raised` `#2d3229`）→ `ink-hover`（`surface-hover` `#343a2e`）（另有 `ink-3` `#32372c` 供浅色实心按钮 hover 使用）。深色模式与 `.corn-dark` 区块全部沿这条墨绿单调阶梯推进层级，不引入纯黑或蓝黑。
- **玉米黄 `maize` 是唯一的强点缀**：eyebrow 方块、selection、卡片 hover 描边、关键高亮按钮、focus 外描边（浅底用 `maize-deep`）。一页里 maize 出现次数要少——它负责"被记住"，铺多了就失效。
- **苞叶绿 `husk`/`sage`/`celadon`** 是品牌辅助色：tag、次要图标、深色区块上的弱强调。
- **独立状态语义色**：除 `danger`（浅底红）/`alert`（深底警示）/`alert-text`（深底错误字）外，另提供独立于品牌色的克制状态语义组——`success`/`success-soft`（青秧绿 `leaf`）、`warning`/`warning-soft`（稻谷赭 `ochre`）、`info`/`info-soft`（青瓷潭蓝 `pond`）。全部贴合纸田青釉矿物质感，且双主题文字对比度均 ≥ 4.5，换肤改品牌色时状态语义不串色。
- **换肤联动**：所有半透明边框、焦点光晕、卡片 hover 描边与 `*-soft` 底色均通过 `color-mix(in srgb, ...)` 派生自品牌/语义变量，覆写 `--corn-maize` 或 `--corn-husk` 即可整套联动、零残色泄漏。

### 禁止

- 不引入暖米/奶油/桃粉/高饱和荧光色做底色（除非是显式品牌换肤）。
- 不用纯黑 `#000` 和纯白 `#fff` 做大面积底：深底是 `ink`（带绿），亮底是 `paper`/`raised`。
- 不用彩色渐变做底；渐变只允许极低调的纸面内过渡。

## 字体

| 角色 | 字体 | 用途 |
| --- | --- | --- |
| 标题/引用/空状态标题 | serif（宋体系） | `corn-h1/h2/h3`，`corn-empty-title` |
| 正文/控件/标签 | sans（黑体系） | 默认字 |
| 数据/时间戳/eyebrow/标签 | mono | `corn-mono`、`corn-eyebrow`、`corn-tag`、`corn-label` |

- 标题字重 600，letter-spacing 收紧到 0.01em 以内；正文 16px/1.7。
- `corn-eyebrow`：mono 11px + 0.16em 字距 + 全大写 + 前置 7px `accent` 方块——这是签名细节，页面区块级导航标记都该用它。
- 数字默认 `tabular-nums`（mono 类已带）。

## 形状与质感

- 圆角阶梯：`xs 2px`（tab/chip）→ `sm 3px`（按钮/输入）→ `md 4px`（默认卡片内件）→ `lg 9px`（大卡片）。不用全圆角 pill 按钮，不用 12px+ 的软圆角卡片。
- **圆角例外（不算违规）**：开关轨道与滑块（`.corn-switch` 胶囊形态）、`50%` 圆形状态点（`.corn-tag-dot`、`.corn-badge-dot`、在线状态点）、单选圆圈（`radio`）与圆形图标/头像按钮是明确允许的几何例外，评审时不应误报。
- 层次靠「面 + 线」不靠投影：边框 `line`/`line-strong`，阴影只有一档轻描边式 drop shadow。
- 签名交互：hover `translateY(-1~-2px)`；卡片 hover 出现 `accent` 描边光。
- 动效常规 `ease: cubic-bezier(.22,.61,.36,1)`，入场/反馈可用小过冲 `ease-spring`；常规 0.2s、大位移 0.55s。
- 签名动效 `corn-pop`（爆米花回弹）、`corn-unveil`（剥叶揭示）、`corn-mark`（玉米黄划重点）、`corn-wave`（玉米粒波），`accent` 只在 mark/波峰/爆点上出现一次。

## 品牌粒子：玉米粒

首页标志由单个「玉米粒」粒子拼成。粒子的造型规范：

- **圆角长方体**，不是圆珠、椭圆或硬像素：正面略高于宽，圆角约占宽度五分之一，右下有一条低对比的侧边/底边厚度。
- 受光稳定在左上：正面从左上略亮过渡到右下本源色，不做高光球面、不加彩色反光。
- 颜色忠实于品牌源图：玉米黄、苞叶绿、墨炭（眼睛），不新增亮色。
- 间隙靠**拉开中心距**获得（当前中心外扩 ×1.04），不缩小颗粒本身（tile 因子 1.06 保持正面覆盖）。

### 使用边界

- 连续的立体粒子剧场只属于**首页**：世界坐标 + 透视投影 + 深度排序、缓慢呼吸 / 相机摆动、指针邻近推挤，是它自己的签名场景。
- 文档页保持安静：不复制粒子剧场、不加装饰性文案，复用既有 token 与缓动即可。
- 尊重 `data-corn-motion="reduce"`（立即定格为静态终态），滚出视口 / 页面隐藏时挂起渲染循环。

## 深色区块与系统自动深色

- `.corn-dark` 容器或 `<html data-corn-theme="dark">` 内全部语义变量切换为 `theme.dark`；组件只读语义变量，因此所有组件在深色区块里都自动可读。
- `<html data-corn-theme="auto">` 默认遵循系统 `prefers-color-scheme: dark`，并允许局部 `.corn-light` / `.corn-dark` 容器覆盖。
- 深色上文字 `paper`，次要文字 `ondark-muted`，强调仍是 `maize`，focus 描边切 `maize`。
- 深色区块用于打断长页面的节奏，一个页面一到两处即可。

## 跨端映射

- **SwiftUI / Apple 端**：直接引入自动生成的 `packages/tokens/CornTokens.swift`（`@corn-ui/tokens/swift`），使用 `CornTokens.ColorPalette`、`CornTokens.light` / `CornTokens.dark`、`CornTokens.theme(for: colorScheme)`、`CornTokens.Spacing` 与 `CornTokens.Radius`，无需手抄色值。
- **设计工具 / 跨端构建管线**：消费标准 W3C DTCG 格式 `packages/tokens/tokens.dtcg.json`（`@corn-ui/tokens/dtcg`）。
- **Tailwind CSS v4**：在入口 CSS 最顶部先声明 `@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;`，再引入 `tailwindcss` 与 `packages/tokens/corn-tailwind.css`（`@corn-ui/tokens/tailwind`）的 `@theme inline` 映射，自动对接运行时 CSS 变量。
- 保留语义命名（bg/surface/fg/accent/brand/success/warning/info/danger），值可按目标平台色彩空间（Display P3 vs sRGB）微调，但色相关系与对比度门槛（文字 ≥ 4.5，控件边框 ≥ 3.0）不变。
