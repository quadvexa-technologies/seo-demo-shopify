"""Portable hygiene, Shopify CSV/JSON/Dawn license boundary & Markdown link check."""

import csv
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
FORBIDDEN = [
    re.compile("F:\\\\New" + " folder", re.I),
    re.compile("C:\\\\Users\\\\Sky" + "tron", re.I),
    re.compile("quadvexa@" + "gmail\\.com", re.I),
    re.compile("sh" + "pat_[A-Za-z0-9]{16,}|sh" + "pca_[A-Za-z0-9]{16,}|gh" + "p_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z-_]{20,}"),
]


def main() -> int:
    # Verify Dawn Shopify-only Modified MIT license preserved verbatim
    dawn_lic = ROOT / "LICENSE.md"
    assert dawn_lic.exists(), "Missing verbatim Dawn LICENSE.md"
    assert "Shopify" in dawn_lic.read_text(encoding="utf-8"), "Dawn LICENSE.md missing Shopify attribution"
    assert not (ROOT / "theme" / ".shopify").exists(), ".shopify local dev session folder must stay excluded"

    for c in sorted((ROOT / "exports").glob("*.csv")):
        with c.open(encoding="utf-8") as f:
            rows = list(csv.reader(f))
            assert len(rows) > 10, f"Unexpected short CSV: {c}"

    liquid_count = len(list((ROOT / "theme").rglob("*.liquid")))
    assert liquid_count >= 50, f"Too few Liquid templates: {liquid_count}"

    md_files = sorted(ROOT.rglob("*.md"))
    link_re = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
    broken, hits = [], []
    for f in sorted(ROOT.rglob("*")):
        if not f.is_file() or ".git" in f.parts:
            continue
        if f.suffix.lower() in {".md", ".liquid", ".js", ".mjs", ".py", ".json", ".css", ".yml", ".yaml", ".txt"}:
            txt = f.read_text(encoding="utf-8", errors="ignore")
            for pat in FORBIDDEN:
                if pat.search(txt):
                    hits.append((str(f.relative_to(ROOT)), pat.pattern))
            if f.suffix.lower() == ".json" and f.name != "settings_schema.json":
                # Shopify locales/configs may contain JSON comments in theme files; parse strict evidence/exports JSONs
                if "evidence" in f.parts or "exports" in f.parts:
                    json.loads(txt)
    for md in md_files:
        txt = md.read_text(encoding="utf-8")
        for m in link_re.finditer(txt):
            tgt = (m.group(1) or "").strip()
            if not tgt or tgt.startswith(("http://", "https://", "mailto:", "#")):
                continue
            p_only = tgt.split("#", 1)[0]
            if not p_only or p_only == "/.vscode/extensions.json":
                continue
            target_file = (ROOT / p_only.lstrip("/")) if p_only.startswith("/") else (md.parent / p_only)
            if not target_file.resolve().exists():
                broken.append((str(md.relative_to(ROOT)), tgt))
    assert not hits, f"Forbidden patterns: {hits}"
    assert not broken, f"Broken Markdown links: {broken}"
    print(json.dumps({"status": "PASS", "liquidTemplates": liquid_count, "mdFiles": len(md_files), "brokenLinks": 0, "forbiddenHits": 0}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
