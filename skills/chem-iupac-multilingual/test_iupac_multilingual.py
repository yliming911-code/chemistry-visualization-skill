#!/usr/bin/env python3
"""Unit tests for chem-iupac-multilingual."""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import iupac_dict as d  # noqa: E402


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

    # 1. Abbreviation lookup (Py, DMF, TsCl)
    py = d.lookup("Py")
    check("lookup_Py_multilingual", py and py[0]["en"] == "Pyridine" and py[0]["zh_hans"] == "吡啶", str(py))
    dmf = d.lookup("DMF")
    check("lookup_DMF_hant_vs_hans", dmf and dmf[0]["zh_hans"] != dmf[0]["zh_hant"] and "醯" in dmf[0]["zh_hant"], str(dmf))
    pen = d.lookup("青黴素 G")
    check("lookup_traditional_chinese", pen and pen[0]["en"] == "Penicillin G", str(pen))

    # 2. All entries have required multilingual fields
    complete = all(e.get("en") and e.get("zh_hans") and e.get("zh_hant") and e.get("smiles") for e in d.ENTRIES)
    check("all_entries_complete", complete)

    # 3. Alphabetical sorting keeps iso-, ignores di-/tri-/sec-/tert-
    s1 = d.sort_substituents(["dimethyl", "isopropyl", "ethyl"])
    check("alpha_keeps_iso_ignores_di", s1 == ["ethyl", "isopropyl", "dimethyl"], str(s1))
    s2 = d.sort_substituents(["tert-butyl", "sec-butyl", "methyl"])
    check("alpha_ignores_tert_sec", s2[2] == "methyl", str(s2))

    # 4. Functional group priority
    check("fg_priority_cooh_beats_ketone_oh", d.principal_group(["alcohol", "ketone", "carboxylic_acid"]) == "carboxylic_acid")
    check("fg_priority_ketone_beats_alcohol", d.principal_group(["alkene", "alcohol", "ketone"]) == "ketone")

    print(f"\nSUMMARY: {passed} PASS, {failed} FAIL")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
