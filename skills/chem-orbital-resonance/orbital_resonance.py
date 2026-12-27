#!/usr/bin/env python3
"""Aromaticity, heterocycle lone-pair orbital, and resonance-contributor checker."""
from __future__ import annotations

import argparse
import json
from typing import Dict, List, Optional, Sequence

HETEROCYCLES: Dict[str, Dict] = {
    "benzene": {
        "ring_size": 6, "cyclic": True, "planar": True, "continuous_p": True, "pi_electrons": 6,
        "lone_pairs": [], "basic_site": None,
    },
    "pyridine": {
        "ring_size": 6, "cyclic": True, "planar": True, "continuous_p": True, "pi_electrons": 6,
        "lone_pairs": [{"atom": "N1 (=N–)", "orbital": "sp2_perpendicular", "in_pi": False, "basic": True}],
        "basic_site": "N1 (=N–) — lone pair in perpendicular sp2 orbital; protonation retains 6π aromaticity.",
    },
    "pyrrole": {
        "ring_size": 5, "cyclic": True, "planar": True, "continuous_p": True, "pi_electrons": 6,
        "lone_pairs": [{"atom": "N1 (–NH–)", "orbital": "p_parallel", "in_pi": True, "basic": False}],
        "basic_site": "None (weakly basic); N1 lone pair is part of the 6π aromatic sextet.",
    },
    "furan": {
        "ring_size": 5, "cyclic": True, "planar": True, "continuous_p": True, "pi_electrons": 6,
        "lone_pairs": [
            {"atom": "O1 (lp1)", "orbital": "p_parallel", "in_pi": True, "basic": False},
            {"atom": "O1 (lp2)", "orbital": "sp2_perpendicular", "in_pi": False, "basic": True},
        ],
        "basic_site": "O1 perpendicular sp2 lone pair (only 1 lone pair participates in 6π).",
    },
    "imidazole": {
        "ring_size": 5, "cyclic": True, "planar": True, "continuous_p": True, "pi_electrons": 6,
        "lone_pairs": [
            {"atom": "N1 (–NH–)", "orbital": "p_parallel", "in_pi": True, "basic": False},
            {"atom": "N3 (=N–)", "orbital": "sp2_perpendicular", "in_pi": False, "basic": True},
        ],
        "basic_site": "N3 (=N–) — lone pair in perpendicular sp2 orbital; protonation preserves 6π aromaticity.",
    },
    "cyclopentadiene": {
        "ring_size": 5, "cyclic": True, "planar": True, "continuous_p": False, "pi_electrons": 4,
        "lone_pairs": [], "basic_site": None,
    },
    "cyclopentadienyl_anion": {
        "ring_size": 5, "cyclic": True, "planar": True, "continuous_p": True, "pi_electrons": 6,
        "lone_pairs": [{"atom": "C1⁻", "orbital": "p_parallel", "in_pi": True, "basic": True}],
        "basic_site": "Carbanion C (conjugated across all 5 ring carbons).",
    },
}


def check_aromaticity(cyclic: bool, planar: bool, continuous_p: bool, pi_electrons: int) -> Dict:
    """Classify a system as aromatic, antiaromatic, or non-aromatic."""
    reasons = []
    if not cyclic:
        reasons.append("not cyclic")
    if not planar:
        reasons.append("not planar")
    if not continuous_p:
        reasons.append("broken ring of p orbitals")
    if reasons:
        return {"classification": "non-aromatic", "huckel_n": None, "reasons": reasons}
    if pi_electrons >= 2 and (pi_electrons - 2) % 4 == 0:
        n = (pi_electrons - 2) // 4
        return {"classification": "aromatic", "huckel_n": n, "rule": f"4({n}) + 2 = {pi_electrons} π e⁻"}
    if pi_electrons >= 4 and pi_electrons % 4 == 0:
        n = pi_electrons // 4
        return {"classification": "antiaromatic", "huckel_n": n, "rule": f"4({n}) = {pi_electrons} π e⁻"}
    return {"classification": "non-aromatic", "huckel_n": None, "reasons": [f"unusual π count: {pi_electrons}"]}


def validate_resonance_set(contributors: Sequence[Dict]) -> Dict:
    """Verify charge conservation and rank resonance contributors.

    Each contributor dict: {label, net_charge, all_octets (bool), num_charges (int), neg_on_en_atom (bool)}.
    """
    if len(contributors) < 2:
        return {"valid": False, "error": "Need at least 2 resonance contributors to compare."}
    charges = {int(c["net_charge"]) for c in contributors}
    if len(charges) > 1:
        return {
            "valid": False,
            "error": f"Net charge NOT conserved across resonance contributors: {sorted(charges)}",
        }
    ranked = sorted(
        contributors,
        key=lambda c: (
            1 if c.get("all_octets", False) else 0,
            -int(c.get("num_charges", 0)),
            1 if c.get("neg_on_en_atom", False) else 0,
        ),
        reverse=True,
    )
    return {
        "valid": True,
        "net_charge": next(iter(charges)),
        "major": ranked[0]["label"],
        "ranking": [c["label"] for c in ranked],
    }


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Analyze heterocycle orbitals, aromaticity & resonance.")
    ap.add_argument("--heterocycle", choices=sorted(HETEROCYCLES.keys()))
    args = ap.parse_args(argv)
    if args.heterocycle:
        h = HETEROCYCLES[args.heterocycle]
        arom = check_aromaticity(h["cyclic"], h["planar"], h["continuous_p"], h["pi_electrons"])
        print(json.dumps({"name": args.heterocycle, "aromaticity": arom, "lone_pairs": h["lone_pairs"], "basic_site": h["basic_site"]}, ensure_ascii=False, indent=2))
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
