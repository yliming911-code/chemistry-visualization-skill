#!/usr/bin/env python3
"""Unit tests for chem-orbital-resonance."""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import orbital_resonance as orb  # noqa: E402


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

    # 1. Aromaticity criteria
    check("imidazole_is_aromatic_n1", orb.check_aromaticity(True, True, True, 6)["classification"] == "aromatic")
    check("cyclobutadiene_is_antiaromatic", orb.check_aromaticity(True, True, True, 4)["classification"] == "antiaromatic")
    check("cyclopentadiene_is_nonaromatic", orb.check_aromaticity(True, True, False, 4)["classification"] == "non-aromatic")
    check("nonplanar_10pi_is_nonaromatic", orb.check_aromaticity(True, False, True, 10)["classification"] == "non-aromatic")

    # 2. Imidazole lone pairs & basic site
    imid = orb.HETEROCYCLES["imidazole"]
    n1 = next(lp for lp in imid["lone_pairs"] if "N1" in lp["atom"])
    n3 = next(lp for lp in imid["lone_pairs"] if "N3" in lp["atom"])
    check("imidazole_N1_in_pi_not_basic", n1["in_pi"] is True and n1["basic"] is False)
    check("imidazole_N3_sp2_is_basic", n3["in_pi"] is False and n3["basic"] is True)

    # 3. Resonance ranking (amide & Wheland)
    amide = orb.validate_resonance_set([
        {"label": "neutral C=O-NH", "net_charge": 0, "all_octets": True, "num_charges": 0, "neg_on_en_atom": False},
        {"label": "zwitterion -O-C=N+", "net_charge": 0, "all_octets": True, "num_charges": 2, "neg_on_en_atom": True},
        {"label": "carbocation -O-C+-N", "net_charge": 0, "all_octets": False, "num_charges": 2, "neg_on_en_atom": True},
    ])
    check("amide_resonance_ranking", amide["valid"] and amide["major"] == "neutral C=O-NH" and amide["ranking"][2] == "carbocation -O-C+-N", str(amide))

    wheland = orb.validate_resonance_set([
        {"label": "+ on C4", "net_charge": 1, "all_octets": False, "num_charges": 1, "neg_on_en_atom": False},
        {"label": "+ on N1 (all octets)", "net_charge": 1, "all_octets": True, "num_charges": 1, "neg_on_en_atom": False},
    ])
    check("wheland_all_octets_wins", wheland["valid"] and wheland["major"] == "+ on N1 (all octets)", str(wheland))

    bad = orb.validate_resonance_set([
        {"label": "A", "net_charge": 0, "all_octets": True, "num_charges": 0},
        {"label": "B", "net_charge": 1, "all_octets": True, "num_charges": 1},
    ])
    check("rejects_charge_mismatch", bad["valid"] is False, str(bad))

    print(f"\nSUMMARY: {passed} PASS, {failed} FAIL")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
