"""Zero-dependency unit tests for Corn UI build & static check scripts."""
import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from corn_build import bundle, catalog, registry, tokens as tk, tokens_export  # noqa: E402
from corn_build.paths import LAYER_ORDER, BuildError  # noqa: E402
from corn_check import contrast, css, scripts  # noqa: E402


class DummyReport:
    def __init__(self):
        self.failures = []
        self.infos = []

    def fail(self, msg):
        self.failures.append(msg)

    def info(self, msg):
        self.infos.append(msg)


class TestTokens(unittest.TestCase):
    def setUp(self):
        self.data = tk.load()

    def test_var_name_and_css_value(self):
        self.assertEqual(tk.var_name("color", "maize"), "--corn-maize")
        self.assertEqual(tk.var_name("radius", "md"), "--corn-radius-md")
        self.assertEqual(tk.var_name("space", "4"), "--corn-space-4")
        self.assertEqual(
            tk.css_value("color-mix(in srgb, {theme.accent} 35%, transparent)"),
            "color-mix(in srgb, var(--corn-accent) 35%, transparent)",
        )

    def test_render_css_layers_auto_theme_and_no_rgba(self):
        out = tk.render_css(self.data)
        self.assertIn(LAYER_ORDER, out)
        self.assertIn("@layer corn.tokens {", out)
        self.assertIn('[data-corn-theme="auto"]', out)
        self.assertIn("@media (prefers-color-scheme: dark)", out)
        self.assertNotIn("rgba(", out)
        for key in ("success", "success-soft", "warning", "warning-soft", "info", "info-soft"):
            self.assertIn(f"--corn-{key}:", out)

    def test_load_validation_errors(self):
        bad = copy.deepcopy(self.data)
        del bad["theme"]["dark"]["info"]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "tokens.json"
            p.write_text(json.dumps(bad), encoding="utf-8")
            with self.assertRaises(BuildError):
                tk.load(p)
        bad_ref = copy.deepcopy(self.data)
        bad_ref["theme"]["light"]["bg"] = "{color.nonexistent}"
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "tokens.json"
            p.write_text(json.dumps(bad_ref), encoding="utf-8")
            with self.assertRaises(BuildError):
                tk.load(p)

    def test_resolve_cycle_raises(self):
        cyc = copy.deepcopy(self.data)
        cyc["theme"]["light"]["bg"] = "{theme.fg}"
        cyc["theme"]["light"]["fg"] = "{theme.bg}"
        with self.assertRaises(BuildError):
            tk.theme_value(cyc, "bg", "light")


class TestContrast(unittest.TestCase):
    def test_parse_hex_rgba_and_color_mix(self):
        self.assertEqual(contrast._rgba("#abc"), [170.0, 187.0, 204.0, 1.0])
        self.assertEqual(contrast._rgba("#1b1e1a"), [27.0, 30.0, 26.0, 1.0])
        self.assertEqual(contrast._rgba("transparent"), [0.0, 0.0, 0.0, 0.0])
        self.assertEqual(contrast._rgba("rgba(27, 30, 26, 0.5)"), [27.0, 30.0, 26.0, 0.5])
        self.assertEqual(contrast._rgba("rgb(27 30 26 / 50%)"), [27.0, 30.0, 26.0, 0.5])

        mixed_t = contrast._rgba("color-mix(in srgb, #f2c84b 35%, transparent)")
        for got, want in zip(mixed_t, [242.0, 200.0, 75.0, 0.35]):
            self.assertAlmostEqual(got, want, places=4)

        mixed_prefix = contrast._rgba("color-mix(in srgb, 35% #f2c84b, transparent)")
        self.assertEqual(mixed_prefix, mixed_t)

        two = contrast._rgba("color-mix(in srgb, #000000 50%, #ffffff)")
        self.assertEqual(two, [127.5, 127.5, 127.5, 1.0])

        sub = contrast._rgba("color-mix(in srgb, #ff0000 20%, #0000ff 30%)")
        self.assertAlmostEqual(sub[0], 102.0, places=3)
        self.assertAlmostEqual(sub[2], 153.0, places=3)
        self.assertAlmostEqual(sub[3], 0.5, places=4)

        nested = contrast._rgba("color-mix(in srgb, color-mix(in srgb, #fff 50%, #000) 50%, transparent)")
        self.assertAlmostEqual(nested[0], 127.5, places=3)
        self.assertAlmostEqual(nested[3], 0.5, places=4)

    def test_contrast_check_passes_and_catches_failure(self):
        rep = DummyReport()
        contrast.check(rep)
        self.assertEqual(rep.failures, [])

        bad = tk.load()
        bad["color"]["leaf"] = "#e8eade"
        rep_bad = DummyReport()
        contrast.check(rep_bad, data=bad)
        self.assertTrue(any("--corn-success" in msg for msg in rep_bad.failures))


class TestBundle(unittest.TestCase):
    def setUp(self):
        self.components = registry.load_components()

    def test_render_css_layers_and_minify(self):
        out = bundle.render_css(self.components)
        for token in (LAYER_ORDER, "@layer corn.base {", "@layer corn.components {", "@layer corn.utilities {"):
            self.assertIn(token, out)
        src = '/* comment */ .a { color: color-mix(in srgb, var(--corn-accent) 35%, transparent); content: "a: b"; width: calc(100% - 8px); }'
        minified = bundle.minify_css(src)
        self.assertNotIn("/* comment */", minified)
        self.assertIn("color-mix(in srgb,var(--corn-accent) 35%,transparent)", minified)
        self.assertIn('"a: b"', minified)
        self.assertIn("calc(100% - 8px)", minified)

    def test_minify_js_and_esm_dts(self):
        js = "// line comment\nconst re = /a\\/*/g; /* block */\nconst s = 'http://x';\n"
        minified = bundle.minify_js(js)
        self.assertIn("/a\\/*/g", minified)
        self.assertIn("'http://x'", minified)
        self.assertNotIn("line comment", minified)

        esm = bundle.render_esm(self.components)
        self.assertIn("typeof window !== 'undefined' && typeof document !== 'undefined'", esm)
        self.assertIn("export const closeDrawer = call('closeDrawer');", esm)

        dts = bundle.render_dts()
        self.assertIn("export type CornTheme = 'light' | 'dark' | 'auto';", dts)
        self.assertIn("closeDrawer?(drawer: HTMLDialogElement, value?: string): void;", dts)
        self.assertIn("export declare function closeDrawer(", dts)


class TestTokensExportAndCatalog(unittest.TestCase):
    def setUp(self):
        self.data = tk.load()
        self.groups = registry.load_groups()
        self.components = registry.load_components()

    def test_dtcg_export(self):
        dtcg = json.loads(tokens_export.render_dtcg(self.data))
        self.assertEqual(dtcg["color"]["maize"]["$value"], "#f2c84b")
        self.assertEqual(dtcg["color"]["maize"]["$type"], "color")
        self.assertEqual(dtcg["motion"]["ease"]["$type"], "cubicBezier")
        self.assertEqual(len(dtcg["motion"]["ease"]["$value"]), 4)
        self.assertEqual(dtcg["theme"]["light"]["bg"]["$value"], "{color.paper}")
        self.assertIn("corn.ui", dtcg["theme"]["light"]["focus-glow"]["$extensions"])

    def test_swift_and_tailwind_exports(self):
        swift = tokens_export.render_swift(self.data)
        self.assertIn("public enum CornTokens {", swift)
        self.assertIn("public static let light = Theme(", swift)
        self.assertIn("public static let dark = Theme(", swift)
        self.assertIn("public enum Spacing {", swift)
        self.assertIn("public enum Radius {", swift)
        self.assertIn("public let success: Color", swift)

        tw = tokens_export.render_tailwind(self.data)
        self.assertIn("@theme inline {", tw)
        self.assertIn("--color-corn-bg: var(--corn-bg);", tw)
        self.assertIn("--color-corn-success: var(--corn-success);", tw)
        self.assertIn("--radius-corn-md: var(--corn-radius-md);", tw)
        self.assertIsNone(css.balanced(tw))

    def test_catalog_contains_all_components_and_tokens(self):
        md = catalog.render_catalog(self.data, self.components, self.groups)
        self.assertIn("--corn-success", md)
        self.assertIn("--corn-accent-soft", md)
        self.assertIn("Corn.init", md)
        self.assertIn('data-corn-theme="auto"', md)
        for comp in self.components:
            self.assertIn(f"（`{comp.name}`）", md)


class TestCheckGuards(unittest.TestCase):
    def test_css_named_color_detection(self):
        self.assertTrue(css.COLOR.search("color: red;"))
        self.assertTrue(css.COLOR.search("background: cornflowerblue;"))
        self.assertTrue(css.COLOR.search("color: oklch(0.7 0.1 120);"))
        self.assertIsNone(css.COLOR.search("white-space: nowrap;"))
        self.assertIsNone(css.COLOR.search("background: transparent;"))
        self.assertIsNone(css.COLOR.search("color: var(--corn-maize);"))

    def test_scripts_strict_mode_without_node(self):
        with mock.patch("shutil.which", return_value=None):
            rep_strict = DummyReport()
            scripts.check(rep_strict, strict=True)
            self.assertEqual(len(rep_strict.failures), 1)

            rep_relaxed = DummyReport()
            scripts.check(rep_relaxed, strict=False)
            self.assertEqual(rep_relaxed.failures, [])


if __name__ == "__main__":
    unittest.main()
