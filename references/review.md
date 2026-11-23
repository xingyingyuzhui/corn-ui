# Corn UI 评审清单

> 用法：先核对 `references/catalog.md` 中的 Token 与组件名，再对照真实渲染画面逐项过。每项给"过/不过 + 证据"，不空泛打分。

## 语言一致性

- [ ] 所有颜色都能在 `references/catalog.md` 的 token 表里找到出处；没有一次性自造色值。
- [ ] 纸面阶梯方向正确：背景 ≤ 面板 ≤ 更深区域（`bg-subtle` / `bg` → `surface` → `surface-sunken`），没有用反。
- [ ] `maize`（或换肤后的 `accent`）用量克制：eyebrow 方块、selection、focus、至多一处主强调；没拿它铺大背景。
- [ ] 状态色（`success`/`warning`/`info`/`danger`）语义清晰克制，浅/深双主题下文字对比度均 ≥ 4.5。
- [ ] serif 只出现在标题级位置；mono 只出现在数据/标签位置。
- [ ] 圆角在 2–9px 阶梯内，没有 pill 按钮或 12px+ 大圆角卡片（9px 是大卡片上限）。**例外不报问题**：开关轨道与滑块（`.corn-switch`）、`50%` 圆形状态点（`.corn-tag-dot` / `.corn-badge-dot` / 在线圆点）、单选圆圈（`radio`）及圆形头像/圆图标按钮。
- [ ] 深色区块与 `data-corn-theme="auto"` 深色态用的是 `ink` 系，没有引入蓝黑、纯黑或未随主题切换的残色。

## 层级与排版

- [ ] 每屏有且只有一个视觉主角；次要元素没有抢戏。
- [ ] 标题层级清楚（h1→h2→h3 不跳级），行长 52–60 字符以内。
- [ ] eyebrow 用对地方（区块级标记），没有拿来当段落强调。
- [ ] 数字用 tabular-nums/mono；时间戳、路径、版本号用 mono。

## 交互与状态

- [ ] 所有可点元素有 hover；按钮 hover 浮起 1px 且颜色在 token 内变化。
- [ ] `:focus-visible` 描边可见（浅底 `--corn-focus` / `maize-deep`，深底 `maize`）。
- [ ] 禁用、加载、空、错误四态有设计；空状态用 `corn-empty` 模式（虚线框 + serif 标题）。
- [ ] 卡片 hover 出现 `accent` 描边光——签名交互没有被覆盖掉；覆写 `--corn-maize` 时 hover 描边、焦点光晕与 `accent-soft` 同步跟随。

## 响应式

- [ ] 360–430px 无横向滚动；`--corn-gutter` 的 clamp 生效。
- [ ] 触控目标 ≥ 40px（默认/sm 交互按钮 40px 起步；密集表格 `xs` 按钮保留足够点击热区）。
- [ ] 深色区块在窄屏下内边距与节奏仍成立。

## 输出

评审结论按「必须改 / 建议改 / 可选」三档列出，每条附截图位置或元素选择器作为证据；没有证据的项标记为"未检查"而不是默认通过。
