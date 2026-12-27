#!/usr/bin/env python3
"""Unit tests for chem-failure-triage."""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import triage_failures as tf  # noqa: E402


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

    # 1. Placeholder detection vs real R-starting transition metals
    check("catches_Z_placeholder", tf.find_placeholders(["CC(=[O+])[Z]([H])([H])[H]"]) == ["[Z]"])
    check("catches_R19a_and_SiH2", set(tf.find_placeholders(["[R19a]CC", "C[SiH2]"])) == {"[R19a]", "[SiH2]"})
    check("preserves_Ru_Rh_Re_catalysts", tf.find_placeholders(["[Ru]", "[Rh]", "[Re]", "[Rb+]"]) == [])

    # 2. Classify OCSR mined failure
    c_halo = tf.classify_ocsr_failure({
        "title": "File:Haloform Reaction Mechanism Step 1.svg",
        "tag": "rdkit_invalid",
        "structures": ["CC(=[O+])[Z]([H])([H])[H].COCC(=O)[O-]", "CC(=C(C)[O])C"],
        "elapsed_s": 43.1,
        "timings": {"alpha_flattened": True},
    })
    check("haloform_flags_placeholder_alpha_multipanel",
          {"r_group_or_placeholder", "alpha_background", "multi_panel_unsplit"}.issubset(set(c_halo)), str(c_halo))

    # 3. Classify segmentation runaway
    c_run = tf.classify_ocsr_failure({
        "title": "File:Huge.png",
        "tag": "timeout",
        "structures": ["C=C.C=C.C=C.C=C.C=C"],
        "elapsed_s": 62.0,
        "timings": {"alpha_flattened": False},
    })
    check("runaway_flagged", "segmentation_runaway" in c_run, str(c_run))

    # 4. End-to-end synthetic directory keeps bw and color separate
    with tempfile.TemporaryDirectory() as td:
        d = Path(td)
        (d / "ocsr_failures.json").write_text(json.dumps([
            {"title": "File:Step 1.svg", "tag": "rdkit_invalid", "structures": ["[X]CC"], "timings": {"alpha_flattened": True}}
        ]), encoding="utf-8")
        (d / "last_ocr_audit.json").write_text(json.dumps({
            "timestamp": "2026-12-27 09:30:00",
            "categories": {"color": {"imgs": 2, "exp": 4, "hit": 2, "full": 1, "times": [20.1, 55.0], "highQFalsePass": 0},
                           "bw_wikimedia": {"imgs": 2, "exp": 4, "hit": 1, "full": 0, "times": [15.0, 18.0], "highQFalsePass": 0}},
            "buckets": {"protonation_delta": 1},
            "items": [
                {"key": "lt/01.png", "category": "color", "expected_n": 2, "hit": 1, "raw_decimer": ["CC", "CO", "CN", "CCl"], "finals": ["CC"], "total_wall_s": 55.0, "alpha_flattened": False, "misses": [{"bucket": "protonation_delta"}]}
            ],
        }), encoding="utf-8")
        (d / "failure_backlog.json").write_text(json.dumps([{"id": "A099-test", "family": "rearrangement"}]), encoding="utf-8")
        res = tf.run_triage(d, write_outputs=True)
        check("writes_report_and_json", (d / "TRIAGE-REPORT.md").exists() and (d / "triage_summary.json").exists())
        check("separates_color_and_bw", "color" in res["separate_metrics"] and "bw_wikimedia" in res["separate_metrics"])
        check("tracks_mech_gap_separately", "mech" in res["counts_by_modality"])

    # 5. Real auto_learner smoke test (read-only)
    real = Path(r"c:\Users\ZhuanZ\Desktop\chemistry-antigravity\auto_learner")
    if real.exists():
        rs = tf.run_triage(real, write_outputs=False)
        check("real_auto_learner_smoke", isinstance(rs["queue"], list) and rs["total_issues_tagged"] >= 0, str(rs["total_issues_tagged"]))

    print(f"\nSUMMARY: {passed} PASS, {failed} FAIL")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
