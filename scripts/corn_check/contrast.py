"""WCAG contrast of semantic token pairs, in both themes (with color-mix() support)."""
from corn_build import tokens as tk

TEXT = 4.5
NON_TEXT = 3.0
_rgba = tk.parse_color

# (foreground, [backgrounds], minimum)
# surface-hover is the background of hovered / keyboard-focused rows, menu
# items and soft buttons, so every text role is checked on it too.
PAIRS = [
    ("fg", ["bg", "surface", "surface-raised", "surface-sunken", "surface-hover"], TEXT),
    ("fg-muted", ["bg", "surface", "surface-raised", "surface-sunken", "surface-hover", "accent-soft"], TEXT),
    ("fg-subtle", ["bg", "surface", "surface-raised", "surface-hover"], TEXT),
    ("solid-fg", ["solid-bg", "solid-hover"], TEXT),
    ("accent-fg", ["accent", "accent-hover"], TEXT),
    ("accent-text", ["bg", "surface-raised", "surface-hover", "accent-soft"], TEXT),
    ("brand-fg", ["brand", "brand-hover"], TEXT),
    ("brand-text", ["bg", "surface-raised", "surface-hover", "brand-soft"], TEXT),
    ("danger-text", ["bg", "surface-raised", "surface-hover", "danger-soft"], TEXT),
    ("danger-border", ["bg", "surface", "surface-raised"], NON_TEXT),
    ("success", ["bg", "surface", "surface-raised", "surface-hover", "success-soft"], TEXT),
    ("warning", ["bg", "surface", "surface-raised", "surface-hover", "warning-soft"], TEXT),
    ("info", ["bg", "surface", "surface-raised", "surface-hover", "info-soft"], TEXT),
    ("code-fg", ["code-bg"], TEXT),
    ("code-accent", ["code-bg"], TEXT),
    ("control-border", ["bg", "surface", "surface-raised"], NON_TEXT),
    ("focus", ["bg", "surface-raised"], NON_TEXT),
]


def _over(fg, bg):
    a = fg[3]
    return [fg[i] * a + bg[i] * (1 - a) for i in range(3)] + [1.0]


def _lum(c):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])


def ratio(a, b):
    hi, lo = sorted((_lum(a), _lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def check(report, data=None):
    data = data or tk.load()
    count = 0
    for theme in tk.THEMES:
        page = _rgba(tk.theme_value(data, "bg", theme))
        for fg_key, bgs, need in PAIRS:
            for bg_key in bgs:
                bg = _over(_rgba(tk.theme_value(data, bg_key, theme)), page)
                fg = _over(_rgba(tk.theme_value(data, fg_key, theme)), bg)
                r = ratio(fg, bg)
                count += 1
                if r < need:
                    report.fail(f"contrast[{theme}]: --corn-{fg_key} on --corn-{bg_key} = {r:.2f} (< {need})")
    report.info(f"contrast: {count} token pairs checked across {len(tk.THEMES)} themes")
