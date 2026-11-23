"""Generate self-contained AI Skill catalog (references/catalog.md) from tokens & registry."""
import re

from . import tokens as tk
from .paths import CATALOG_MD, GENERATED_BANNER, UI_SRC

CSS_CLASS = re.compile(r"(?<![\w-])\.(corn-[a-z0-9-]+)")
DATA_HOOK = re.compile(r"\b(data-corn-[a-z0-9-]+)\b")
JS_API = re.compile(r"\bCorn\.([A-Za-z0-9_]+)\s*=")
JS_EVENT = re.compile(r"\bCorn\.emit\([^,]+,\s*['\"]([a-z0-9:-]+)['\"]")


def _strip_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", "", text, flags=re.S)


def _unique(items) -> list[str]:
    seen, out = set(), []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def extract_classes(css_text: str) -> list[str]:
    return _unique(CSS_CLASS.findall(_strip_comments(css_text)))


def extract_hooks(component) -> list[str]:
    texts = []
    if component.js:
        texts.append(component.js.read_text(encoding="utf-8"))
    texts += [ex.code for ex in component.examples]
    return _unique(h for t in texts for h in DATA_HOOK.findall(t))


def extract_js_apis(js_text: str) -> list[str]:
    return _unique(f"Corn.{name}" for name in JS_API.findall(js_text))


def extract_events(js_text: str) -> list[str]:
    return _unique(f"corn:{ev}" for ev in JS_EVENT.findall(js_text))


def _md_code(items: list[str], empty: str = "—") -> str:
    return " ".join(f"`{x}`" for x in items) if items else empty


def _esc_cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ").strip()


def _render_tokens(data: dict) -> list[str]:
    lines = [
        "## 2. 全量语义 Token 速查表",
        "",
        "> 换肤只需覆写原始品牌色（如 `--corn-maize` / `--corn-husk`）或对应语义变量；`accent-hover`/`accent-soft`/`brand-hover`/`brand-soft`/`focus-glow`/`shadow-card-hover` 全部基于 `color-mix()` 派生，零残色泄漏。",
        "",
        "| 语义变量 | 浅色定义（解析值） | 深色定义（解析值） |",
        "| --- | --- | --- |",
    ]
    for key in data["theme"]["light"]:
        l_raw, d_raw = data["theme"]["light"][key], data["theme"]["dark"][key]
        l_res, d_res = tk.theme_value(data, key, "light"), tk.theme_value(data, key, "dark")
        l_disp = f"`{_esc_cell(l_raw)}`" + (f" (`{_esc_cell(l_res)}`)" if l_res != l_raw else "")
        d_disp = f"`{_esc_cell(d_raw)}`" + (f" (`{_esc_cell(d_res)}`)" if d_res != d_raw else "")
        lines.append(f"| `--corn-{key}` | {l_disp} | {d_disp} |")
    lines += [
        "",
        "### 原始色板、字体、圆角、间距、动效与别名",
        "",
        "| 组 | 变量与值 |",
        "| --- | --- |",
    ]
    for group in tk.FLAT + tk.SCALED + ("alias",):
        entries = [f"`{tk.var_name(group, k)}`: `{_esc_cell(v)}`" for k, v in data.get(group, {}).items()]
        lines.append(f"| `{group}` | " + " · ".join(entries) + " |")
    return lines


def _render_runtime(components) -> list[str]:
    core_text = (UI_SRC / "core.js").read_text(encoding="utf-8")
    core_apis = extract_js_apis(core_text)
    core_hooks = _unique(DATA_HOOK.findall(core_text))
    core_events = extract_events(core_text)
    comp_apis = _unique(api for c in components if c.js for api in extract_js_apis(c.js.read_text(encoding="utf-8")))
    comp_events = _unique(ev for c in components if c.js for ev in extract_events(c.js.read_text(encoding="utf-8")))
    base_cls = _unique(
        cls for name in ("base.css", "motion.css", "utilities.css")
        for cls in extract_classes((UI_SRC / name).read_text(encoding="utf-8"))
    )
    return [
        "## 3. 基础工具类与运行时 API",
        "",
        f"- **排版 / 布局 / 动效工具类**（`base.css` / `motion.css` / `utilities.css`）：{_md_code(base_cls)}",
        f"- **核心 JS API**（`window.Corn` & `@corn-ui/css/esm`）：{_md_code(_unique(core_apis + comp_apis))}",
        f"- **全局声明式钩子**：{_md_code(core_hooks)}",
        f"- **自定义事件**（全部冒泡）：{_md_code(_unique(core_events + comp_events))}",
        "- **主题与动效属性**：`data-corn-theme=\"light\" | \"dark\" | \"auto\"`（支持系统深色跟随）、`data-corn-motion=\"reduce\" | \"full\"`。",
    ]


def _render_components(components, groups: dict) -> list[str]:
    lines = [
        f"## 4. 组件目录（共 {len(components)} 个，动态生成）",
        "",
        "| 组件 | 名称 | 分组 | 模式 | 核心钩子 / API |",
        "| --- | --- | --- | --- | --- |",
    ]
    for c in components:
        mode = f"JS (`{c.name}.js`)" if c.js else "纯 CSS"
        hooks = extract_hooks(c)
        apis = extract_js_apis(c.js.read_text(encoding="utf-8")) if c.js else []
        lines.append(f"| `{c.name}` | {c.title} | {groups.get(c.group, c.group)} | {mode} | {_md_code(_unique(hooks + apis))} |")
    lines.append("")
    for gid, glabel in groups.items():
        group_comps = [c for c in components if c.group == gid]
        if not group_comps:
            continue
        lines += [f"### {glabel}（`{gid}`）", ""]
        for c in group_comps:
            css_text = c.css.read_text(encoding="utf-8")
            classes = extract_classes(css_text)
            hooks = extract_hooks(c)
            js_text = c.js.read_text(encoding="utf-8") if c.js else ""
            apis = extract_js_apis(js_text) if js_text else []
            events = extract_events(js_text) if js_text else []
            mode = f"需要 `corn.js`（源码 `{c.name}.js`）" if c.js else "纯 CSS（零 JS）"
            lines += [
                f"#### {c.title}（`{c.name}`）",
                "",
                f"- **简介**：{c.summary}",
                f"- **依赖**：{mode}",
                f"- **类名与变体**：{_md_code(classes)}",
            ]
            if hooks:
                lines.append(f"- **`data-corn-*` 钩子**：{_md_code(hooks)}")
            if apis:
                lines.append(f"- **JS API**：{_md_code(apis)}")
            if events:
                lines.append(f"- **自定义事件**：{_md_code(events)}")
            if c.usage:
                lines.append(f"- **用法要点**：{c.usage}")
            if c.rules:
                lines.append("- **规则**：" + "；".join(c.rules))
            if c.examples:
                snippet = c.examples[0].code.strip()
                lines += ["", f"最小可用示例（{c.examples[0].title}）：", "", "```html", snippet, "```", ""]
    return lines


def render_catalog(data: dict, components, groups: dict) -> str:
    version = data.get("$meta", {}).get("version", "0.1.0")
    lines = [
        f"<!-- {GENERATED_BANNER} -->",
        f"# Corn UI 自包含速查目录（v{version}）",
        "",
        "> 本文件由 `scripts/build.py` 从 `packages/tokens/tokens.json` 与 `packages/ui/components/` 自动生成。即使本 Skill 脱离 Corn UI 源码仓独立安装，也可仅凭本文件零幻觉使用全部 Token、组件类名、钩子、JS API 与 HTML 片段。",
        "",
        "## 1. 快速接入命令",
        "",
        "```html",
        "<!-- 零构建 HTML：浅色默认，可设 data-corn-theme=\"light\" | \"dark\" | \"auto\" -->",
        "<html lang=\"zh-CN\" data-corn-theme=\"auto\">",
        "  <head>",
        "    <link rel=\"stylesheet\" href=\"corn-tokens.css\">",
        "    <link rel=\"stylesheet\" href=\"corn.css\">",
        "    <script src=\"corn.js\" defer></script> <!-- 仅交互组件需要 -->",
        "  </head>",
        "  <body class=\"corn-body\">…</body>",
        "</html>",
        "```",
        "",
        "```bash",
        "# 包管理器接入（React / Vue / Next.js / Tailwind v4）",
        "pnpm add @corn-ui/tokens @corn-ui/css",
        "```",
        "",
        "```js",
        "// ESM（SSR 安全，SPA 挂载/卸载调用 init / destroy）",
        "import '@corn-ui/tokens/css';",
        "import '@corn-ui/css';",
        "import { init, destroy, setTheme, toast } from '@corn-ui/css/esm';",
        "```",
        "",
        "- **Tailwind v4**：`@import \"@corn-ui/tokens/css\"; @import \"@corn-ui/tokens/tailwind\"; @import \"tailwindcss\"; @import \"@corn-ui/css\";`",
        "- **SwiftUI**：直接引入生成的 `packages/tokens/CornTokens.swift`（`@corn-ui/tokens/swift`）使用 `CornTokens.light` / `CornTokens.dark` / `CornTokens.theme(for: colorScheme)`。",
        "- **W3C DTCG**：消费 `packages/tokens/tokens.dtcg.json`（`@corn-ui/tokens/dtcg`）。",
        "",
        *_render_tokens(data),
        "",
        *_render_runtime(components),
        "",
        *_render_components(components, groups),
    ]
    return "\n".join(lines).rstrip() + "\n"


def generated_files(data: dict, components, groups: dict) -> dict:
    return {CATALOG_MD: render_catalog(data, components, groups)}
