#!/usr/bin/env python3
"""Validate exam mark blueprints and forbidden out-of-syllabus terms before PDF export."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Dict, List, Optional


def validate_blueprint(blueprint: Dict, exam_text: str = "") -> Dict:
    """Check row/column sums, grand total, and excluded syllabus terms."""
    errors: List[str] = []
    target_total = int(blueprint.get("total", 100))
    expected_parts: Dict[str, int] = blueprint.get("parts", {})
    rows: List[Dict] = blueprint.get("chapters", [])
    excluded: List[str] = blueprint.get("excluded_terms", [])

    part_sums: Dict[str, int] = {k: 0 for k in expected_parts}
    grand = 0
    for row in rows:
        name = row.get("chapter", "?")
        rs = 0
        for p in expected_parts:
            v = int(row.get(p, 0))
            if v < 0:
                errors.append(f"Negative mark in {name}.{p}: {v}")
            part_sums[p] += v
            rs += v
        if "total" in row and int(row["total"]) != rs:
            errors.append(f"Row total mismatch for {name}: declared {row['total']} vs computed {rs}")
        grand += rs

    for p, exp_v in expected_parts.items():
        if part_sums[p] != exp_v:
            errors.append(f"Part {p} sum mismatch: expected {exp_v}, got {part_sums[p]}")
    if grand != target_total:
        errors.append(f"Grand total mismatch: expected {target_total}, got {grand}")

    hits: List[str] = []
    if exam_text:
        for term in excluded:
            if re.search(rf"\b{re.escape(term)}\b", exam_text, flags=re.IGNORECASE):
                hits.append(term)
                errors.append(f"Out-of-syllabus term found in exam HTML: '{term}'")

    return {
        "ok": len(errors) == 0,
        "grand_total": grand,
        "part_sums": part_sums,
        "excluded_hits": hits,
        "errors": errors,
    }


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Validate an exam blueprint JSON against optional exam HTML.")
    ap.add_argument("blueprint_json")
    ap.add_argument("--html", help="Optional path to generated exam HTML for out-of-syllabus scan")
    args = ap.parse_args(argv)
    bp = json.loads(Path(args.blueprint_json).read_text(encoding="utf-8"))
    txt = Path(args.html).read_text(encoding="utf-8") if args.html else ""
    res = validate_blueprint(bp, txt)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
