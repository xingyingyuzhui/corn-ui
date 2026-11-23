"""Multi-platform token exporters: W3C DTCG JSON, SwiftUI enum, Tailwind v4 @theme."""
import json
import re

from . import tokens as tk
from .paths import GENERATED_BANNER, TOKENS_DTCG_JSON, TOKENS_SWIFT, TOKENS_TAILWIND_CSS

CUBIC_BEZIER = re.compile(r"^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$")
PX_VALUE = re.compile(r"^([-\d.]+)px$")
DIM_VALUE = re.compile(r"^-?[\d.]+(?:px|rem)$")
LEN_TOKEN = re.compile(r"^(?:0|-?[\d.]+(?:px|rem|em))$")
CLAMP_VALUE = re.compile(r"^clamp\(\s*([^,]+?)\s*,\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$")


def _camel(key: str) -> str:
    parts = re.split(r"[-_]", key)
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def format_hex(rgba: list[float]) -> str:
    """Format RGBA [0-255, 0-255, 0-255, 0-1] as DTCG-compliant #rrggbb or #rrggbbaa."""
    r, g, b = (max(0, min(255, int(round(c)))) for c in rgba[:3])
    a = max(0, min(255, int(round(rgba[3] * 255))))
    return f"#{r:02x}{g:02x}{b:02x}" if a >= 255 else f"#{r:02x}{g:02x}{b:02x}{a:02x}"


def _dtcg_font_list(value: str) -> list[str]:
    return [part.strip().strip('"').strip("'") for part in value.split(",") if part.strip()]


def _split_ws_top_level(text: str) -> list[str]:
    parts, buf, depth = [], [], 0
    for ch in text.strip():
        if ch == "(":
            depth += 1
            buf.append(ch)
        elif ch == ")":
            depth -= 1
            buf.append(ch)
        elif ch.isspace() and depth == 0:
            if buf:
                parts.append("".join(buf))
                buf.clear()
        else:
            buf.append(ch)
    if buf:
        parts.append("".join(buf))
    return parts


def _norm_dim(tok: str) -> str:
    return "0px" if tok == "0" else tok


def _parse_shadow_layer(layer: str) -> dict:
    tokens = _split_ws_top_level(layer)
    inset = False
    lengths, color_parts = [], []
    for tok in tokens:
        if tok.lower() == "inset":
            inset = True
        elif LEN_TOKEN.match(tok):
            lengths.append(_norm_dim(tok))
        else:
            color_parts.append(tok)
    if len(lengths) < 2 or not color_parts:
        raise ValueError(f"unsupported shadow layer: {layer}")
    out = {
        "color": format_hex(tk.parse_color(" ".join(color_parts))),
        "offsetX": lengths[0],
        "offsetY": lengths[1],
        "blur": lengths[2] if len(lengths) > 2 else "0px",
        "spread": lengths[3] if len(lengths) > 3 else "0px",
    }
    if inset:
        out["inset"] = True
    return out


def _parse_shadow(resolved: str):
    layers = [_parse_shadow_layer(part) for part in tk._split_top_level(resolved)]
    return layers[0] if len(layers) == 1 else layers


def _dtcg_theme_token(data: dict, theme: str, key: str, raw: str) -> dict:
    if key.startswith("shadow-"):
        resolved = tk.resolve(data, raw, theme)
        return {
            "$type": "shadow",
            "$value": _parse_shadow(resolved),
            "$extensions": {"corn.ui": {"css": tk.css_value(raw), "source": raw}},
        }
    m = re.fullmatch(r"\{([\w-]+)\.([\w-]+)\}", raw.strip())
    if m:
        grp, ref_key = m.groups()
        target = f"{{theme.{theme}.{ref_key}}}" if grp == "theme" else f"{{{grp}.{ref_key}}}"
        return {"$type": "color", "$value": target}
    resolved = tk.resolve(data, raw, theme)
    entry = {"$type": "color", "$value": format_hex(tk.parse_color(resolved))}
    if "color-mix(" in raw:
        entry["$extensions"] = {"corn.ui": {"css": tk.css_value(raw)}}
    return entry


def render_dtcg(data: dict) -> str:
    meta = data.get("$meta", {})
    doc = {
        "$description": meta.get("description", "Corn UI design tokens (W3C DTCG format)"),
        "$extensions": {
            "corn.ui": {
                "name": meta.get("name", "corn-ui-tokens"),
                "version": meta.get("version", "0.1.0"),
                "generated": GENERATED_BANNER,
            }
        },
        "color": {
            "$type": "color",
            **{k: {"$type": "color", "$value": format_hex(tk.parse_color(v))} for k, v in data["color"].items()},
        },
        "font": {
            "$type": "fontFamily",
            **{k: {"$type": "fontFamily", "$value": _dtcg_font_list(v)} for k, v in data["font"].items()},
        },
        "radius": {
            "$type": "dimension",
            **{k: {"$type": "dimension", "$value": v} for k, v in data["radius"].items()},
        },
        "space": {
            "$type": "dimension",
            **{k: {"$type": "dimension", "$value": v} for k, v in data["space"].items()},
        },
        "motion": {},
        "layout": {},
        "alias": {},
        "theme": {},
    }
    for k, v in data["motion"].items():
        m = CUBIC_BEZIER.match(v.strip())
        doc["motion"][k] = (
            {"$type": "cubicBezier", "$value": [float(x) for x in m.groups()]}
            if m else {"$type": "duration", "$value": v}
        )
    fluid = {}
    for k, v in data["layout"].items():
        val = v.strip()
        if DIM_VALUE.match(val):
            doc["layout"][k] = {"$type": "dimension", "$value": val}
        else:
            fluid[k] = val
            cm = CLAMP_VALUE.match(val)
            if cm:
                lo, _, hi = cm.groups()
                if DIM_VALUE.match(lo):
                    doc["layout"][f"{k}-min"] = {"$type": "dimension", "$value": lo}
                if DIM_VALUE.match(hi):
                    doc["layout"][f"{k}-max"] = {"$type": "dimension", "$value": hi}
    if fluid:
        doc["layout"]["$extensions"] = {"corn.ui": {"fluid": fluid}}
    theme_aliases = {}
    for k, v in data.get("alias", {}).items():
        if "{theme." in v:
            theme_aliases[k] = v
        else:
            doc["alias"][k] = {"$type": "dimension" if "radius" in k else "color", "$value": v}
    for theme in tk.THEMES:
        bucket = {k: _dtcg_theme_token(data, theme, k, v) for k, v in data["theme"][theme].items()}
        for k, v in theme_aliases.items():
            target = re.sub(r"\{theme\.([\w-]+)\}", rf"{{theme.{theme}.\1}}", v)
            bucket[k] = {"$type": "color", "$value": target}
        doc["theme"][theme] = bucket
    return json.dumps(doc, ensure_ascii=False, indent=2) + "\n"


def _swift_color(rgba: list[float]) -> str:
    r, g, b, a = rgba[0] / 255.0, rgba[1] / 255.0, rgba[2] / 255.0, rgba[3]
    if a >= 0.999:
        return f"srgb({r:.4f}, {g:.4f}, {b:.4f})"
    return f"srgb({r:.4f}, {g:.4f}, {b:.4f}, {a:.4f})"


def _swift_px(value: str) -> str:
    m = PX_VALUE.match(value.strip())
    if not m:
        return "0"
    num = float(m.group(1))
    return str(int(num)) if num.is_integer() else str(num)


def render_swift(data: dict) -> str:
    sem_keys = [k for k in data["theme"]["light"] if not k.startswith("shadow-")]
    lines = [
        f"// {GENERATED_BANNER}",
        "// Source: packages/tokens/tokens.json",
        "import SwiftUI",
        "",
        "public enum CornTokens {",
        "    public enum ColorPalette {",
    ]
    for k, v in data["color"].items():
        lines.append(f"        public static let {_camel(k)} = {_swift_color(tk.parse_color(v))}")
    lines += ["    }", "", "    public struct Theme: Sendable {"]
    for k in sem_keys:
        lines.append(f"        public let {_camel(k)}: Color")
    lines.append("")
    init_params = ",\n".join(f"            {_camel(k)}: Color" for k in sem_keys)
    lines += [f"        public init(\n{init_params}\n        ) {{"]
    for k in sem_keys:
        c = _camel(k)
        lines.append(f"            self.{c} = {c}")
    lines += ["        }", "    }", ""]
    for theme in tk.THEMES:
        args = [
            f"        {_camel(k)}: {_swift_color(tk.parse_color(tk.theme_value(data, k, theme)))}"
            for k in sem_keys
        ]
        lines += [f"    public static let {theme} = Theme(", ",\n".join(args), "    )", ""]
    lines += [
        "    public static func theme(for colorScheme: ColorScheme) -> Theme {",
        "        colorScheme == .dark ? dark : light",
        "    }",
        "",
        "    public enum Spacing {",
    ]
    for k, v in data["space"].items():
        lines.append(f"        public static let s{k}: CGFloat = {_swift_px(v)}")
    lines += ["    }", "", "    public enum Radius {"]
    for k, v in data["radius"].items():
        lines.append(f"        public static let {_camel(k)}: CGFloat = {_swift_px(v)}")
    lines += [
        "    }",
        "",
        "    private static func srgb(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1.0) -> Color {",
        "        Color(.sRGB, red: r, green: g, blue: b, opacity: a)",
        "    }",
        "}",
    ]
    return "\n".join(lines) + "\n"


def render_tailwind(data: dict) -> str:
    sem_keys = list(data["theme"]["light"].keys())
    sem_colors = [k for k in sem_keys if not k.startswith("shadow-")]
    sem_shadows = [k for k in sem_keys if k.startswith("shadow-")]
    seen_colors = set(sem_colors)
    lines = [
        f"/* {GENERATED_BANNER}",
        "   Source: packages/tokens/tokens.json",
        "   Usage (declare layer order first so Tailwind Preflight stays below Corn):",
        "     @layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;",
        '     @import "tailwindcss";',
        '     @import "@corn-ui/tokens/css";',
        '     @import "@corn-ui/tokens/tailwind";',
        '     @import "@corn-ui/css"; */',
        "",
        "@theme inline {",
        "  /* semantic colors (runtime theme-aware) */",
    ]
    for k in sem_colors:
        lines.append(f"  --color-corn-{k}: var(--corn-{k});")
    lines.append("  /* palette colors */")
    for k in data["color"]:
        if k not in seen_colors:
            lines.append(f"  --color-corn-{k}: var(--corn-{k});")
    lines.append("  /* typography */")
    for k in data["font"]:
        lines.append(f"  --font-corn-{k}: var(--corn-{k});")
    lines.append("  /* radius */")
    for k in data["radius"]:
        lines.append(f"  --radius-corn-{k}: var(--corn-radius-{k});")
    if "radius" in data.get("alias", {}):
        lines.append("  --radius-corn: var(--corn-radius);")
    lines.append("  /* spacing */")
    for k in data["space"]:
        lines.append(f"  --spacing-corn-{k}: var(--corn-space-{k});")
    lines.append("  /* shadows */")
    for k in sem_shadows:
        lines.append(f"  --shadow-corn-{k[len('shadow-'):]}: var(--corn-{k});")
    lines.append("  /* motion easings */")
    for k in data["motion"]:
        if k == "ease":
            lines.append("  --ease-corn: var(--corn-ease);")
        elif k.startswith("ease-"):
            lines.append(f"  --ease-corn-{k[5:]}: var(--corn-{k});")
    lines.append("}")
    return "\n".join(lines) + "\n"


def generated_files(data: dict) -> dict:
    return {
        TOKENS_DTCG_JSON: render_dtcg(data),
        TOKENS_SWIFT: render_swift(data),
        TOKENS_TAILWIND_CSS: render_tailwind(data),
    }
