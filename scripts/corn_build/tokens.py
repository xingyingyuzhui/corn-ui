"""tokens.json → corn-tokens.css, plus literal & color-mix() resolution."""
import json
import re

from .paths import GENERATED_BANNER, LAYER_ORDER, TOKENS_JSON, BuildError

FLAT = ("color", "font", "motion", "layout")   # --corn-<key>
SCALED = ("radius", "space")                   # --corn-<group>-<key>
THEMES = ("light", "dark")
REF = re.compile(r"\{([\w-]+)\.([\w-]+)\}")

THEME_SELECTORS = {
    "light": ':root,\n.corn-light,\n[data-corn-theme="light"],\n[data-corn-theme="auto"]',
    "dark": '.corn-dark,\n[data-corn-theme="dark"]',
}


def load(path=TOKENS_JSON) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise BuildError(f"{path.name}: invalid JSON ({exc})") from exc
    for group in FLAT + SCALED + ("theme",):
        if not isinstance(data.get(group), dict):
            raise BuildError(f"{path.name}: missing token group '{group}'")
    light, dark = (set(data["theme"].get(t, {})) for t in THEMES)
    if light != dark:
        raise BuildError(f"{path.name}: light/dark themes differ in keys: {sorted(light ^ dark)}")
    for value in _all_values(data):
        _check_refs(data, value)
    return data


def _all_values(data):
    for group in FLAT + SCALED + ("alias",):
        yield from data.get(group, {}).values()
    for theme in THEMES:
        yield from data["theme"][theme].values()


def _check_refs(data, value):
    for group, key in REF.findall(value):
        table = data["theme"]["light"] if group == "theme" else data.get(group, {})
        if group == "alias" or key not in table:
            raise BuildError(f"tokens.json: unknown reference {{{group}.{key}}}")


def var_name(group: str, key: str) -> str:
    if group in SCALED:
        return f"--corn-{group}-{key}"
    return f"--corn-{key}"


def css_value(value: str) -> str:
    return REF.sub(lambda m: f"var({var_name(*m.groups())})", value)


def resolve(data: dict, value: str, theme: str = "light", depth: int = 0) -> str:
    """Resolve references to a literal value (used by checks & multi-platform exports)."""
    if depth > 8:
        raise BuildError(f"tokens.json: reference cycle near {value}")

    def repl(m):
        group, key = m.groups()
        raw = data["theme"][theme][key] if group == "theme" else data[group][key]
        return resolve(data, raw, theme, depth + 1)

    return REF.sub(repl, value)


def theme_value(data: dict, key: str, theme: str) -> str:
    return resolve(data, data["theme"][theme][key], theme)


def _split_top_level(text: str) -> list[str]:
    parts, buf, depth = [], [], 0
    for ch in text:
        if ch == "(":
            depth += 1
            buf.append(ch)
        elif ch == ")":
            depth -= 1
            buf.append(ch)
        elif ch == "," and depth == 0:
            parts.append("".join(buf).strip())
            buf.clear()
        else:
            buf.append(ch)
    if buf:
        parts.append("".join(buf).strip())
    return parts


def _parse_mix_arg(part: str) -> tuple[list[float], float | None]:
    part = part.strip()
    m = re.match(r"^([0-9]+(?:\.[0-9]+)?)%\s+(.+)$", part)
    if m:
        return parse_color(m.group(2)), float(m.group(1)) / 100.0
    m = re.match(r"^(.+?)\s+([0-9]+(?:\.[0-9]+)?)%$", part)
    if m:
        return parse_color(m.group(1)), float(m.group(2)) / 100.0
    return parse_color(part), None


def _color_mix(inner: str) -> list[float]:
    args = _split_top_level(inner)
    if len(args) != 3 or not args[0].lower().startswith("in srgb"):
        raise ValueError(f"unsupported color-mix(): color-mix({inner})")
    c1, p1 = _parse_mix_arg(args[1])
    c2, p2 = _parse_mix_arg(args[2])
    if p1 is None and p2 is None:
        p1 = p2 = 0.5
    elif p1 is None:
        p1 = max(0.0, 1.0 - p2)
    elif p2 is None:
        p2 = max(0.0, 1.0 - p1)
    total = p1 + p2
    if total <= 0:
        raise ValueError(f"invalid percentages in color-mix({inner})")
    alpha_mult = total if total < 1.0 else 1.0
    w1, w2 = p1 / total, p2 / total
    a1, a2 = c1[3], c2[3]
    pm_a = w1 * a1 + w2 * a2
    out_a = pm_a * alpha_mult
    if pm_a <= 0 or out_a <= 0:
        return [0.0, 0.0, 0.0, 0.0]
    rgb = [(c1[i] * a1 * w1 + c2[i] * a2 * w2) / pm_a for i in range(3)]
    return rgb + [out_a]


def parse_color(value: str) -> list[float]:
    """Parse hex (#rgb/#rgba/#rrggbb/#rrggbbaa), rgb()/rgba(), transparent, and color-mix(in srgb, ...)."""
    value = value.strip()
    low = value.lower()
    if low == "transparent":
        return [0.0, 0.0, 0.0, 0.0]
    if low.startswith("color-mix(") and value.endswith(")"):
        return _color_mix(value[len("color-mix("):-1])
    if value.startswith("#"):
        h = value[1:]
        if len(h) in (3, 4):
            h = "".join(ch * 2 for ch in h)
        if len(h) == 6:
            return [float(int(h[i:i + 2], 16)) for i in (0, 2, 4)] + [1.0]
        if len(h) == 8:
            return [float(int(h[i:i + 2], 16)) for i in (0, 2, 4)] + [int(h[6:8], 16) / 255.0]
        raise ValueError(f"unsupported hex color: {value}")
    if low.startswith(("rgb(", "rgba(")) and value.endswith(")"):
        inner = value[value.index("(") + 1:-1].strip()
        if "/" in inner:
            rgb_part, alpha_part = inner.split("/", 1)
            rgb = [float(x) for x in rgb_part.replace(",", " ").split()]
            a_str = alpha_part.strip()
            a = float(a_str[:-1]) / 100.0 if a_str.endswith("%") else float(a_str)
            return rgb[:3] + [a]
        nums = [float(x) for x in inner.split(",")]
        return nums[:3] + [nums[3] if len(nums) > 3 else 1.0]
    raise ValueError(f"unsupported color value: {value}")


def _theme_declarations(data: dict, theme: str, indent: str) -> list[str]:
    lines = [f"{indent}color-scheme: {theme};"]
    for key, value in data["theme"][theme].items():
        lines.append(f"{indent}--corn-{key}: {css_value(value)};")
    # Aliases are re-declared per theme: a var() is resolved where it is
    # declared, so a :root-only alias would freeze the light value.
    for key, value in data.get("alias", {}).items():
        lines.append(f"{indent}--corn-{key}: {css_value(value)};")
    return lines


def render_css(data: dict) -> str:
    out = [
        f"/* {GENERATED_BANNER}\n   Source: packages/tokens/tokens.json */",
        "",
        LAYER_ORDER,
        "",
        "@layer corn.tokens {",
        "  :root {",
    ]
    for group in FLAT + SCALED:
        out.append(f"    /* {group} */")
        for key, value in data[group].items():
            out.append(f"    {var_name(group, key)}: {css_value(value)};")
    out.append("  }")
    for theme in THEMES:
        sels = "\n".join(f"  {line}" for line in THEME_SELECTORS[theme].splitlines())
        out += ["", sels + " {", *_theme_declarations(data, theme, "    "), "  }"]
    out += [
        "",
        "  @media (prefers-color-scheme: dark) {",
        '    [data-corn-theme="auto"] {',
        *_theme_declarations(data, "dark", "      "),
        "    }",
        "  }",
        "}",
    ]
    return "\n".join(out) + "\n"
