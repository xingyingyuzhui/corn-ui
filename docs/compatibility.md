# 兼容性与运行依赖

## 运行依赖

| 用途 | 需要 | 说明 |
| --- | --- | --- |
| 使用组件 | 现代浏览器 | 引入 `@corn-ui/tokens` + `@corn-ui/css`（或拷 `corn-tokens.css` + `corn.css` + 可选 `corn.js`），零运行时依赖 |
| 构建 / 静态检查 / 单元测试 | Python ≥ 3.10 | 只用标准库。本地实跑过 3.13，CI 用 ubuntu-latest 自带版本；`pnpm test:unit` 复用同一环境 |
| JS 语法检查 / SSR 烟测 | Node ≥ 20 | 本地缺 Node 时 `check.py` 跳过 JS 检查；CI / `--strict` / `CORN_STRICT=1` 模式下缺 Node 直接报错 |
| 浏览器回归 | Node + pnpm | Playwright 锁定为开发依赖 `playwright@1.64.0`（仅测试用）；`CORN_BROWSER` 选引擎：chromium（默认）/ firefox / webkit |

## 用到的较新特性及降级方式

| 特性 | 用在哪里 | 不支持时 |
| --- | --- | --- |
| CSS Cascade Layers (`@layer`) | `corn-tokens.css` 与 `corn.css` 全部规则分层 | 极老浏览器会忽略 `@layer` 块；目标基线为支持 `@layer` 的现代浏览器（Chrome 99+ / Safari 15.4+ / Firefox 97+） |
| `color-mix()` | 20+ 核心语义变量：边框（`border`/`border-strong`）、`*-hover`/`*-soft` 浅底、焦点光晕（`focus-glow`）、遮罩（`overlay`）、骨架屏（`skeleton*`）及全部阴影变量 | 需支持 `color-mix(in srgb, ...)`（Chrome 111+ / Safari 16.2+ / Firefox 113+）；不支持时半透明边框/阴影/浅底会退化为透明，静态渠道可消费 `tokens.dtcg.json` 预解析的 `#rrggbbaa` |
| `:has()` | 选择控件禁用态整行变淡；示例卡展开代码时描边 | 少了整行变淡或外框高亮，控件本身的 disabled 样式与功能不受影响 |
| `interpolate-size`、`::details-content` | 折叠面板高度动画 | 直接展开、无动画 |
| `<details name>` 互斥 | FAQ 示例一次只开一个 | 可以同时展开多个 |
| `ResizeObserver` | tabs / segmented 指示块测量 | 退回到 window resize；选中项在测量前保持原生填充样式，始终可见 |
| `text-wrap: balance` | 标题换行 | 普通换行 |
| `<dialog>.showModal()` | 对话框（Dialog）与抽屉（Drawer） | 控制台警告，不打开 |
| `<search>` 元素 | 组件目录筛选容器 | 语义退化为普通分组，筛选功能不受影响 |
| Popover API + CSS Anchor Positioning | 下拉菜单（Menu）、浮层卡片（Popover）、自定义下拉（Select）与通知容器（Toast） | Menu 支持锚定定位时走原生；Popover / Select / 无锚定 Menu 走 `popover="manual"` + `Corn._place` 视口翻转与限高内滚；连 Popover 都不支持时退回 `hidden` + 绝对定位（Toast 退回固定定位容器） |
| `<dialog>` 焦点恢复 | 关闭对话框 / 抽屉后焦点回到触发按钮 | 浏览器原生恢复时显式 `focus()` 为无操作；不自动恢复的引擎由组件补上 |

## 实际验证范围（截至本轮）

- **已测**（Playwright 1.64.0，本地与 CI headless）：
  - Chromium：全量 11 套件（`pages` / `home` / `codePop` / `components` / `theme` / `motion` / `motionLab` / `fidelity` / `edges` / `regressions` / `workbench`），桌面与窄屏 320 / 390 / 768，动态覆盖全部 29 个组件页与双主题。
  - Firefox、WebKit：`edges` / `components` / `workbench` / `regressions` / `theme` 5 套件。Menu 按特性检测选择定位分支；JS 回退路径另经强制降级单独测试。
  - Node 22：SSR 环境下 `@corn-ui/css/esm` 默认导出与具名导出烟测、压缩产物 `node --check`。
- **未测**：正式发布版 Safari（Playwright WebKit 只是引擎级近似）、真实手机功耗与每秒帧成本、读屏器（NVDA / VoiceOver）、真实 Windows 高对比度（现有 forced-colors 断言是 Chromium 模拟）。
- forced-colors 下，不确定进度条在“减少动效”时只显示轨道，没有移动段；spinner 只有完整圆环，没有缺口弧线。状态仍由 `aria-busy` / `role=status` 表达。

## 待真机手工核对

以下项目无法在 headless 中伪造，需要真机走一遍：

- 手机（iOS / Android 各一）：首页玉米粒场景滚动的实际功耗与掉帧情况；toast 悬停暂停在触摸设备上的等价行为（点住 toast 应暂停）；底部抽屉与安全区（`safe-area-inset-bottom`）。
- VoiceOver（Mac + iOS）：菜单/浮层/自定义下拉播报、对话框与抽屉进出、toast live region 播报、组件目录筛选结果计数播报。
- Windows 高对比度实机：radio / switch / segmented / select 选中态，progress 与 spinner 的可见性。
- Safari 正式版：菜单定位分支、对话框/抽屉关闭后焦点回归，以及深浅色与 `auto` 主题切换。
