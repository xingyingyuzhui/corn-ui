#!/usr/bin/env python3
"""Build Corn UI.

  python3 scripts/build.py           regenerate tokens, CSS/JS bundles, multi-platform
                                     exports, AI catalog, and the static demo site in dist/
  python3 scripts/build.py --check   only verify the in-tree generated files are
                                     up to date (exit 1 if stale); writes nothing

Pure standard library (Python ≥ 3.10). Source layout: docs/architecture.md.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from corn_build import catalog, tokens_export  # noqa: E402
from corn_build.bundle import extra_generated_files  # noqa: E402
from corn_build.paths import DIST, BuildError, rel  # noqa: E402
from corn_build.site import Site, generated_files, stale  # noqa: E402


def all_generated(site: Site) -> dict:
    return {
        **generated_files(site.data, site.components),
        **extra_generated_files(site.data, site.components),
        **tokens_export.generated_files(site.data),
        **catalog.generated_files(site.data, site.components, site.groups),
    }


def _write_if_changed(files: dict, copy_to_dist: bool = False) -> None:
    for path, text in files.items():
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
        if copy_to_dist:
            (DIST / "assets" / "corn" / path.name).write_text(text, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    parser.add_argument("--check", action="store_true", help="verify generated files only")
    args = parser.parse_args()
    try:
        site = Site()
        if args.check:
            bad = stale(all_generated(site))
            for path in bad:
                print(f"stale: {rel(path)} (run python3 scripts/build.py)")
            print("generated files up to date" if not bad else f"{len(bad)} stale file(s)")
            return 1 if bad else 0
        site.build()
        _write_if_changed(extra_generated_files(site.data, site.components), copy_to_dist=True)
        _write_if_changed(tokens_export.generated_files(site.data))
        _write_if_changed(catalog.generated_files(site.data, site.components, site.groups))
    except BuildError as exc:
        print(f"build error: {exc}", file=sys.stderr)
        return 1
    for out, size in site.written:
        print(f"  dist/{out} ({size:,} bytes)")
    print(f"built {len(site.written)} pages, {len(site.components)} components, "
          f"{len(site.patterns)} patterns -> dist/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
