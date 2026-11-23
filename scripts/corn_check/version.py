"""Version consistency check across manifests, tokens, runtime, build script, and SKILL.md."""
import json
import re
from pathlib import Path

from corn_build.paths import ROOT

SEMVER = re.compile(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$")


def _read_json_ver(path: Path, keys: tuple[str, ...]) -> str | None:
    try:
        node = json.loads(path.read_text(encoding="utf-8"))
        for k in keys:
            node = node[k]
        return str(node) if node else None
    except (OSError, KeyError, TypeError, json.JSONDecodeError):
        return None


def _read_regex_ver(path: Path, pattern: str) -> str | None:
    try:
        m = re.search(pattern, path.read_text(encoding="utf-8"), re.M)
        return m.group(1) if m else None
    except OSError:
        return None


def collect_versions(root: Path = ROOT) -> dict[str, str | None]:
    return {
        "package.json": _read_json_ver(root / "package.json", ("version",)),
        "packages/tokens/package.json": _read_json_ver(root / "packages/tokens/package.json", ("version",)),
        "packages/ui/package.json": _read_json_ver(root / "packages/ui/package.json", ("version",)),
        "packages/tokens/tokens.json": _read_json_ver(root / "packages/tokens/tokens.json", ("$meta", "version")),
        "packages/ui/src/core.js": _read_regex_ver(
            root / "packages/ui/src/core.js", r"Corn\.version\s*=\s*['\"]([^'\"]+)['\"]"
        ),
        "scripts/corn_build/bundle.py": _read_regex_ver(
            root / "scripts/corn_build/bundle.py", r"^VERSION\s*=\s*['\"]([^'\"]+)['\"]"
        ),
        "SKILL.md": _read_regex_ver(
            root / "SKILL.md", r'^\s*version:\s*"?([^"\s]+)"?\s*$'
        ),
    }


def check(report, root: Path = ROOT):
    versions = collect_versions(root)
    canonical = versions.get("package.json")
    if not canonical or not SEMVER.match(canonical):
        report.fail(f"version: invalid or missing root package.json version ({canonical!r})")
        return
    mismatches = 0
    for rel_path, got in versions.items():
        if got is None:
            report.fail(f"version: missing version in {rel_path}")
            mismatches += 1
        elif got != canonical:
            report.fail(f"version: {rel_path} has {got!r}, expected {canonical!r} (from package.json)")
            mismatches += 1
    if not mismatches:
        report.info(f"version: {len(versions)} sources aligned at v{canonical}")
