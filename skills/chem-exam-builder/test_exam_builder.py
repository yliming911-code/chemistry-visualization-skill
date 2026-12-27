#!/usr/bin/env python3
"""Unit tests for chem-exam-builder blueprint & exclusion validator."""
from __future__ import annotations

import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import validate_blueprint as vb  # noqa: E402

CCST4115_BP = {
    "total": 100,
    "parts": {"A": 10, "B": 30, "C": 60},
    "excluded_terms": ["nitration", "sulfonation", "f-orbital"],
    "chapters": [
        {"chapter": "Ch 1", "A": 0, "B": 4, "C": 0, "total": 4},
        {"chapter": "Ch 2", "A": 0, "B": 4, "C": 8, "total": 12},
        {"chapter": "Ch 3", "A": 0, "B": 4, "C": 0, "total": 4},
        {"chapter": "Ch 4", "A": 0, "B": 5, "C": 3, "total": 8},
        {"chapter": "Ch 5", "A": 0, "B": 4, "C": 14, "total": 18},
        {"chapter": "Ch 6", "A": 0, "B": 0, "C": 15, "total": 15},
        {"chapter": "Ch 7", "A": 6, "B": 0, "C": 0, "total": 6},
        {"chapter": "Ch 8", "A": 4, "B": 6, "C": 4, "total": 14},
        {"chapter": "Ch 9", "A": 0, "B": 3, "C": 16, "total": 19},
    ],
}


def run_tests() -> int:
    passed = 0
    failed = 0

    def check(name: str, cond: bool, detail: str = ""):
        nonlocal passed, failed
        if cond:
            print(f"PASS  {name}")
            passed += 1
        else:
            print(f"FAIL  {name}  ({detail})")
            failed += 1

    # 1. Blueprint exact sums
    r1 = vb.validate_blueprint(CCST4115_BP)
    check("ccst4115_blueprint_exact_100", r1["ok"] and r1["grand_total"] == 100, str(r1))

    # 2. Catches forbidden topic
    r2 = vb.validate_blueprint(CCST4115_BP, "Draw the nitration mechanism of 2-methylimidazole.")
    check("catches_out_of_syllabus_nitration", not r2["ok"] and "nitration" in r2["excluded_hits"], str(r2))

    # 3. Real generated CCST 4115 mock exam HTML check!
    html_path = Path(r"c:\Users\ZhuanZ\Desktop\chemistry-antigravity\proposals\CCST4115_Mock_Final_Exam_100m.html")
    if html_path.exists():
        raw = html_path.read_text(encoding="utf-8")
        # Strip CSS/HTML tags
        text = re.sub(r"<style[\s\S]*?</style>", " ", raw)
        text = re.sub(r"<[^>]+>", " ", text)
        r3 = vb.validate_blueprint(CCST4115_BP, text)
        check("real_mock_exam_html_clean", r3["ok"], str(r3))

    # 4. Catches wrong total
    bad_bp = {**CCST4115_BP, "total": 95}
    r4 = vb.validate_blueprint(bad_bp)
    check("catches_total_mismatch", not r4["ok"], str(r4))

    print(f"\nSUMMARY: {passed} PASS, {failed} FAIL")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
