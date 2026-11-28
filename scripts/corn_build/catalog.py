"""Generate self-contained AI Skill catalog (references/catalog.md) from tokens & registry."""
import re

from .bundle import JS_CORE
from . import tokens as tk
from . import tokens_export as te
from .paths import CATALOG_MD, GENERATED_BANNER, UI_SRC

CSS_CLASS = re.compile(r"(?<![\w-])\.(corn-[a-z0-9-]+)")
DATA_HOOK = re.compile(r"\b(data-corn-[a-z0-9-]+)\b")
DATA_TOAST = re.compile(r"\b(data-toast-[a-z0-9-]+)\b")
JS_API = re.compile(r"\bCorn\.([A-Za-z][A-Za-z0-9_]*)\s*=")
JS_EVENT = re.compile(r"\bCorn\.emit\([^,]+,\s*['\"]([a-z0-9:-]+)['\"]")
DEFINE_SEL = re.compile(r"Corn\.define\(\s*'[\w-]+'\s*,\s*'([^']+)'")

INTERNAL_HOOKS, GLOBAL_ATTRS = {"data-corn-theming"}, {"data-corn-theme", "data-corn-motion"}
INTERNAL_CLASSES = {"corn-select-native"}
FOREIGN_CLASSES = {"form": {"corn-btn", "corn-btn-soft"}, "select": {"corn-input-group"}}
MIX_SHORT = re.compile(
    r"color-mix\(in srgb,\s*\{(?:color|theme)\.([\w-]+)\}\s*([^,]+),\s*(transparent|\{(?:color|theme)\.[\w-]+\})\)"
)

# Per-component demo deduplication: (regex, keep_count, optional_comment)
TRIM_RULES = {
    "button": [(r'[ \t]*<button\b[^>]*>.*?</button>\n?', 3, "")],
    "form": [(r'[ \t]*<div class="corn-field">.*?</div>\n?', 2, "")],
    "choice": [(r'[ \t]*<label\b[^>]*>.*?</label>\n?', 2, "")],
    "select": [(r'[ \t]*<option\b[^>]*>.*?</option>\n?', 2, "")],
    "card": [(r'[ \t]*<a\b[^>]*class="[^"]*\bcorn-card\b[^"]*"[^>]*>.*?</a>\n?', 1, "")],
    "tag": [(r'[ \t]*<span\b[^>]*class="[^"]*\bcorn-tag\b[^"]*"[^>]*>.*?</span>\n?', 3, "")],
    "table": [(r'[ \t]*<tr\b[^>]*><th scope="row">.*?</tr>\n?', 1, "")],
    "stat": [(r'[ \t]*<div\b[^>]*class="corn-stat"[^>]*>.*?</div>\n?', 1, "")],
    "avatar": [(r'[ \t]*<span\b[^>]*class="[^"]*\bcorn-avatar\b[^"]*"[^>]*>.*?</span>\n?', 2, "")],
    "badge": [(r'[ \t]*<span\b[^>]*class="[^"]*\bcorn-badge\b[^"]*"[^>]*>.*?</span>\n?', 2, "")],
    "alert": [(r'[ \t]*<div\b[^>]*class="[^"]*\bcorn-alert\b[^"]*"[^>]*>.*?</div>\n?', 1, "")],
    "progress": [(r'[ \t]*<div class="corn-field">.*?</div>\n?', 1, "")],
    "toast": [(r'[ \t]*<button\b[^>]*>.*?</button>\n?', 1, "")],
    "tooltip": [(r'[ \t]*<span class="corn-tooltip"[^>]*>.*?</span>\s*</span>\n?', 1, "")],
    "menu": [(r'[ \t]*<button[^>]*role="menuitem"[^>]*>.*?</button>\n?', 2, "")],
    "drawer": [(r'[ \t]*<dialog\b[^>]*>.*?</dialog>\n?', 1, "left/bottom 同理")],
    "tabs": [
        (r'[ \t]*<button[^>]*role="tab"[^>]*>.*?</button>\n?', 2, ""),
        (r'[ \t]*<div[^>]*role="tabpanel"[^>]*>.*?</div>\n?', 2, ""),
    ],
    "accordion": [(r'[ \t]*<details\b[^>]*>.*?</details>\n?', 1, '同组 name="faq" 互斥')],
    "surface": [
        (r'[ \t]*<button\b[^>]*>.*?</button>\n?', 2, ""),
        (r'[ \t]*<span class="corn-tag[^>]*>.*?</span>\n?', 1, ""),
    ],
    "breadcrumb": [(r'[ \t]*<nav\b[^>]*>.*?</nav>\n?', 1, "")],
    "pagination": [(r'[ \t]*<a\b[^>]*>.*?</a>\n?', 3, "")],
}


def _strip_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", "", text, flags=re.S)


def _unique(items) -> list[str]:
    return list(dict.fromkeys(items))


def _base_classes() -> set[str]:
    return set(_unique(
        cls for name in ("base.css", "motion.css", "utilities.css")
        for cls in CSS_CLASS.findall(_strip_comments((UI_SRC / name).read_text(encoding="utf-8")))
    ))


def extract_classes(css_text: str, comp_name: str | None = None, base_cls: set[str] | None = None) -> list[str]:
    raw = _unique(CSS_CLASS.findall(_strip_comments(css_text)))
    if comp_name is None:
        return [c for c in raw if c not in INTERNAL_CLASSES]
    skip = set(INTERNAL_CLASSES) | FOREIGN_CLASSES.get(comp_name, set())
    if base_cls and comp_name != "surface":
        skip |= base_cls
    out = [c for c in raw if c not in skip]
    if comp_name == "select" and "corn-select" not in out:
        out.insert(0, "corn-select")
    if comp_name == "surface":
        out = _unique(["corn-dark", "corn-light"] + out)
    return out


def extract_hooks(component) -> list[str]:
    js_text = component.js.read_text(encoding="utf-8") if component.js else ""
    texts = ([js_text] if js_text else []) + [ex.code for ex in component.examples]
    skip = INTERNAL_HOOKS | GLOBAL_ATTRS
    hooks = [h for t in texts for h in DATA_HOOK.findall(t) if h not in skip]
    if component.name == "toast":
        hooks += [h for t in texts for h in DATA_TOAST.findall(t)]
    if not hooks and js_text:
        hooks += [sel for sel in DEFINE_SEL.findall(js_text) if sel.startswith(".")]
        if "data-placement" in js_text:
            hooks.append("data-placement")
    return _unique(hooks)


def extract_js_apis(js_text: str) -> list[str]:
    return _unique(f"Corn.{name}" for name in JS_API.findall(js_text) if not name.startswith("_"))


def extract_events(js_text: str, hooks: list[str] | None = None) -> list[str]:
    evs = [f"corn:{ev}" for ev in JS_EVENT.findall(js_text)]
    if "Corn._modal(" in js_text:
        evs.append("corn:close")
    if hooks and "data-corn-dismissible" in hooks:
        evs.append("corn:dismiss")
    return _unique(evs)


def _md_list(items: list[str], empty: str = "—") -> str:
    return f"`{', '.join(items)}`" if items else empty


def _esc_cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ").strip()


def _shorten_mix(raw: str) -> str:
    def repl(m):
        ref, pct, other = m.groups()
        if other == "transparent":
            return f"{ref}/{pct.strip()}"
        return f"mix({ref} {pct.strip()},{re.sub(r'\{(?:color|theme)\.([\w-]+)\}', r'\1', other)})"
    return MIX_SHORT.sub(repl, raw)


def _fmt_theme_val(data: dict, key: str, theme: str) -> str:
    raw = data["theme"][theme][key]
    if key.startswith("shadow-"):
        return f"`{_esc_cell(_shorten_mix(raw))}`"
    res = tk.theme_value(data, key, theme)
    if "color-mix(" in raw:
        return f"`{te.format_hex(tk.parse_color(res))}`"
    return f"`{_esc_cell(res)}`"


def _compact_svg(match: re.Match) -> str:
    tag = match.group(0)
    if "corn-stat-spark" in tag:
        return tag
    cls = re.search(r'\bclass="([^"]+)"', tag)
    return f'<svg{f" class={chr(34)}{cls.group(1)}{chr(34)}" if cls else ""} aria-hidden="true"/>'


def _trim_elements(html: str, pattern: str, limit: int, note: str = "") -> str:
    matches = list(re.finditer(pattern, html, re.S))
    if len(matches) <= limit:
        return html
    out, pos = [], 0
    for idx, m in enumerate(matches):
        if idx < limit:
            out.append(html[pos:m.end()])
        elif idx == limit:
            out.append(html[pos:m.start()] + (f"<!-- {note} -->\n" if note else ""))
        else:
            out.append(html[pos:m.start()])
        pos = m.end()
    out.append(html[pos:])
    return "".join(out)


def _compact_snippet(code: str, comp_name: str) -> str:
    s = re.sub(r"\s*<script\b[^>]*>.*?</script>", "", code, flags=re.S)
    s = re.sub(r'src="data:image/svg\+xml,[^"]+"', 'src="avatar.svg"', s)
    s = re.sub(r"<svg\b[^>]*>.*?</svg>", _compact_svg, s, flags=re.S)
    s = re.sub(r'\s*<span[^>]*\bid="[^"]*-out"[^>]*>.*?</span>', "", s, flags=re.S)
    s = re.sub(r">\s+(<svg[^>]*/>)\s+</", r">\1</", s)
    if comp_name == "drawer":
        s = re.sub(r'[ \t]*<button[^>]*data-corn-drawer-open="drw-(?:left|bottom)"[^>]*>.*?</button>\n?', "", s)
    elif comp_name == "select":
        s = re.sub(r'\s*<div class="corn-cluster">.*?</div>', "", s, flags=re.S)
    elif comp_name == "progress":
        s = re.sub(r'\s*<div><button[^>]*id="pg-step"[^>]*>.*?</button></div>', "", s)
    for pat, limit, note in TRIM_RULES.get(comp_name, ()):
        s = _trim_elements(s, pat, limit, note)
    if comp_name == "drawer":
        s = _trim_elements(s, r'[ \t]*<p>.*?</p>\n?', 1)
    elif comp_name == "menu":
        s = re.sub(r'[ \t]*<div class="corn-menu-sep"[^>]*></div>\n?', "", s)
    if comp_name == "code":
        return "\n".join(line.rstrip() for line in s.splitlines() if line.strip())
    s = s.strip()
    m = re.fullmatch(r'<div class="corn-(?:cluster|stack|grid)[^"]*"[^>]*>(.*)</div>', s, flags=re.S)
    if m and m.group(1).count("<div") == m.group(1).count("</div"):
        s = m.group(1)
    joined = "".join(line.strip() for line in s.splitlines() if line.strip())
    if len(joined) <= 260:
        return joined
    return re.sub(r">(?=<(?:dialog|div|nav|section|table|thead|tbody|form|details|ol|ul|button|a |input|select|label|h[1-6]|p[ >]))", ">\n", joined)


def _render_tokens(data: dict) -> list[str]:
    lines = [
        "## 2. 全量语义 Token 速查表", "",
        "> 换肤只需覆写 `--corn-maize` / `--corn-husk` 或语义变量；半透明边框、`*-soft`、`focus-glow`、`shadow-*` 均经 `color-mix()` 派生。", "",
        "| 语义变量 | 浅色 | 深色 |", "| --- | --- | --- |",
    ]
    for key in data["theme"]["light"]:
        lines.append(f"| `--corn-{key}` | {_fmt_theme_val(data, key, 'light')} | {_fmt_theme_val(data, key, 'dark')} |")
    lines += ["", "### 原始 Token（flat `--corn-<key>` · scaled `--corn-<group>-<key>`）", "", "| 组 | 键 值 |", "| --- | --- |"]
    for group in tk.FLAT + tk.SCALED + ("alias",):
        lines.append(f"| `{group}` | " + " · ".join(f"{k} `{_esc_cell(v)}`" for k, v in data.get(group, {}).items()) + " |")
    return lines


def _render_runtime(components) -> list[str]:
    core_text = "\n".join((UI_SRC / name).read_text(encoding="utf-8") for name in JS_CORE)
    core_apis = extract_js_apis(core_text)
    core_hooks = _unique(h for h in DATA_HOOK.findall(core_text) if h not in INTERNAL_HOOKS)
    core_events = extract_events(core_text)
    comp_apis = _unique(api for c in components if c.js for api in extract_js_apis(c.js.read_text(encoding="utf-8")))
    comp_events = _unique(ev for c in components if c.js for ev in extract_events(c.js.read_text(encoding="utf-8")))
    base_cls = _unique(cls for name in ("base.css", "motion.css", "utilities.css")
                       for cls in extract_classes((UI_SRC / name).read_text(encoding="utf-8")))
    return [
        "## 3. 基础工具类与运行时 API", "",
        f"- **基础类**（`base`/`motion`/`utilities`）：{_md_list(base_cls)}",
        f"- **公开 JS API**（`window.Corn` & `@corn-ui/css/esm`）：{_md_list(_unique(core_apis + comp_apis))}",
        f"- **全局钩子**：{_md_list(core_hooks)}",
        f"- **自定义事件**（冒泡）：{_md_list(_unique(core_events + comp_events))}",
        '- **主题与动效**：`data-corn-theme="light" | "dark" | "auto"` · `data-corn-motion="reduce" | "full"`。',
    ]


def _render_components(components, groups: dict) -> list[str]:
    base_cls = _base_classes()
    lines = [
        f"## 4. 组件目录（共 {len(components)} 个，动态生成）", "",
        "| 组件 | 交互钩子 / API |", "| --- | --- |",
    ]
    for c in components:
        hooks = extract_hooks(c)
        apis = extract_js_apis(c.js.read_text(encoding="utf-8")) if c.js else []
        if hooks or apis:
            lines.append(f"| `{c.name}` | {_md_list(_unique(hooks + apis))} |")
    lines.append("")
    for gid, glabel in groups.items():
        group_comps = [c for c in components if c.group == gid]
        if not group_comps:
            continue
        lines += [f"### {glabel}（`{gid}`）", ""]
        for c in group_comps:
            classes = extract_classes(c.css.read_text(encoding="utf-8"), c.name, base_cls)
            hooks = extract_hooks(c)
            js_text = c.js.read_text(encoding="utf-8") if c.js else ""
            apis, events = (extract_js_apis(js_text) if js_text else []), extract_events(js_text, hooks)
            tag = f"JS `{c.name}.js`" if c.js else "纯 CSS"
            lines += [f"#### {c.title}（`{c.name}`） · {tag}", f"- **类名**：{_md_list(classes)}"]
            inter = [x for x in (
                f"钩子 {_md_list(hooks)}" if hooks else "",
                f"API {_md_list(apis)}" if apis else "",
                f"事件 {_md_list(events)}" if events else "",
            ) if x]
            if inter:
                lines.append("- **交互**：" + " · ".join(inter))
            if c.usage or not c.rules:
                lines.append(f"- **用法**：{c.usage or c.summary}")
            if c.rules:
                lines.append("- **规则**：" + "；".join(c.rules))
            if c.examples:
                # A minimal example is already copy-ready, including any local event handlers.
                minimal = next((ex for ex in c.examples if ex.slug == "minimal"), None)
                snippet = minimal.code.rstrip() if minimal else _compact_snippet(c.examples[0].code, c.name)
                lines += ["```html", snippet, "```", ""]
    return lines


def render_catalog(data: dict, components, groups: dict) -> str:
    version = data.get("$meta", {}).get("version", "0.1.0")
    lines = [
        f"<!-- {GENERATED_BANNER} -->", f"# Corn UI 自包含速查目录（v{version}）", "",
        "> 由 `scripts/build.py` 自动生成；脱离源码仓独立安装 Skill 时仅凭本文件即可零幻觉使用全量 Token、类名、钩子、API 与最小 HTML。", "",
        "## 1. 快速接入", "",
        "```html",
        '<html lang="zh-CN" data-corn-theme="auto"><head>',
        '  <link rel="stylesheet" href="corn-tokens.css"><link rel="stylesheet" href="corn.css"><script src="corn.js" defer></script>',
        '</head><body class="corn-body">…</body></html>', "```", "",
        "```js",
        "// pnpm add @corn-ui/tokens @corn-ui/css（ESM 内置 SSR 安全保护）",
        "import '@corn-ui/tokens/css'; import '@corn-ui/css';",
        "import Corn, { init, destroy, setTheme, toast, config } from '@corn-ui/css/esm';", "```", "",
        "```css",
        "/* Tailwind v4：务必在最顶部先声明层序，避免 Preflight 压过 Corn 样式 */",
        "@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;",
        '@import "tailwindcss"; @import "@corn-ui/tokens/css"; @import "@corn-ui/tokens/tailwind"; @import "@corn-ui/css";', "```", "",
        "- **SwiftUI**：`@corn-ui/tokens/swift`（`CornTokens.light` / `dark` / `theme(for:)`） · **W3C DTCG**：`@corn-ui/tokens/dtcg`。", "",
        *_render_tokens(data), "", *_render_runtime(components), "", *_render_components(components, groups),
    ]
    return "\n".join(lines).rstrip() + "\n"


def generated_files(data: dict, components, groups: dict) -> dict:
    return {CATALOG_MD: render_catalog(data, components, groups)}
