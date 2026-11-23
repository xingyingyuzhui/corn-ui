"""Multi-platform token exporters: W3C DTCG JSON, SwiftUI enum, Tailwind v4 @theme."""
import json
import re

from . import tokens as tk
from .paths import (
    GENERATED_BANNER,
    TOKENS_DTCG_JSON,
    TOKENS_SWIFT,
    TOKENS_TAILWIND_CSS,
)

CUBIC_BEZIER = re.compile(r"^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$")
PX_VALUE = re.compile(r"^([-\d.]+)px$")


def _camel(key: str) -> str:
    parts = re.split(r"[-_]", key)
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def _format_rgba(rgba: list[float]) -> str:
    r, g, b = (int(round(c)) for c in rgba[:3])
    a = rgba[3]
    if a >= 0.999:
        return f"#{r:02x}{g:02x}{b:02x}"
    return f"rgba({r}, {g}, {b}, {round(a, 4):g})"


def _dtcg_font_list(value: str) -> list[str]:
    return [part.strip().strip('"').strip("'") for part in value.split(",") if part.strip()]


def _dtcg_theme_token(data: dict, theme: str, key: str, raw: str) -> dict:
    if key.startswith("shadow-"):
        return {
            "$type": "shadow",
            "$value": tk.resolve(data, raw, theme),
            "$extensions": {"corn.ui": {"source": raw}},
        }
    m = re.fullmatch(r"\{([\w-]+)\.([\w-]+)\}", raw.strip())
    if m:
        grp, ref_key = m.groups()
        target = f"{{theme.{theme}.{ref_key}}}" if grp == "theme" else f"{{{grp}.{ref_key}}}"
        return {"$type": "color", "$value": target}
    resolved = tk.resolve(data, raw, theme)
    entry = {"$type": "color", "$value": _format_rgba(tk.parse_color(resolved))}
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
            **{k: {"$type": "color", "$value": v} for k, v in data["color"].items()},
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
        "layout": {
            "$type": "dimension",
            **{k: {"$type": "dimension", "$value": v} for k, v in data["layout"].items()},
        },
        "alias": {},
        "theme": {},
    }
    for k, v in data["motion"].items():
        m = CUBIC_BEZIER.match(v.strip())
        if m:
            doc["motion"][k] = {"$type": "cubicBezier", "$value": [float(x) for x in m.groups()]}
        else:
            doc["motion"][k] = {"$type": "duration", "$value": v}
    for k, v in data.get("alias", {}).items():
        is_dim = "radius" in k
        target = re.sub(r"\{theme\.([\w-]+)\}", r"{theme.light.\1}", v)
        doc["alias"][k] = {"$type": "dimension" if is_dim else "color", "$value": target}
    for theme in tk.THEMES:
        doc["theme"][theme] = {
            k: _dtcg_theme_token(data, theme, k, v)
            for k, v in data["theme"][theme].items()
        }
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
        args = []
        for k in sem_keys:
            rgba = tk.parse_color(tk.theme_value(data, k, theme))
            args.append(f"        {_camel(k)}: {_swift_color(rgba)}")
        lines.append(f"    public static let {theme} = Theme(")
        lines.append(",\n".join(args))
        lines.append("    )")
        lines.append("")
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
        "   Usage: @import '@corn-ui/tokens/css'; @import '@corn-ui/tokens/tailwind'; */",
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
        short = k[len("shadow-"):]
        lines.append(f"  --shadow-corn-{short}: var(--corn-{k});")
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
