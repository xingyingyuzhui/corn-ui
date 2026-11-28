"""Zero-dependency unit tests for Corn UI build & static check scripts."""
import copy
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from corn_build import bundle, catalog, registry, tokens as tk, tokens_export  # noqa: E402
from corn_build.paths import CORN_ESM_JS, LAYER_ORDER, BuildError  # noqa: E402
from corn_check import contrast, css, examples, scripts, version  # noqa: E402

HEX_COLOR_RE = re.compile(r"^#[0-9a-f]{6}(?:[0-9a-f]{2})?$")
DTCG_REF_RE = re.compile(r"^\{[\w-]+(?:\.[\w-]+)+\}$")
DTCG_DIM_RE = re.compile(r"^-?[\d.]+(?:px|rem)$")
DTCG_DUR_RE = re.compile(r"^[\d.]+(?:ms|s)$")


class DummyReport:
    def __init__(self):
        self.failures, self.infos = [], []

    def fail(self, msg): self.failures.append(msg)
    def info(self, msg): self.infos.append(msg)


class TestTokens(unittest.TestCase):
    def setUp(self): self.data = tk.load()

    def test_var_name_css_value_and_render(self):
        self.assertEqual((tk.var_name("color", "maize"), tk.var_name("radius", "md"), tk.var_name("space", "4")),
                         ("--corn-maize", "--corn-radius-md", "--corn-space-4"))
        self.assertEqual(tk.css_value("color-mix(in srgb, {theme.accent} 35%, transparent)"),
                         "color-mix(in srgb, var(--corn-accent) 35%, transparent)")
        out = tk.render_css(self.data)
        for s in (LAYER_ORDER, "@layer corn.tokens {", '[data-corn-theme="auto"]', "@media (prefers-color-scheme: dark)"):
            self.assertIn(s, out)
        self.assertNotIn("rgba(", out)
        for key in ("success", "success-soft", "warning", "warning-soft", "info", "info-soft"):
            self.assertIn(f"--corn-{key}:", out)

    def test_load_validation_and_cycle_errors(self):
        for mutator in (
            lambda d: d["theme"]["dark"].pop("info"),
            lambda d: d["theme"]["light"].__setitem__("bg", "{color.nonexistent}"),
        ):
            bad = copy.deepcopy(self.data)
            mutator(bad)
            with tempfile.TemporaryDirectory() as tmp:
                p = Path(tmp) / "tokens.json"
                p.write_text(json.dumps(bad), encoding="utf-8")
                with self.assertRaises(BuildError):
                    tk.load(p)
        cyc = copy.deepcopy(self.data)
        cyc["theme"]["light"]["bg"], cyc["theme"]["light"]["fg"] = "{theme.fg}", "{theme.bg}"
        with self.assertRaises(BuildError):
            tk.theme_value(cyc, "bg", "light")


class TestContrast(unittest.TestCase):
    def test_parse_hex_rgba_and_color_mix(self):
        self.assertEqual(contrast._rgba("#abc"), [170.0, 187.0, 204.0, 1.0])
        self.assertEqual(contrast._rgba("transparent"), [0.0, 0.0, 0.0, 0.0])
        self.assertEqual(contrast._rgba("rgba(27, 30, 26, 0.5)"), [27.0, 30.0, 26.0, 0.5])
        self.assertEqual(contrast._rgba("rgb(27 30 26 / 50%)"), [27.0, 30.0, 26.0, 0.5])
        mixed = contrast._rgba("color-mix(in srgb, #f2c84b 35%, transparent)")
        for got, want in zip(mixed, [242.0, 200.0, 75.0, 0.35]):
            self.assertAlmostEqual(got, want, places=4)
        self.assertEqual(contrast._rgba("color-mix(in srgb, 35% #f2c84b, transparent)"), mixed)
        self.assertEqual(contrast._rgba("color-mix(in srgb, #000000 50%, #ffffff)"), [127.5, 127.5, 127.5, 1.0])
        nested = contrast._rgba("color-mix(in srgb, color-mix(in srgb, #fff 50%, #000) 50%, transparent)")
        self.assertAlmostEqual(nested[0], 127.5, places=3)
        self.assertAlmostEqual(nested[3], 0.5, places=4)

    def test_contrast_check_passes_and_catches_failure(self):
        rep = DummyReport(); contrast.check(rep); self.assertEqual(rep.failures, [])
        bad = tk.load(); bad["color"]["leaf"] = "#e8eade"
        rep_bad = DummyReport(); contrast.check(rep_bad, data=bad)
        self.assertTrue(any("--corn-success" in msg for msg in rep_bad.failures))


class TestBundle(unittest.TestCase):
    def setUp(self): self.components = registry.load_components()

    def test_render_css_layers_and_minify_edge_cases(self):
        out = bundle.render_css(self.components)
        for token in (LAYER_ORDER, "@layer corn.base {", "@layer corn.components {", "@layer corn.utilities {"):
            self.assertIn(token, out)
        src = ('/* c */ :root { --flag: ; --on: initial; }\n.a { margin: 10px/*gap*/20px; content: "a: b"; '
               'width: calc(100% - 8px); background: url(https://ex.com/a/*b*/c;d>e.png) no-repeat; }')
        minified = bundle.minify_css(src)
        self.assertNotIn("/* c */", minified)
        for want in ("--flag: ;", "margin:10px 20px", "url(https://ex.com/a/*b*/c;d>e.png) no-repeat", '"a: b"', "calc(100% - 8px)"):
            self.assertIn(want, minified)

    def test_minify_js_edge_cases_and_node_check(self):
        cases = [
            ('// line\nconst re = /a\\/*/g; /* blk */\nconst s = "http://x";\n', '/a\\/*/g'),
            ('const s = `a ${x ? `b // keep` : "c"} ${ { k: 1 }.k }`;\n', '`b // keep`'),
            ('if (ok) /a\\/*b/.test(s);\nif (ok) { f(); }\n/http:\\/\\/\\//.test(u);\n', '/http:\\/\\/\\//.test(u)'),
            ('const r = a++ / 2 + b-- / 3; // trailing\nconst ok2 = "ok";\n', 'a++ / 2 + b-- / 3;'),
        ]
        node = shutil.which("node")
        for idx, (js, expected) in enumerate(cases):
            minified = bundle.minify_js(js)
            self.assertIn(expected, minified)
            if idx == 3:
                self.assertNotIn("trailing", minified)
            if node:
                with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as tf:
                    tf.write(minified); tmp_path = Path(tf.name)
                try:
                    res = subprocess.run([node, "--check", str(tmp_path)], capture_output=True, text=True)
                    self.assertEqual(res.returncode, 0, f"node --check failed on case {idx}: {res.stderr}\n{minified}")
                finally:
                    tmp_path.unlink(missing_ok=True)

    def test_esm_ssr_contract_and_dts(self):
        esm = bundle.render_esm(self.components)
        self.assertIn("typeof window !== 'undefined' && typeof document !== 'undefined'", esm)
        self.assertIn("export const closeDrawer = call('closeDrawer');", esm)
        self.assertIn("export const config = call('config');", esm)
        dts = bundle.render_dts()
        for snippet in (
            "export type CornTheme = 'light' | 'dark' | 'auto';",
            "export interface CornConfig",
            "onClick?: (handle: ToastHandle) => boolean | void;",
            "checked?: boolean;",
            "config(opts?: CornConfig): CornConfig;",
            "export declare function closeDrawer(",
        ):
            self.assertIn(snippet, dts)
        node = shutil.which("node")
        if node and CORN_ESM_JS.exists():
            script = (
                f"import Corn, {{ init, destroy, config, reducedMotion, afterAnimation, flip, motion, copyText, uid }} "
                f"from {json.dumps(CORN_ESM_JS.as_uri())};"
                "Corn.init(); Corn.destroy(); Corn.define('x','.x',()=>{}); Corn.setTheme('dark');"
                "Corn.toast({}); Corn.closeDialog(null); Corn.closeDrawer(null); Corn.replay(null,'c'); Corn.emit(null,'e');"
                "const cfg = Corn.config({ locale: 'en-US', i18n: { copied: 'Copied' } });"
                "let a = 0, b = 0; Corn.afterAnimation(null, () => a++); Corn.flip(null, () => b++);"
                "afterAnimation(null, () => a++); flip(null, () => b++);"
                "const copied = await Corn.copyText('hi');"
                "if (motion(null, 'enter') !== null || Corn.motion(null, 'confirm') !== null || "
                "Corn.reducedMotion() !== true || reducedMotion() !== true || a !== 2 || b !== 2 || copied !== false "
                "|| cfg.locale !== 'en-US' || !Corn.uid('p') || !uid('p')) process.exit(1);"
            )
            res = subprocess.run([node, "--input-type=module", "-e", script], capture_output=True, text=True)
            self.assertEqual(res.returncode, 0, f"SSR ESM smoke failed: {res.stderr}")


class TestTokensExportAndCatalog(unittest.TestCase):
    def setUp(self):
        self.data = tk.load()
        self.groups = registry.load_groups()
        self.components = registry.load_components()

    def test_dtcg_spec_compliance(self):
        dtcg = json.loads(tokens_export.render_dtcg(self.data))
        self.assertEqual(dtcg["color"]["maize"]["$value"], "#f2c84b")
        self.assertEqual(dtcg["motion"]["ease"]["$type"], "cubicBezier")
        self.assertEqual(len(dtcg["motion"]["ease"]["$value"]), 4)
        self.assertNotIn("gutter", dtcg["layout"])
        self.assertEqual(dtcg["layout"]["$extensions"]["corn.ui"]["fluid"]["gutter"], "clamp(20px, 4.2vw, 56px)")
        self.assertNotIn("line", dtcg["alias"])
        self.assertEqual(dtcg["theme"]["light"]["line"]["$value"], "{theme.light.border}")
        self.assertEqual(dtcg["theme"]["dark"]["line"]["$value"], "{theme.dark.border}")

        def lookup(path_str):
            cur = dtcg
            for part in path_str.strip("{}").split("."):
                cur = cur[part]
            return cur

        def walk(node, inherited_type=None, path=""):
            if not isinstance(node, dict):
                return
            t = node.get("$type", inherited_type)
            if "$value" in node:
                val = node["$value"]
                if isinstance(val, str):
                    self.assertNotIn("rgba(", val, f"{path}: rgba() forbidden in DTCG")
                    self.assertNotIn("color-mix(", val, f"{path}: color-mix() forbidden in DTCG")
                    if DTCG_REF_RE.match(val):
                        self.assertIn("$value", lookup(val), f"{path}: broken DTCG ref {val}")
                        return
                if t == "color":
                    self.assertRegex(val, HEX_COLOR_RE, f"{path}: invalid DTCG color {val}")
                elif t == "dimension":
                    self.assertRegex(val, DTCG_DIM_RE, f"{path}: invalid DTCG dimension {val}")
                elif t == "duration":
                    self.assertRegex(val, DTCG_DUR_RE, f"{path}: invalid DTCG duration {val}")
                elif t == "shadow":
                    layers = val if isinstance(val, list) else [val]
                    self.assertTrue(len(layers) >= 1)
                    for layer in layers:
                        self.assertRegex(layer["color"], HEX_COLOR_RE, f"{path}: shadow color {layer}")
                        for k in ("offsetX", "offsetY", "blur", "spread"):
                            self.assertRegex(layer[k], DTCG_DIM_RE, f"{path}: shadow {k}={layer.get(k)}")
                return
            for k, v in node.items():
                if not k.startswith("$"):
                    walk(v, t, f"{path}.{k}" if path else k)

        walk(dtcg)

    def test_swift_and_tailwind_exports(self):
        swift = tokens_export.render_swift(self.data)
        for s in ("public enum CornTokens {", "public static let light = Theme(", "public let success: Color"):
            self.assertIn(s, swift)
        tw = tokens_export.render_tailwind(self.data)
        layer_line = "@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;"
        self.assertIn(layer_line, tw)
        self.assertLess(tw.index(layer_line), tw.index('@import "tailwindcss"'))
        self.assertIn("@theme inline {", tw)
        self.assertIsNone(css.balanced(tw))

    def test_catalog_filtering_accuracy_and_size(self):
        md = catalog.render_catalog(self.data, self.components, self.groups)
        for must_have in ("--corn-success", "--corn-accent-soft", "Corn.init", 'data-corn-theme="auto"', "data-toast-tone", ".corn-tooltip"):
            self.assertIn(must_have, md)
        for comp in self.components:
            self.assertIn(f"（`{comp.name}`）", md)
        for forbidden in ("Corn._modal", "Corn._place", "Corn._overlays", "Corn._modals", "data-corn-theming", "corn-select-native"):
            self.assertNotIn(forbidden, md)
        self.assertEqual(catalog.extract_js_apis("Corn.ok = 1; Corn._modal = 2; Corn._overlays = [];"), ["Corn.ok"])
        layer_line = "@layer theme, base, corn.tokens, corn.base, corn.components, corn.utilities, components, utilities;"
        self.assertIn(layer_line, md)
        self.assertLess(md.index(layer_line), md.index('@import "tailwindcss"'))
        self.assertIn("事件 `corn:close`", md[md.index("#### 对话框 Dialog"):md.index("#### 抽屉 Drawer")])
        self.assertIn("事件 `corn:close`", md[md.index("#### 抽屉 Drawer"):md.index("#### 浮层卡片 Popover")])
        toast_row = [line for line in md.splitlines() if line.startswith("| `toast` |")][0]
        self.assertIn("data-toast-tone", toast_row)
        self.assertNotIn("data-corn-motion", toast_row)
        self.assertLess(len(md.encode("utf-8")), 40000)


class TestCheckGuards(unittest.TestCase):
    def test_css_named_color_and_balanced_escaped_quotes(self):
        self.assertTrue(css.COLOR.search("color: red;"))
        self.assertTrue(css.COLOR.search("color: oklch(0.7 0.1 120);"))
        self.assertIsNone(css.COLOR.search("white-space: nowrap;"))
        self.assertIsNone(css.COLOR.search("color: var(--corn-maize);"))
        self.assertIsNone(css.balanced('.a { content: "a\\"}b"; }'))
        self.assertIsNotNone(css.balanced('.a { content: "unterminated; }'))

    def test_examples_refs_drawer_popover_copy(self):
        rep = DummyReport()
        ex = SimpleNamespace(
            path=Path("bad.html"),
            code='<button data-corn-drawer-open="no-drw" data-corn-popover="no-pop" data-corn-copy="#no-code"></button>',
        )
        examples._page_check(rep, "test", [ex])
        self.assertEqual(len(rep.failures), 3)

    def test_version_consistency_check(self):
        rep = DummyReport()
        version.check(rep)
        self.assertEqual(rep.failures, [])
        with tempfile.TemporaryDirectory() as tmp:
            troot = Path(tmp)
            for rel_p in ("package.json", "packages/tokens/package.json", "packages/ui/package.json",
                          "packages/tokens/tokens.json", "packages/ui/src/core.js",
                          "scripts/corn_build/bundle.py", "SKILL.md"):
                dst = troot / rel_p
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / rel_p, dst)
            (troot / "SKILL.md").write_text("---\nmetadata:\n  version: \"9.9.9\"\n---\n", encoding="utf-8")
            rep_bad = DummyReport()
            version.check(rep_bad, root=troot)
            self.assertTrue(any("SKILL.md" in m for m in rep_bad.failures))

    def test_scripts_strict_mode_without_node(self):
        with mock.patch("shutil.which", return_value=None):
            rep_strict, rep_relaxed = DummyReport(), DummyReport()
            scripts.check(rep_strict, strict=True)
            scripts.check(rep_relaxed, strict=False)
            self.assertEqual(len(rep_strict.failures), 1)
            self.assertEqual(rep_relaxed.failures, [])


if __name__ == "__main__":
    unittest.main()
