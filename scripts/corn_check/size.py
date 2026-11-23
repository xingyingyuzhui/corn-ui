"""Hand-written file size budget & generated bundle gzip budget (see scripts/size-budget.json)."""
import gzip
import json

from corn_build import catalog, tokens_export
from corn_build.bundle import extra_generated_files
from corn_build.paths import ROOT, rel as relpath
from corn_build.site import Site, stale

BUDGET = ROOT / "scripts" / "size-budget.json"


def files(budget):
    generated = set(budget["generated"])
    seen = set()
    for pattern in budget["include"]:
        for path in sorted(ROOT.glob(pattern)):
            rel = path.relative_to(ROOT).as_posix()
            if path.is_file() and rel not in generated and rel not in seen and not rel.startswith("dist/"):
                seen.add(rel)
                yield rel, path


def check(report):
    budget = json.loads(BUDGET.read_text(encoding="utf-8"))
    default = budget["default"]
    largest = []
    for rel, path in files(budget):
        text = path.read_text(encoding="utf-8")
        lines, size = text.count("\n") + 1, len(text.encode("utf-8"))
        limit = budget["exceptions"].get(rel, default)
        if rel in budget["exceptions"] and not limit.get("reason"):
            report.fail(f"size: exception for {rel} has no reason")
        largest.append((lines, rel))
        if lines > limit["lines"] or size > limit["bytes"]:
            report.fail(f"size: {rel} has {lines} lines / {size} B (limit {limit['lines']} / {limit['bytes']})")
    largest.sort(reverse=True)
    report.info(f"size: {len(largest)} hand-written files, largest: "
                + ", ".join(f"{r} ({n})" for n, r in largest[:3]))

    site = Site()
    extras = {
        **extra_generated_files(site.data, site.components),
        **tokens_export.generated_files(site.data),
        **catalog.generated_files(site.data, site.components, site.groups),
    }
    bad = stale(extras)
    for path in bad:
        report.fail(f"generated: {relpath(path)} is stale — run python3 scripts/build.py")
    if not bad:
        report.info("generated: minified / ESM / .d.ts / DTCG / Swift / Tailwind / catalog up to date")

    summary = []
    for rel, limit in budget.get("bundleGzip", {}).items():
        path = ROOT / rel
        if not path.is_file():
            report.fail(f"bundle: missing {rel}")
            continue
        raw = path.read_bytes()
        gz = len(gzip.compress(raw, compresslevel=9, mtime=0))
        summary.append(f"{path.name} {gz} B gz")
        if gz > limit:
            report.fail(f"bundle: {rel} is {gz} B gzip (limit {limit} B)")
    if summary:
        report.info("bundle: " + ", ".join(summary))
