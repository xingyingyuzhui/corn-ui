"""JS syntax check via `node --check` (fails when node is missing in CI / --strict mode)."""
import os
import shutil
import subprocess
import sys

from corn_build.paths import COMPONENTS, CORN_ESM_JS, CORN_JS, CORN_MIN_JS, DEMO_ASSETS, UI_SRC, rel


def _is_strict(strict: bool | None) -> bool:
    if strict is not None:
        return strict
    return bool(os.environ.get("CI") or os.environ.get("CORN_STRICT") or "--strict" in sys.argv)


def check(report, strict: bool | None = None):
    node = shutil.which("node")
    if not node:
        if _is_strict(strict):
            report.fail("js: node not found (strict/CI mode requires node for syntax checks)")
        else:
            report.info("js: skipped (node not found)")
        return
    files = (
        sorted(UI_SRC.glob("*.js"))
        + sorted(COMPONENTS.glob("*/*.js"))
        + [CORN_JS, CORN_MIN_JS, CORN_ESM_JS]
        + sorted(DEMO_ASSETS.rglob("*.js"))
    )
    for path in files:
        result = subprocess.run([node, "--check", str(path)], capture_output=True, text=True)
        if result.returncode != 0:
            report.fail(f"js: syntax error in {rel(path)}: {result.stderr.strip().splitlines()[-1]}")
    report.info(f"js: {len(files)} scripts pass node --check")
