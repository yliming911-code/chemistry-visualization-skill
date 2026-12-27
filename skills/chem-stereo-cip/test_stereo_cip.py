#!/usr/bin/env python3
"""Unit tests for chem-stereo-cip."""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import stereo_cip as sc  # noqa: E402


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

    # 1. Calibration: 1 top, 2 right, 3 bottom, 4 away (-z) => ACR => R
    r1 = sc.assign_rs([
        {"prio": 1, "label": "OH", "pos": [0, 1, 0]},
        {"prio": 2, "label": "CHO", "pos": [1, 0, 0]},
        {"prio": 3, "label": "CH3", "pos": [0, -1, 0]},
        {"prio": 4, "label": "H", "pos": [0, 0, -1]},
    ], "calib_R")
    check("calib_away_cw_is_R", r1["config"] == "R" and "ACR" in (r1["mnemonic"] or ""), str(r1))

    # 2. TCS check: same 2D CW order, but 4 TOWARDS (+z) => TCS => S
    r2 = sc.assign_rs([
        {"prio": 1, "label": "OH", "pos": [0, 1, 0]},
        {"prio": 2, "label": "CHO", "pos": [1, 0, 0]},
        {"prio": 3, "label": "CH3", "pos": [0, -1, 0]},
        {"prio": 4, "label": "H", "pos": [0, 0, 1]},
    ], "calib_S")
    check("towards_cw_is_S", r2["config"] == "S" and "TCS" in (r2["mnemonic"] or ""), str(r2))

    # 3. Natural Penicillin G C6* (matches CCST 4115 mock exam PDF!)
    r3 = sc.assign_rs([
        {"prio": 1, "label": "-NHCOR", "pos": [-0.75, 0.72, 0.7]},
        {"prio": 2, "label": "-C5", "pos": [1.0, 0.0, 0.0]},
        {"prio": 3, "label": "-C7(=O)N", "pos": [0.0, -1.0, 0.0]},
        {"prio": 4, "label": "-H", "pos": [-0.20, 0.85, -0.7]},
    ], "PenG_C6")
    check("penicillin_g_c6_is_R", r3["config"] == "R", str(r3))

    # 4. Natural L-Cysteine is (R) because -CH2SH beats -COOH!
    cip_cys = sc.rank_cip_tuples([
        {"label": "-NH2", "shell1": "N", "shell2": ["H", "H"]},
        {"label": "-CH2SH", "shell1": "C", "shell2": ["S", "H", "H"]},
        {"label": "-COOH", "shell1": "C", "shell2": ["O", "O", "O"]},
        {"label": "-H", "shell1": "H", "shell2": []},
    ])
    check("l_cysteine_cip_order", [x["label"] for x in cip_cys] == ["-NH2", "-CH2SH", "-COOH", "-H"], str(cip_cys))

    # 5. Planar ambiguous rejection
    r5 = sc.assign_rs([
        {"prio": 1, "label": "A", "pos": [0, 1, 0]},
        {"prio": 2, "label": "B", "pos": [1, 0, 0]},
        {"prio": 3, "label": "C", "pos": [0, -1, 0]},
        {"prio": 4, "label": "D", "pos": [-1, 0, 0]},
    ], "planar")
    check("planar_is_ambiguous", r5["config"] == "AMBIGUOUS", str(r5))

    # 6. E/Z checks
    check("ez_same_side_is_Z", sc.assign_ez(1.0, 0.8) == "Z")
    check("ez_opposite_side_is_E", sc.assign_ez(1.0, -0.8) == "E")

    print(f"\nSUMMARY: {passed} PASS, {failed} FAIL")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
