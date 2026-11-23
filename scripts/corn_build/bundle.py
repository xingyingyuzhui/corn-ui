"""Assemble distributable CSS/JS bundles, ESM+SSR wrapper, .d.ts, and minified builds."""
import re

from . import tokens as tk
from .paths import (
    CORN_DTS,
    CORN_ESM_JS,
    CORN_MIN_CSS,
    CORN_MIN_JS,
    GENERATED_BANNER,
    LAYER_ORDER,
    TOKENS_MIN_CSS,
    UI_SRC,
    rel,
)

CSS_BASE = ("base.css", "motion.css")
CSS_UTILITIES = ("utilities.css",)
JS_CORE = ("core.js",)
REGEX_KEYWORDS = {
    "return", "case", "throw", "in", "of", "typeof", "void",
    "delete", "new", "else", "do", "yield", "await",
}
REGEX_PREV_CHARS = set("([{:;,=!&|?+-*%^~<>")


def _section(path) -> str:
    return f"/* --- {rel(path)} --- */\n{path.read_text(encoding='utf-8').strip()}\n"


def _layer(name: str, sections: list[str]) -> str:
    body = "\n".join(sections).strip()
    return f"@layer {name} {{\n{body}\n}}\n"


def render_css(components) -> str:
    parts = [
        f"/* Corn UI component layer — {GENERATED_BANNER}\n"
        "   Load corn-tokens.css first. Sources: packages/ui/src and packages/ui/components/<name>/ */\n",
        f"{LAYER_ORDER}\n",
        _layer("corn.base", [_section(UI_SRC / name) for name in CSS_BASE]),
        _layer("corn.components", [_section(c.css) for c in components]),
        _layer("corn.utilities", [_section(UI_SRC / name) for name in CSS_UTILITIES]),
    ]
    return "\n".join(parts)


def render_js(components) -> str:
    parts = [
        f"/* Corn UI behaviours — {GENERATED_BANNER}\n"
        "   Optional. Auto-initialises [data-corn-*] hooks; API on window.Corn. */\n"
    ]
    parts += [_section(UI_SRC / name) for name in JS_CORE]
    parts += [_section(c.js) for c in components if c.js]
    return "\n".join(parts)


def render_esm(components) -> str:
    body = "\n".join(
        [_section(UI_SRC / name) for name in JS_CORE]
        + [_section(c.js) for c in components if c.js]
    ).strip()
    return f"""/* Corn UI behaviours (ESM) — {GENERATED_BANNER}
   SSR-safe: DOM mounting runs only when window and document exist. */
const hasDOM = typeof window !== 'undefined' && typeof document !== 'undefined';

if (hasDOM) {{
{body}
}}

const Corn = hasDOM ? (window.Corn || {{}}) : {{ version: '0.1.0' }};
const call = (name, fallback) => (...args) =>
  (typeof Corn[name] === 'function' ? Corn[name](...args) : fallback);

export const version = Corn.version || '0.1.0';
export const init = call('init');
export const define = call('define');
export const destroy = call('destroy');
export const setTheme = call('setTheme');
export const flip = call('flip');
export const replay = call('replay');
export const emit = call('emit');
export const uid = call('uid', '');
export const reducedMotion = call('reducedMotion', false);
export const afterAnimation = call('afterAnimation');
export const toast = call('toast');
export const copyText = call('copyText', Promise.resolve(false));
export const closeDialog = call('closeDialog');
export const closeDrawer = call('closeDrawer');
export {{ Corn }};
export default Corn;
"""


def render_dts() -> str:
    return f"""/* Corn UI TypeScript definitions — {GENERATED_BANNER} */

export type CornTheme = 'light' | 'dark' | 'auto';
export type CornToastTone = 'brand' | 'accent' | 'danger' | 'success' | 'warning' | 'info' | (string & {{}});
export type CornTeardown = () => void;
export type CornHookSetup = (el: HTMLElement) => void | CornTeardown;

export interface ToastAction {{
  label: string;
  onClick?: () => void;
}}

export interface ToastOptions {{
  title?: string | null;
  message?: string | null;
  tone?: CornToastTone | null;
  duration?: number | string | null;
  action?: ToastAction | null;
}}

export interface ToastHandle {{
  close(): void;
  element: HTMLDivElement;
}}

export interface CornChangeDetail {{
  index: number;
  value: string;
}}

export interface CornSelectDetail {{
  value: string;
  item: HTMLElement;
}}

export interface CornCloseDetail {{
  value: string;
}}

export interface CornEventMap {{
  'corn:change': CustomEvent<CornChangeDetail>;
  'corn:select': CustomEvent<CornSelectDetail>;
  'corn:close': CustomEvent<CornCloseDetail>;
  'corn:dismiss': CustomEvent<undefined>;
}}

export interface CornAPI {{
  readonly version: string;
  define(name: string, selector: string, setup: CornHookSetup): void;
  init(root?: Document | Element | DocumentFragment): void;
  destroy(root?: Document | Element | DocumentFragment): void;
  reducedMotion(): boolean;
  afterAnimation(el: Element, done: () => void): void;
  replay(el: Element | null | undefined, cls: string): void;
  setTheme(theme: CornTheme | (string & {{}})): void;
  flip(container: Element, mutate: () => void): void;
  emit<T = unknown>(el: EventTarget, name: string, detail?: T): void;
  uid(prefix?: string): string;
  toast(opts?: ToastOptions): ToastHandle | undefined;
  copyText(text: string): Promise<boolean>;
  closeDialog(dialog: HTMLDialogElement, value?: string): void;
  closeDrawer?(drawer: HTMLDialogElement, value?: string): void;
}}

export declare const version: string;
export declare function define(name: string, selector: string, setup: CornHookSetup): void;
export declare function init(root?: Document | Element | DocumentFragment): void;
export declare function destroy(root?: Document | Element | DocumentFragment): void;
export declare function reducedMotion(): boolean;
export declare function afterAnimation(el: Element, done: () => void): void;
export declare function replay(el: Element | null | undefined, cls: string): void;
export declare function setTheme(theme: CornTheme | (string & {{}})): void;
export declare function flip(container: Element, mutate: () => void): void;
export declare function emit<T = unknown>(el: EventTarget, name: string, detail?: T): void;
export declare function uid(prefix?: string): string;
export declare function toast(opts?: ToastOptions): ToastHandle | undefined;
export declare function copyText(text: string): Promise<boolean>;
export declare function closeDialog(dialog: HTMLDialogElement, value?: string): void;
export declare function closeDrawer(drawer: HTMLDialogElement, value?: string): void;
export declare const Corn: CornAPI;
export default Corn;

declare global {{
  interface Window {{
    Corn: CornAPI;
  }}
  interface HTMLElementEventMap extends CornEventMap {{}}
  interface DocumentEventMap extends CornEventMap {{}}
}}
"""


def _minify_css_chunk(chunk: str) -> str:
    chunk = re.sub(r"\s+", " ", chunk)
    chunk = re.sub(r"\s*([{};,>~])\s*", r"\1", chunk)
    chunk = re.sub(r":\s+", ":", chunk)
    chunk = re.sub(r"\(\s+", "(", chunk)
    chunk = re.sub(r"\s+\)", ")", chunk)
    chunk = re.sub(r"\s+!important", "!important", chunk)
    return re.sub(r";}", "}", chunk)


def minify_css(text: str) -> str:
    """Strip comments & excess whitespace while preserving strings, calc() and descendant :pseudo."""
    out, buf, i, n = [], [], 0, len(text)
    while i < n:
        ch = text[i]
        if ch in "\"'":
            if buf:
                out.append(_minify_css_chunk("".join(buf)))
                buf.clear()
            j = i + 1
            while j < n and text[j] != ch:
                j += 2 if text[j] == "\\" else 1
            out.append(text[i:j + 1])
            i = j + 1
        elif ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            i = n if end < 0 else end + 2
        else:
            buf.append(ch)
            i += 1
    if buf:
        out.append(_minify_css_chunk("".join(buf)))
    return "/* GENERATED */\n" + "".join(out).strip() + "\n"


def _regex_allowed(prev: str) -> bool:
    return not prev or prev in REGEX_PREV_CHARS or prev in REGEX_KEYWORDS


def minify_js(text: str) -> str:
    """Strip comments, blank lines, and extra indentation while keeping ASI & literals safe."""
    out, i, n, prev = [], 0, len(text), ""
    while i < n:
        ch = text[i]
        if ch in "\"'`":
            j = i + 1
            while j < n and text[j] != ch:
                j += 2 if text[j] == "\\" else 1
            out.append(text[i:j + 1])
            prev, i = ch, j + 1
        elif ch == "/" and i + 1 < n and text[i + 1] == "/":
            end = text.find("\n", i + 2)
            i = n if end < 0 else end
        elif ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            chunk = text[i:n if end < 0 else end + 2]
            out.append("\n" if "\n" in chunk else " ")
            i = n if end < 0 else end + 2
        elif ch == "/" and _regex_allowed(prev):
            j, in_cls = i + 1, False
            while j < n and (in_cls or text[j] != "/"):
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == "[":
                    in_cls = True
                elif text[j] == "]":
                    in_cls = False
                j += 1
            j += 1
            while j < n and text[j].isalpha():
                j += 1
            out.append(text[i:j])
            prev, i = "/", j
        elif ch in " \t\r":
            if out and not out[-1].endswith((" ", "\n")):
                out.append(" ")
            i += 1
        elif ch == "\n":
            if out and out[-1] == " ":
                out.pop()
            if out and not out[-1].endswith("\n"):
                out.append("\n")
            i += 1
        else:
            if ch.isalnum() or ch in "_$":
                j = i + 1
                while j < n and (text[j].isalnum() or text[j] in "_$"):
                    j += 1
                tok = text[i:j]
                out.append(tok)
                prev, i = tok, j
            else:
                out.append(ch)
                prev, i = ch, i + 1
    return "/* GENERATED */\n" + "".join(out).strip() + "\n"


def extra_generated_files(data, components) -> dict:
    return {
        TOKENS_MIN_CSS: minify_css(tk.render_css(data)),
        CORN_MIN_CSS: minify_css(render_css(components)),
        CORN_MIN_JS: minify_js(render_js(components)),
        CORN_ESM_JS: render_esm(components),
        CORN_DTS: render_dts(),
    }
