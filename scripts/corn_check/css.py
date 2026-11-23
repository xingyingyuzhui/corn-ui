"""CSS hygiene: token-only colours in the library, balanced comments/braces."""
import re

from corn_build.paths import (
    COMPONENTS,
    CORN_CSS,
    CORN_MIN_CSS,
    DEMO_ASSETS,
    LAYER_ORDER,
    TOKENS_CSS,
    TOKENS_MIN_CSS,
    TOKENS_TAILWIND_CSS,
    UI_SRC,
    rel,
)

NAMED_COLORS = (
    "white|black|red|blue|green|yellow|orange|purple|pink|gray|grey|silver|gold|"
    "navy|teal|aqua|cyan|magenta|lime|maroon|olive|indigo|violet|brown|beige|ivory|"
    "coral|salmon|crimson|tomato|khaki|wheat|tan|plum|orchid|turquoise|skyblue|"
    "steelblue|slategray|slategrey|lightgray|lightgrey|darkgray|darkgrey|dimgray|"
    "dimgrey|whitesmoke|snow|aliceblue|ghostwhite|seashell|linen|cornsilk|lavender|"
    "mintcream|honeydew|azure|rebeccapurple|cornflowerblue"
)
COLOR = re.compile(
    rf"#[0-9a-fA-F]{{3,8}}\b"
    rf"|\b(?:rgba?|hsla?|oklch|oklab|lch|lab|hwb|color)\("
    rf"|(?<![\w-])(?:{NAMED_COLORS})(?![\w-])",
    re.I,
)
STRING = re.compile(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'')


def strip_comments(text):
    return re.sub(r"/\*.*?\*/", "", text, flags=re.S)


def _strip_strings(text):
    return STRING.sub('""', text)


def balanced(text):
    """Return an error string if comments or braces are unbalanced."""
    depth, i = 0, 0
    while i < len(text):
        if text.startswith("/*", i):
            end = text.find("*/", i + 2)
            if end < 0:
                return "unterminated comment"
            i = end + 2
            continue
        if text.startswith("*/", i):
            return f"stray '*/' at offset {i} (comment closed early?)"
        ch = text[i]
        if ch in "\"'":
            j = i + 1
            while j < len(text) and text[j] != ch:
                j += 2 if text[j] == "\\" else 1
            if j >= len(text):
                return f"unterminated string at offset {i}"
            i = j + 1
            continue
        depth += {"{": 1, "}": -1}.get(ch, 0)
        if depth < 0:
            return f"unexpected '}}' at offset {i}"
        i += 1
    return None if depth == 0 else f"{depth} unclosed '{{'"


def library_css():
    yield from sorted(UI_SRC.glob("*.css"))
    yield from sorted(COMPONENTS.glob("*/*.css"))


def check(report):
    for path in library_css():
        body = strip_comments(path.read_text(encoding="utf-8"))
        for n, line in enumerate(body.splitlines(), 1):
            if COLOR.search(_strip_strings(line)):
                report.fail(f"css: literal colour in {rel(path)}:{n}: {line.strip()} (use a token)")
    every = (
        list(library_css())
        + [CORN_CSS, CORN_MIN_CSS, TOKENS_CSS, TOKENS_MIN_CSS, TOKENS_TAILWIND_CSS]
        + sorted(DEMO_ASSETS.rglob("*.css"))
    )
    for path in every:
        err = balanced(path.read_text(encoding="utf-8"))
        if err:
            report.fail(f"css: {rel(path)}: {err}")
    for path, needed in (
        (TOKENS_CSS, (LAYER_ORDER, "@layer corn.tokens {")),
        (CORN_CSS, (LAYER_ORDER, "@layer corn.base {", "@layer corn.components {", "@layer corn.utilities {")),
    ):
        text = path.read_text(encoding="utf-8")
        for token in needed:
            if token not in text:
                report.fail(f"css: {rel(path)} missing cascade layer '{token}'")
    report.info(f"css: {len(every)} stylesheets parsed, library colours token-only, @layer verified")
