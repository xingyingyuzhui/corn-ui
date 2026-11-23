"""{{@directive}} implementations: HTML generated from tokens and the registry.

Every number or colour shown on the site comes from here, so the demo can
never drift from tokens.json or the component folders again.
"""
import re
from html import escape

from . import tokens as tk
from .paths import DEMO_ASSETS, BuildError
from .specimen import NOTES, deps_text, specimen, template

CSS_COMMENTS = re.compile(r"/\*.*?\*/", re.S)
CORN_CLASS = re.compile(r"(?<![\w-])(\.corn-[a-z][a-z0-9-]*)")
CORN_HOOK = re.compile(r"\b(data-corn-[a-z0-9-]+)\b")
COB_ABBR = {"tabs": "页签", "menu": "菜单", "empty": "空态", "tooltip": "气泡"}
SEARCH_ALIASES = {"progress": ["skeleton", "骨架屏", "spinner", "加载"], "surface": ["divider", "分割线"]}


def _rgba(value: str):
    v = value.strip()
    if v == "transparent":
        return [0.0, 0.0, 0.0, 0.0]
    if v.startswith("#"):
        h = v[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        rgb = [float(int(h[i:i + 2], 16)) for i in (0, 2, 4)]
        a = int(h[6:8], 16) / 255.0 if len(h) == 8 else 1.0
        return rgb + [a]
    if v.startswith("color-mix("):
        inner = v[v.index("(") + 1:-1]
        parts = [p.strip() for p in inner.split(",")]
        def _part(s):
            m = re.match(r"^(.*?)\s+([\d.]+)%$", s)
            return (_rgba(m.group(1)), float(m.group(2)) / 100.0) if m else (_rgba(s), None)
        (c1, p1), (c2, p2) = _part(parts[1]), _part(parts[2])
        if p1 is None and p2 is None:
            p1, p2 = 0.5, 0.5
        elif p1 is None:
            p1 = 1.0 - p2
        elif p2 is None:
            p2 = 1.0 - p1
        w = p1 + p2 or 1.0
        p1, p2 = p1 / w, p2 / w
        a = c1[3] * p1 + c2[3] * p2
        if a <= 0:
            return [0.0, 0.0, 0.0, 0.0]
        return [(c1[i] * c1[3] * p1 + c2[i] * c2[3] * p2) / a for i in range(3)] + [a]
    nums = [float(x) for x in re.split(r"[\s,/]+", v[v.index("(") + 1:v.index(")")].strip()) if x]
    return nums[:3] + [nums[3] if len(nums) > 3 else 1.0]


def _over(fg, bg):
    a = fg[3]
    return [fg[i] * a + bg[i] * (1 - a) for i in range(3)] + [1.0]


def _lum(c):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])


def _ratio(a, b) -> float:
    hi, lo = sorted((_lum(a), _lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


class Directives:
    def __init__(self, data, components, patterns, groups, prefix, current=""):
        self.data, self.components, self.patterns = data, components, patterns
        self.groups, self.prefix, self.current = groups, prefix, current

    def table(self) -> dict:
        return {
            "swatches": self.swatches,
            "theme-table": self.theme_table,
            "token-table": self.token_table,
            "component-grid": self.component_grid,
            "component-filter": self.component_filter,
            "component-nav": self.component_nav,
            "component-cob": self.component_cob,
            "palette-cob": self.palette_cob,
            "patterns": self.render_patterns,
            "stat": self.stat,
            "motion-source": self.motion_source,
        }

    MOTION_SOURCE = {
        "motion-field.js": "js/motion-field.js",
        "motion-studies.js": "js/motion-studies.js",
        "motion-lab.css": "css/motion-lab.css",
        "motion-studies.css": "css/motion-studies.css",
    }

    def motion_source(self, name):
        if name not in self.MOTION_SOURCE:
            raise BuildError(f"@motion-source: '{name}' is not in the allowlist")
        return escape((DEMO_ASSETS / self.MOTION_SOURCE[name]).read_text(encoding="utf-8"))

    # --- foundations -----------------------------------------------------
    def swatches(self, *keys):
        cells = []
        for key in keys:
            if key not in self.data["color"]:
                raise BuildError(f"@swatches: unknown color '{key}'")
            hexv = self.data["color"][key]
            cells.append(
                f'<li class="swatch" data-reveal><span class="swatch-chip" style="background:var(--corn-{key})"></span>'
                f'<span class="swatch-name">{key}</span><span class="swatch-hex corn-mono">{hexv}</span>'
                f'<button type="button" class="swatch-copy" data-copy="var(--corn-{key})" '
                f'aria-label="复制 var(--corn-{key})">复制变量</button></li>')
        return f'<ul class="swatch-grid" role="list">{"".join(cells)}</ul>'

    PALETTE_FAMILIES = [
        ("surface", ["void", "paper", "panel", "panel-hover", "paper-3", "raised"]),
        ("ink", ["ink-deep", "ink-sunken", "ink", "ink-2", "ink-elevated", "ink-3", "ink-hover", "muted", "muted-2", "ondark-muted", "ondark-subtle"]),
        ("brand", ["maize", "maize-hover", "maize-soft", "maize-deep", "husk", "husk-deep", "sage", "celadon"]),
        ("semantic", ["danger", "alert", "alert-text", "control-line", "ondark-control-line"]),
    ]

    def palette_cob(self):
        known = {k for _, keys in self.PALETTE_FAMILIES for k in keys}
        extra = [k for k in self.data["color"] if k not in known]
        rows = []
        for family, base_keys in self.PALETTE_FAMILIES:
            keys = base_keys + extra if family == "semantic" else base_keys
            cells = []
            for key in keys:
                if key not in self.data["color"]:
                    raise BuildError(f"@palette-cob: unknown color '{key}'")
                cells.append(
                    f'<button type="button" class="cob-k" style="--k:var(--corn-{key})" '
                    f'data-copy="var(--corn-{key})" aria-label="复制 var(--corn-{key})" '
                    f'title="{key} · {self.data["color"][key]}"></button>')
            rows.append(f'<div class="cob-row" data-family="{family}">{"".join(cells)}</div>')
        return f'<div class="cob" data-cob>{"".join(rows)}</div>'

    def component_cob(self):
        links, used = [], set()
        for _gid, _label, items in self._by_group():
            for c in items:
                zh = c.title.split()[0]
                short = COB_ABBR.get(c.name, zh[:2])
                if short in used and len(zh) >= 2:
                    short = zh[0] + zh[-1]
                if short in used:
                    short = c.name[:2].upper()
                used.add(short)
                hint = escape(f"{c.title} · components/{c.name}")
                links.append(
                    f'<a class="cob-k cob-k-label" href="{self.prefix}components/{c.name}.html" '
                    f'aria-label="{escape(c.title)}" title="{escape(c.title)}" data-cob-label="{hint}">'
                    f'<span aria-hidden="true">{escape(short)}</span></a>')
        return ('<div class="cob cob-components" data-cob data-cols="6">'
                f'{"".join(links)}</div>')

    def _theme_contrast(self, key: str, theme: str):
        page = _rgba(tk.theme_value(self.data, "bg", theme))
        pair_map = {
            "bg": ("fg", "bg"), "surface": ("fg", "surface"),
            "surface-raised": ("fg", "surface-raised"), "surface-hover": ("fg", "surface-hover"),
            "code-bg": ("code-fg", "code-bg"), "solid-bg": ("solid-fg", "solid-bg"),
            "accent": ("accent-fg", "accent"), "brand": ("brand-fg", "brand"),
        }
        fg_key, bg_key = pair_map.get(key, (key, "bg"))
        bg = _over(_rgba(tk.theme_value(self.data, bg_key, theme)), page)
        fg = _over(_rgba(tk.theme_value(self.data, fg_key, theme)), bg)
        return _ratio(fg, bg), f"--corn-{fg_key} / --corn-{bg_key}"

    def theme_table(self, *keys):
        rows = []
        for key in keys:
            if key not in self.data["theme"]["light"]:
                raise BuildError(f"@theme-table: unknown semantic token '{key}'")
            cells = []
            for t in tk.THEMES:
                r, pair = self._theme_contrast(key, t)
                cells.append(
                    f'<td><span class="theme-chip" style="background:{escape(tk.theme_value(self.data, key, t))}"></span>'
                    f'<code class="corn-mono">{escape(self.data["theme"][t][key])}</code>'
                    f'<span class="theme-ratio corn-mono" title="WCAG 对比度（{pair}）">{r:.1f}:1</span></td>')
            rows.append(
                f'<tr><th scope="row"><span class="theme-var"><code class="corn-mono">--corn-{key}</code>'
                f'<button type="button" class="theme-copy" data-copy="var(--corn-{key})" '
                f'aria-label="复制 var(--corn-{key})">复制</button></span></th>{"".join(cells)}</tr>')
        return ('<table class="corn-table theme-table"><thead><tr><th scope="col">语义变量</th>'
                '<th scope="col">浅色（含对比度）</th><th scope="col">深色（含对比度）</th></tr></thead>'
                f'<tbody>{"".join(rows)}</tbody></table>')

    def token_table(self, group):
        if group not in self.data:
            raise BuildError(f"@token-table: unknown group '{group}'")
        rows = "".join(
            f'<tr><th scope="row"><code class="corn-mono">{tk.var_name(group, k)}</code></th>'
            f'<td><code class="corn-mono">{escape(v)}</code></td></tr>'
            for k, v in self.data[group].items())
        return ('<table class="corn-table"><thead><tr><th scope="col">变量</th><th scope="col">值</th>'
                f'</tr></thead><tbody>{rows}</tbody></table>')

    def stat(self, what):
        values = {
            "components": len(self.components),
            "examples": sum(len(c.examples) for c in self.components) + len(self.patterns),
            "tokens": sum(len(self.data[g]) for g in tk.FLAT + tk.SCALED)
            + len(self.data["theme"]["light"]),
            "scripted": sum(1 for c in self.components if c.js),
        }
        if what not in values:
            raise BuildError(f"@stat: unknown stat '{what}'")
        return str(values[what])

    # --- registry views --------------------------------------------------
    def _by_group(self):
        for gid, label in self.groups.items():
            items = [c for c in self.components if c.group == gid]
            if items:
                yield gid, label, items

    def component_filter(self):
        options = "".join(f'<option value="{escape(gid)}">{escape(label)}</option>'
                          for gid, label, _items in self._by_group())
        return f'''<search class="comp-filter" data-comp-filter hidden>
  <form class="comp-filter-form" data-comp-filter-form>
    <div class="comp-filter-field">
      <label for="comp-filter-q">搜索组件</label>
      <input id="comp-filter-q" class="corn-input" type="search" name="q" autocomplete="off"
             placeholder="组件名、描述或类名（如 corn-btn）">
    </div>
    <div class="comp-filter-field comp-filter-group">
      <label for="comp-filter-group">分组</label>
      <select id="comp-filter-group" class="corn-select" data-corn-select name="group">
        <option value="">全部分组</option>{options}</select>
    </div>
    <div class="comp-filter-field">
      <span>依赖模式</span>
      <div class="corn-tabs comp-filter-modes" data-corn-segmented role="group" aria-label="依赖模式筛选">
        <button type="button" data-comp-mode="" aria-pressed="true">全部</button>
        <button type="button" data-comp-mode="css" aria-pressed="false">纯 CSS</button>
        <button type="button" data-comp-mode="js" aria-pressed="false">需 JS</button>
      </div>
    </div>
    <button type="reset" class="corn-btn corn-btn-ghost corn-btn-sm">重置</button>
  </form>
  <p class="comp-filter-status" role="status" aria-live="polite" data-comp-filter-status></p>
</search>
<div class="comp-filter-empty" data-comp-filter-empty hidden>
  <p>没有匹配的组件。</p>
  <button type="button" class="corn-btn corn-btn-soft corn-btn-sm" data-comp-filter-clear>清除筛选</button>
</div>'''

    def _search_tokens(self, c) -> str:
        css_text = CSS_COMMENTS.sub("", c.css.read_text(encoding="utf-8"))
        classes = list(dict.fromkeys(CORN_CLASS.findall(css_text)))
        hooks = list(dict.fromkeys(CORN_HOOK.findall(css_text + "\n" + "\n".join(e.code for e in c.examples))))
        return " ".join([c.title, c.name, c.summary] + classes + hooks + SEARCH_ALIASES.get(c.name, []))

    def component_grid(self):
        blocks = []
        for gid, label, items in self._by_group():
            cards = []
            for c in items:
                mode = "js" if c.js else "css"
                badge = '<span class="corn-tag corn-tag-brand">JS</span>' if c.js else '<span class="corn-tag">CSS</span>'
                terms = escape(self._search_tokens(c))
                cards.append(
                    f'<a class="corn-card corn-card-link comp-card" data-reveal '
                    f'data-component="{escape(c.name)}" data-group="{escape(gid)}" '
                    f'data-mode="{mode}" data-search="{terms}" '
                    f'href="{self.prefix}components/{c.name}.html"><span class="comp-path corn-mono">'
                    f'components/{c.name}</span><span class="comp-name">{escape(c.title)}</span>'
                    f'<span class="comp-desc">{escape(c.summary)}</span><span class="comp-foot">'
                    f'<span class="corn-tag">{len(c.examples)} 个示例</span>{badge}</span></a>')
            blocks.append(f'<section class="comp-group" data-group="{escape(gid)}">'
                          f'<h2 class="corn-eyebrow">{escape(label)}</h2>'
                          f'<div class="comp-grid">{"".join(cards)}</div></section>')
        return "".join(blocks)

    def component_nav(self, current=""):
        current = current or self.current
        out, here = [], ' aria-current="page"'
        for gid, label, items in self._by_group():
            links = "".join(
                f'<li><a href="{self.prefix}components/{c.name}.html"'
                f'{here if c.name == current else ""}>{escape(c.title)}</a></li>'
                for c in items)
            out.append(f'<p class="side-group">{escape(label)}</p><ul role="list">{links}</ul>')
        return "".join(out)

    def render_patterns(self):
        deps = (template("deps-pattern-css", deps_text(False), "html", NOTES["deps"])
                + template("deps-pattern-js", deps_text(True), "html", NOTES["deps"]))
        cards = [specimen(p, f"pattern-{p.slug}", f"场景 · {p.title}",
                          deps_tpl="deps-pattern-js" if p.js else "deps-pattern-css", needs_js=p.js)
                 for p in self.patterns]
        return deps + "\n".join(cards)
