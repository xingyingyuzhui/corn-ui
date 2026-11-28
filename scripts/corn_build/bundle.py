"""Assemble distributable CSS/JS bundles, ESM+SSR wrapper, .d.ts, and minified builds."""
import re

from . import tokens as tk
from .paths import (
    CORN_DTS, CORN_ESM_JS, CORN_MIN_CSS, CORN_MIN_JS,
    GENERATED_BANNER, LAYER_ORDER, TOKENS_MIN_CSS, UI_SRC, rel,
)

VERSION = "0.1.0"
CSS_BASE, CSS_UTILITIES, JS_CORE = ("base.css", "motion.css"), ("utilities.css",), ("core.js", "motion.js")
REGEX_KEYWORDS = {"return", "case", "throw", "in", "of", "typeof", "void", "delete", "new", "else", "do", "yield", "await"}
COND_KEYWORDS = {"if", "while", "for", "with"}
REGEX_PREV_CHARS = set("([{:;,=!&|?+-*%^~<>")
EXPR_BRACE_PREV = set("([:,=!&|?+-*%^~<>") | (REGEX_KEYWORDS - {"else", "do"})
CSS_URL_RE = re.compile(r"url\(", re.I)

DTS_METHODS = (
    ("define", "(name: string, selector: string, setup: CornHookSetup): void"),
    ("init", "(root?: Document | Element | DocumentFragment): void"),
    ("destroy", "(root?: Document | Element | DocumentFragment): void"),
    ("config", "(opts?: CornConfig): CornConfig"),
    ("reducedMotion", "(): boolean"),
    ("afterAnimation", "(el: Element, done: () => void): void"),
    ("replay", "(el: Element | null | undefined, cls: string): void"),
    ("motion", "(el: Element | null | undefined, preset: CornMotion): Animation | null"),
    ("setTheme", "(theme: CornTheme | (string & {})): void"),
    ("flip", "(container: Element, mutate: () => void): void"),
    ("emit", "<T = unknown>(el: EventTarget, name: string, detail?: T): void"),
    ("uid", "(prefix?: string): string"),
    ("toast", "(opts?: ToastOptions): ToastHandle | undefined"),
    ("copyText", "(text: string): Promise<boolean>"),
    ("closeDialog", "(dialog: HTMLDialogElement, value?: string): void"),
    ("closeDrawer", "(drawer: HTMLDialogElement, value?: string): void"),
)
ESM_EXPORTS = (
    "init", "define", "destroy", "config", "setTheme", "flip", "replay", "motion", "emit",
    "uid", "reducedMotion", "afterAnimation", "toast", "copyText", "closeDialog", "closeDrawer",
)


def _section(path) -> str:
    return f"/* --- {rel(path)} --- */\n{path.read_text(encoding='utf-8').strip()}\n"


def _layer(name: str, sections: list[str]) -> str:
    return f"@layer {name} {{\n{chr(10).join(sections).strip()}\n}}\n"


def render_css(components) -> str:
    return "\n".join([
        f"/* Corn UI component layer — {GENERATED_BANNER}\n"
        "   Load corn-tokens.css first. Sources: packages/ui/src and packages/ui/components/<name>/ */\n",
        f"{LAYER_ORDER}\n",
        _layer("corn.base", [_section(UI_SRC / name) for name in CSS_BASE]),
        _layer("corn.components", [_section(c.css) for c in components]),
        _layer("corn.utilities", [_section(UI_SRC / name) for name in CSS_UTILITIES]),
    ])


def render_js(components) -> str:
    parts = [f"/* Corn UI behaviours — {GENERATED_BANNER}\n   Optional. Auto-initialises [data-corn-*] hooks; API on window.Corn. */\n"]
    parts += [_section(UI_SRC / name) for name in JS_CORE] + [_section(c.js) for c in components if c.js]
    return "\n".join(parts)


def render_esm(components, version: str = VERSION) -> str:
    body = "\n".join([_section(UI_SRC / name) for name in JS_CORE] + [_section(c.js) for c in components if c.js]).strip()
    exports = "\n".join(f"export const {n} = call('{n}');" for n in ESM_EXPORTS)
    return f"""/* Corn UI behaviours (ESM) — {GENERATED_BANNER}
   SSR-safe: DOM mounting runs only when window and document exist. */
const hasDOM = typeof window !== 'undefined' && typeof document !== 'undefined';

if (hasDOM) {{
{body}
}}

const noop = () => {{}};
let ssrSeq = 0;
const ssrCfg = {{ locale: 'zh-CN', i18n: {{}} }};
const ssrStub = {{
  version: '{version}',
  define: noop, init: noop, destroy: noop, replay: noop, motion: () => null, setTheme: noop,
  emit: noop, toast: noop, closeDialog: noop, closeDrawer: noop,
  reducedMotion: () => true,
  uid: (prefix) => (prefix || 'corn') + '-' + ++ssrSeq,
  copyText: () => Promise.resolve(false),
  afterAnimation: (el, done) => {{ if (typeof done === 'function') done(); }},
  flip: (c, mutate) => {{ if (typeof mutate === 'function') mutate(); }},
  config(opts) {{
    if (opts && typeof opts === 'object') {{
      if (opts.locale) ssrCfg.locale = String(opts.locale);
      if (opts.i18n && typeof opts.i18n === 'object') Object.assign(ssrCfg.i18n, opts.i18n);
    }}
    return {{ locale: ssrCfg.locale, i18n: Object.assign({{}}, ssrCfg.i18n) }};
  }},
}};

const Corn = hasDOM ? (window.Corn || ssrStub) : ssrStub;
const call = (name) => (...args) =>
  (typeof Corn[name] === 'function' ? Corn[name](...args) : ssrStub[name](...args));

export const version = Corn.version || '{version}';
{exports}
export {{ Corn }};
export default Corn;
"""


def render_dts() -> str:
    api = "\n".join(f"  {n}{sig};" for n, sig in DTS_METHODS)
    fns = "\n".join(f"export declare function {n}{sig};" for n, sig in DTS_METHODS)
    return f"""/* Corn UI TypeScript definitions — {GENERATED_BANNER} */

export type CornMotion = 'enter' | 'change' | 'confirm';
export type CornTheme = 'light' | 'dark' | 'auto';
export type CornToastTone = 'brand' | 'accent' | 'danger' | 'success' | 'warning' | 'info' | (string & {{}});
export type CornTeardown = () => void;
export type CornHookSetup = (el: HTMLElement) => void | CornTeardown;

export interface CornI18n {{ copied?: string; copyFailed?: string; toastTitle?: string; toastClose?: string; selectSearch?: string; selectEmpty?: string; }}
export interface CornConfig {{ locale?: string; i18n?: CornI18n; }}
export interface ToastAction {{ label: string; onClick?: (handle: ToastHandle) => boolean | void; }}
export interface ToastOptions {{
  title?: string | null; message?: string | null; tone?: CornToastTone | null;
  duration?: number | string | null; action?: ToastAction | null;
}}
export interface ToastHandle {{ close(): void; element: HTMLDivElement; }}
export interface CornChangeDetail {{ index: number; value: string; }}
export interface CornSelectDetail {{ value: string; item: HTMLElement; checked?: boolean; }}
export interface CornCloseDetail {{ value: string; }}
export interface CornEventMap {{
  'corn:change': CustomEvent<CornChangeDetail>; 'corn:select': CustomEvent<CornSelectDetail>;
  'corn:close': CustomEvent<CornCloseDetail>; 'corn:dismiss': CustomEvent<undefined>;
}}

export interface CornAPI {{
  readonly version: string;
{api}
}}

export declare const version: string;
{fns}
export declare const Corn: CornAPI;
export default Corn;

declare global {{
  interface Window {{ Corn: CornAPI; }}
  interface HTMLElementEventMap extends CornEventMap {{}}
  interface DocumentEventMap extends CornEventMap {{}}
}}
"""


def _scan_quoted(text: str, i: int, n: int) -> int:
    ch, j = text[i], i + 1
    while j < n and text[j] != ch:
        j += 2 if text[j] == "\\" else 1
    return j + 1


def _minify_css_chunk(chunk: str) -> str:
    chunk = re.sub(r"\s+", " ", chunk)
    chunk = re.sub(r"(--[\w-]+)\s*:\s+([;}])", "\\1:\x00\\2", chunk)
    chunk = re.sub(r"\s*([{};,>~])\s*", r"\1", chunk)
    chunk = re.sub(r"([:(])\s+", r"\1", chunk)
    chunk = re.sub(r"\s+(\)|!important)", r"\1", chunk)
    return re.sub(r"(?<!\x00);}", "}", chunk).replace("\x00", " ")


def _css_token_join(buf: list[str], out: list[str], next_ch: str) -> bool:
    prev = buf[-1] if buf else (out[-1][-1] if out and out[-1] else "")
    return bool(prev and next_ch and (prev.isalnum() or prev in "_-%") and (next_ch.isalnum() or next_ch in "_-#%"))


def minify_css(text: str) -> str:
    """Strip comments & excess whitespace while preserving strings, unquoted url(), space toggles and calc()."""
    out, buf, i, n = [], [], 0, len(text)
    def flush():
        if buf:
            out.append(_minify_css_chunk("".join(buf))); buf.clear()
    while i < n:
        ch = text[i]
        if ch in "\"'":
            flush(); j = _scan_quoted(text, i, n); out.append(text[i:j]); i = j
        elif ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2); nxt = n if end < 0 else end + 2
            if nxt < n and _css_token_join(buf, out, text[nxt]): buf.append(" ")
            i = nxt
        elif ch in "uU" and CSS_URL_RE.match(text, i) and (i == 0 or not (text[i - 1].isalnum() or text[i - 1] in "_-")):
            k = i + 4
            while k < n and text[k] in " \t\r\n": k += 1
            if k < n and text[k] not in "\"'":
                flush(); j = k
                while j < n and text[j] != ")": j += 2 if text[j] == "\\" else 1
                out.append(f"url({text[k:j].strip()})"); i = j + 1; continue
            buf.append(ch); i += 1
        else:
            buf.append(ch); i += 1
    flush()
    return "/* GENERATED */\n" + "".join(out).strip() + "\n"


def _regex_allowed(prev: str) -> bool:
    return not prev or prev in REGEX_PREV_CHARS or prev in REGEX_KEYWORDS or prev in (")cond", "}block")


def _scan_tpl_part(text: str, i: int, n: int) -> tuple[str, int, bool]:
    j = i + 1
    while j < n:
        if text[j] == "\\": j += 2
        elif text[j] == "`": return text[i:j + 1], j + 1, False
        elif text[j] == "$" and j + 1 < n and text[j + 1] == "{": return text[i:j + 2], j + 2, True
        else: j += 1
    return text[i:n], n, False


def _scan_regex(text: str, i: int, n: int) -> int:
    j, in_cls = i + 1, False
    while j < n and (in_cls or text[j] != "/"):
        if text[j] == "\\": j += 2; continue
        in_cls = True if text[j] == "[" else (False if text[j] == "]" else in_cls)
        j += 1
    j += 1
    while j < n and text[j].isalpha(): j += 1
    return j


def minify_js(text: str) -> str:
    """Strip comments, blank lines, and extra indentation while keeping ASI, templates & regexes safe."""
    out, i, n, prev, tpl_stack, paren_stack, brace_stack = [], 0, len(text), "", [], [], []
    while i < n:
        ch = text[i]
        if ch in "\"'":
            j = _scan_quoted(text, i, n); out.append(text[i:j]); prev, i = ch, j
        elif ch == "`" or (ch == "}" and tpl_stack and tpl_stack[-1] == 0):
            if ch == "}": tpl_stack.pop()
            part, i, opened = _scan_tpl_part(text, i, n); out.append(part)
            if opened: tpl_stack.append(0)
            prev = "{" if opened else "`"
        elif ch == "/" and i + 1 < n and text[i + 1] == "/":
            end = text.find("\n", i + 2); i = n if end < 0 else end
        elif ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2); chunk = text[i:n if end < 0 else end + 2]
            out.append("\n" if "\n" in chunk else " "); i = n if end < 0 else end + 2
        elif ch == "/" and _regex_allowed(prev):
            j = _scan_regex(text, i, n); out.append(text[i:j]); prev, i = "/", j
        elif ch in " \t\r":
            if out and not out[-1].endswith((" ", "\n")): out.append(" ")
            i += 1
        elif ch == "\n":
            if out and out[-1] == " ": out.pop()
            if out and not out[-1].endswith("\n"): out.append("\n")
            i += 1
        elif ch.isalnum() or ch in "_$":
            j = i + 1
            while j < n and (text[j].isalnum() or text[j] in "_$"): j += 1
            tok = text[i:j]; out.append(tok); prev, i = tok, j
        elif text[i:i + 2] in ("++", "--", "=>"):
            tok = text[i:i + 2]; out.append(tok); prev, i = tok, i + 2
        else:
            if ch == "(": paren_stack.append(prev in COND_KEYWORDS); prev = ch
            elif ch == ")": prev = ")cond" if (paren_stack and paren_stack.pop()) else ")"
            elif ch == "{":
                if tpl_stack: tpl_stack[-1] += 1
                brace_stack.append(prev in EXPR_BRACE_PREV); prev = ch
            elif ch == "}":
                if tpl_stack: tpl_stack[-1] -= 1
                prev = "}expr" if (brace_stack and brace_stack.pop()) else "}block"
            else: prev = ch
            out.append(ch); i += 1
    return "/* GENERATED */\n" + "".join(out).strip() + "\n"


def extra_generated_files(data, components) -> dict:
    version = data.get("$meta", {}).get("version", VERSION)
    return {
        TOKENS_MIN_CSS: minify_css(tk.render_css(data)),
        CORN_MIN_CSS: minify_css(render_css(components)),
        CORN_MIN_JS: minify_js(render_js(components)),
        CORN_ESM_JS: render_esm(components, version),
        CORN_DTS: render_dts(),
    }
