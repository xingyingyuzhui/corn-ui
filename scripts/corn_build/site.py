"""Assemble dist/: generated bundles, static pages, one page per component."""
import json
import re
import shutil
from html import escape

from . import bundle
from . import tokens as tk
from .directives import Directives
from .paths import (CORN_CSS, CORN_JS, DEMO_ASSETS, DEMO_LAYOUTS, DEMO_PAGES, DIST,
                    TOKENS_CSS, BuildError, rel)
from .registry import load_components, load_groups, load_patterns
from .specimen import NOTES, deps_text, specimen, template
from .templating import check_resolved, render

PAGE_META = re.compile(r"\A<!--\s*(\{.*?\})\s*-->[ \t]*\n", re.S)
CSS_COMMENTS = re.compile(r"/\*.*?\*/", re.S)
CORN_CLASS = re.compile(r"(?<![\w-])(\.corn-[a-z][a-z0-9-]*)")
CORN_HOOK = re.compile(r"\b(data-corn-[a-z0-9-]+)\b")
GLOBAL_HOOKS = {"data-corn-theme", "data-corn-motion", "data-corn-theming"}

PLAYGROUNDS = {
    "button": '<button type="button" class="corn-btn corn-btn-ink">保存设置</button>',
    "tag": '<span class="corn-tag corn-tag-brand corn-tag-dot">运行中</span>',
    "alert": (
        '<div class="corn-alert corn-alert-accent" role="note">'
        '<span class="corn-alert-icon" aria-hidden="true">'
        '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">'
        '<path d="M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5ZM8 4.8v3.9M8 11.2h.01" '
        'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>'
        '<p class="corn-alert-title">今晚有霜冻风险</p>'
        '<p class="corn-alert-body">预报最低 1°C，建议提前覆膜。</p></div>'
    ),
    "progress": '<progress class="corn-progress" max="100" value="65" aria-label="完成进度">65%</progress>',
    "card": (
        '<article class="corn-card corn-card-pad">'
        '<span class="corn-eyebrow">Field · 07</span>'
        '<h3 class="corn-h3">东坡 7 号地</h3>'
        '<p class="corn-card-desc">土壤湿度 31%，预计 40 分钟后达到目标值。</p></article>'
    ),
    "badge": '<span class="corn-badge corn-badge-danger">9</span>',
    "avatar": '<span class="corn-avatar" aria-label="玉米">玉米</span>',
}


def extract_api(c) -> tuple:
    """Extract core .corn-* classes, data-corn-* hooks and dependency mode."""
    css_text = CSS_COMMENTS.sub("", c.css.read_text(encoding="utf-8"))
    classes = list(dict.fromkeys(CORN_CLASS.findall(css_text)))
    sources = [css_text, c.usage]
    if c.js:
        sources.append(c.js.read_text(encoding="utf-8"))
    for ex in c.examples:
        sources.append(ex.code)
    hooks = [h for h in dict.fromkeys(CORN_HOOK.findall("\n".join(sources))) if h not in GLOBAL_HOOKS]
    if c.js:
        mode = ("含 JS", f"corn-tokens.css + corn.css + corn.js（{c.name}.js）")
    elif any(ex.js for ex in c.examples):
        mode = ("纯 CSS · 可选 JS", "corn-tokens.css + corn.css（交互需 corn.js）")
    else:
        mode = ("纯 CSS", "corn-tokens.css + corn.css")
    return classes, hooks, mode


def generated_files(data, components) -> dict:
    return {
        TOKENS_CSS: tk.render_css(data),
        CORN_CSS: bundle.render_css(components),
        CORN_JS: bundle.render_js(components),
    }


def stale(files: dict) -> list:
    return [p for p, text in files.items()
            if not p.exists() or p.read_text(encoding="utf-8") != text]


class Site:
    def __init__(self):
        self.data = tk.load()
        self.groups = load_groups()
        self.components = load_components()
        self.patterns = load_patterns()
        self.written = []

    # --- helpers ---------------------------------------------------------
    def _layout(self, name: str) -> str:
        path = DEMO_LAYOUTS / f"{name}.html"
        if not path.exists():
            raise BuildError(f"missing layout {rel(path)}")
        return path.read_text(encoding="utf-8")

    def _style_links(self, prefix: str, styles) -> str:
        links = []
        for name in styles or ():
            if not (DEMO_ASSETS / "css" / name).is_file():
                raise BuildError(f"missing stylesheet assets/css/{name}")
            links.append(f'<link rel="stylesheet" href="{prefix}assets/css/{escape(name)}">\n')
        return "".join(links)

    def write_page(self, out: str, ctx: dict, layout="page", current="-"):
        prefix = "../" * out.count("/")
        directives = Directives(self.data, self.components, self.patterns, self.groups,
                                prefix, current).table()
        styles = ctx.pop("styles", ())
        ctx = {"ROOT": prefix, "nav": "", "current": current,
               "extra_styles": self._style_links(prefix, styles), **ctx}
        where = f"dist/{out}"
        ctx["content"] = render(ctx["content"], ctx, directives, where)
        html = render(self._layout(layout), ctx, directives, where)
        if ctx["nav"]:
            html = html.replace(f'data-nav="{ctx["nav"]}"', f'data-nav="{ctx["nav"]}" aria-current="page"')
        check_resolved(html, where)
        dest = DIST / out
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(html, encoding="utf-8")
        self.written.append((out, len(html.encode("utf-8"))))

    # --- pages -----------------------------------------------------------
    def static_pages(self):
        for path in sorted(DEMO_PAGES.rglob("*.html")):
            text = path.read_text(encoding="utf-8")
            m = PAGE_META.match(text)
            if not m:
                raise BuildError(f'{rel(path)}: first line must be <!-- {{"title": ...}} -->')
            meta = json.loads(m.group(1))
            ctx = {"title": escape(meta["title"]), "nav": meta.get("nav", ""),
                   "styles": meta.get("styles", ()), "content": text[m.end():]}
            self.write_page(path.relative_to(DEMO_PAGES).as_posix(), ctx,
                            meta.get("layout", "page"))

    def component_page(self, i: int):
        c = self.components[i]
        tpls = [template(f"src-{c.name}-css", c.css.read_text(encoding="utf-8"), "css", NOTES["css"]),
                template(f"deps-{c.name}", deps_text(False, c.usage), "html", NOTES["deps"]),
                template(f"deps-{c.name}-js", deps_text(True, c.usage), "html", NOTES["deps"])]
        if c.js:
            tpls.append(template(f"src-{c.name}-js", c.js.read_text(encoding="utf-8"), "js", NOTES["js"]))
        cards = []
        for ex in c.examples:
            deps = f"deps-{c.name}-js" if ex.js else f"deps-{c.name}"
            cards.append(specimen(ex, f"{c.name}-{ex.slug}", f"{c.title} · {ex.title}",
                                  f"src-{c.name}-css", f"src-{c.name}-js" if c.js else "",
                                  deps, needs_js=ex.js))
        js_tag = (f'<span class="corn-tag corn-tag-brand corn-tag-dot">JS · {c.name}.js</span>'
                  if c.js else '<span class="corn-tag">纯 CSS</span>')
        rules = "".join(f"<li>{escape(r)}</li>" for r in c.rules)
        pager = self._pager(i)
        has_wb = c.name in PLAYGROUNDS
        workbench = "{{> workbench}}" if has_wb else ""
        toc = self._toc(c, has_wb)
        api_sec = self._api_section(c)
        content = f"""<header class="doc-head" data-reveal>
  <span class="corn-eyebrow">Components / {escape(self.groups[c.group])}</span>
  <h1 class="corn-h2" data-split>{escape(c.title)}</h1>
  <p class="corn-lead">{escape(c.summary)}</p>
  <div class="doc-facts"><span class="corn-tag">{len(c.examples)} 个示例</span>
    <span class="corn-tag">components/{c.name}/{c.name}.css</span>{js_tag}</div>
  {toc}
</header>
{workbench}
{api_sec}
{"".join(tpls)}
<div class="specimen-list">{"".join(cards)}</div>
<section class="doc-rules" id="rules" data-reveal><h2 class="corn-h3">用法规则</h2><ul class="corn-list">{rules}</ul></section>
{pager}"""
        ctx = {"title": escape(c.title), "nav": "components",
               "styles": ["workbench.css"] if has_wb else [], "content": content}
        if has_wb:
            preview = PLAYGROUNDS[c.name]
            ctx.update({"wb_name": c.name, "wb_preview": preview, "wb_code": escape(preview)})
        self.write_page(f"components/{c.name}.html", ctx, layout="docs", current=c.name)

    def _toc(self, c, has_wb: bool) -> str:
        items = []
        if has_wb:
            items.append('<a href="#playground">参数工作台</a>')
        items.append('<a href="#api">API 速查</a>')
        for ex in c.examples:
            items.append(f'<a href="#{c.name}-{ex.slug}">{escape(ex.title)}</a>')
        items.append('<a href="#rules">用法规则</a>')
        return f'<nav class="doc-toc" aria-label="本页目录">{"".join(items)}</nav>'

    def _api_section(self, c) -> str:
        classes, hooks, (mode_label, mode_files) = extract_api(c)
        cls_html = "".join(f'<code class="doc-api-chip corn-mono">{escape(k)}</code>' for k in classes)
        if hooks:
            hook_html = "".join(
                f'<code class="doc-api-chip doc-api-chip--hook corn-mono">{escape(h)}</code>' for h in hooks
            )
        else:
            hook_html = '<span class="doc-api-empty">无（纯 CSS / 原生语义）</span>'
        usage_row = (f'<dt>使用说明</dt><dd class="doc-api-usage">{escape(c.usage)}</dd>'
                     if c.usage else "")
        badge_cls = "corn-tag corn-tag-brand" if c.js else "corn-tag"
        return f"""<section class="doc-api" id="api" aria-labelledby="api-title" data-reveal>
  <div class="doc-api-head">
    <h2 id="api-title" class="corn-h3">API 速查</h2>
    <span class="{badge_cls}">{escape(mode_label)}</span>
  </div>
  <dl class="doc-api-grid">
    <dt>依赖文件</dt><dd class="doc-api-mode corn-mono">{escape(mode_files)}</dd>
    <dt>核心类名</dt><dd class="doc-api-chips">{cls_html}</dd>
    <dt>JS 钩子</dt><dd class="doc-api-chips">{hook_html}</dd>
    {usage_row}
  </dl>
</section>"""

    def _pager(self, i: int) -> str:
        links = []
        for j, label, cls in ((i - 1, "上一个", "pager-prev"), (i + 1, "下一个", "pager-next")):
            if 0 <= j < len(self.components):
                c = self.components[j]
                links.append(f'<a class="pager-link {cls}" href="{{{{ROOT}}}}components/{c.name}.html">'
                             f'<span class="corn-eyebrow">{label}</span><span>{escape(c.title)}</span></a>')
        return f'<nav class="pager" aria-label="组件翻页">{"".join(links)}</nav>'

    # --- entry -----------------------------------------------------------
    def build(self):
        files = generated_files(self.data, self.components)
        for path, text in files.items():
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                path.write_text(text, encoding="utf-8")
        if DIST.exists():
            shutil.rmtree(DIST)
        shutil.copytree(DEMO_ASSETS, DIST / "assets")
        (DIST / "assets" / "corn").mkdir()
        for path in files:
            shutil.copy2(path, DIST / "assets" / "corn" / path.name)
        self.static_pages()
        for i in range(len(self.components)):
            self.component_page(i)
        return files
