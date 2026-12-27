#!/usr/bin/env python3
"""Multilingual (zh-Hans / zh-Hant / EN / abbr) chemical dictionary & IUPAC rule checker."""
from __future__ import annotations

import argparse
import json
import re
from typing import Dict, List, Optional

# Curated core entries covering common solvents, bases, protecting groups, and CCST 4115 drugs
ENTRIES: List[Dict] = [
    {"en": "Pyridine", "zh_hans": "吡啶", "zh_hant": "吡啶", "abbr": ["Py", "pyr"], "smiles": "c1ccncc1", "role": "base/solvent"},
    {"en": "Imidazole", "zh_hans": "咪唑", "zh_hant": "咪唑", "abbr": ["Im", "ImH"], "smiles": "c1cnc[nH]1", "role": "heterocycle/catalyst"},
    {"en": "2-Methylimidazole", "zh_hans": "2-甲基咪唑", "zh_hant": "2-甲基咪唑", "abbr": ["2-MI"], "smiles": "Cc1ncc[nH]1", "role": "precursor"},
    {"en": "Metronidazole", "zh_hans": "甲硝唑", "zh_hant": "甲硝唑", "abbr": ["MTZ"], "smiles": "Cc1ncc([N+](=O)[O-])n1CCO", "role": "drug"},
    {"en": "Pyrrole", "zh_hans": "吡咯", "zh_hant": "吡咯", "abbr": [], "smiles": "c1cc[nH]c1", "role": "heterocycle"},
    {"en": "Furan", "zh_hans": "呋喃", "zh_hant": "呋喃", "abbr": [], "smiles": "c1ccoc1", "role": "heterocycle"},
    {"en": "Tetrahydrofuran", "zh_hans": "四氢呋喃", "zh_hant": "四氫呋喃", "abbr": ["THF"], "smiles": "C1CCOC1", "role": "solvent"},
    {"en": "N,N-Dimethylformamide", "zh_hans": "N,N-二甲基甲酰胺", "zh_hant": "N,N-二甲基甲醯胺", "abbr": ["DMF"], "smiles": "CN(C)C=O", "role": "polar aprotic solvent"},
    {"en": "Dimethyl sulfoxide", "zh_hans": "二甲基亚砜", "zh_hant": "二甲基亞碸", "abbr": ["DMSO"], "smiles": "CS(=O)C", "role": "polar aprotic solvent"},
    {"en": "Dichloromethane", "zh_hans": "二氯甲烷", "zh_hant": "二氯甲烷", "abbr": ["DCM", "CH2Cl2"], "smiles": "ClCCl", "role": "solvent"},
    {"en": "Triethylamine", "zh_hans": "三乙胺", "zh_hant": "三乙胺", "abbr": ["TEA", "Et3N"], "smiles": "CCN(CC)CC", "role": "base"},
    {"en": "Diisopropylethylamine", "zh_hans": "二异丙基乙胺", "zh_hant": "二異丙基乙胺", "abbr": ["DIPEA", "iPr2NEt"], "smiles": "CCN(C(C)C)C(C)C", "role": "hindered base"},
    {"en": "p-Toluenesulfonyl chloride", "zh_hans": "对甲苯磺酰氯", "zh_hant": "對甲苯磺醯氯", "abbr": ["TsCl"], "smiles": "Cc1ccc(S(=O)(=O)Cl)cc1", "role": "activating reagent"},
    {"en": "Di-tert-butyl dicarbonate", "zh_hans": "二碳酸二叔丁酯", "zh_hant": "二碳酸二叔丁酯", "abbr": ["Boc2O"], "smiles": "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C", "role": "protecting reagent"},
    {"en": "beta-Lactam (azetidin-2-one)", "zh_hans": "β-内酰胺", "zh_hant": "β-內醯胺", "abbr": ["azetidin-2-one"], "smiles": "O=C1CCN1", "role": "pharmacophore"},
    {"en": "Penicillin G", "zh_hans": "青霉素 G", "zh_hant": "青黴素 G", "abbr": ["PenG", "BnPen"], "smiles": "CC1(C)SC2C(NC(=O)Cc3ccccc3)C(=O)N2C1C(=O)O", "role": "antibiotic"},
    {"en": "Penicillin V", "zh_hans": "青霉素 V", "zh_hant": "青黴素 V", "abbr": ["PenV"], "smiles": "CC1(C)SC2C(NC(=O)COc3ccccc3)C(=O)N2C1C(=O)O", "role": "oral antibiotic"},
    {"en": "Acetic anhydride", "zh_hans": "乙酸酐", "zh_hant": "乙酸酐", "abbr": ["Ac2O"], "smiles": "CC(=O)OC(=O)C", "role": "acylating reagent"},
    {"en": "Ethanoyl chloride (acetyl chloride)", "zh_hans": "乙酰氯", "zh_hant": "乙醯氯", "abbr": ["AcCl"], "smiles": "CC(=O)Cl", "role": "acylating reagent"},
    {"en": "2-Hydroxypropanoic acid (lactic acid)", "zh_hans": "乳酸（2-羟基丙酸）", "zh_hant": "乳酸（2-羥基丙酸）", "abbr": ["LA"], "smiles": "CC(O)C(=O)O", "role": "metabolite"},
]

FG_PRIORITY = [
    "carboxylic_acid", "ester", "amide", "nitrile", "aldehyde",
    "ketone", "alcohol", "amine", "alkene", "alkyne", "alkane", "ether_halide",
]

IGNORE_PREFIX_RE = re.compile(r"^(?:di|tri|tetra|penta|hexa|sec-|tert-|t-|n-)+", re.IGNORECASE)


def lookup(query: str) -> List[Dict]:
    q = (query or "").strip().lower()
    if not q:
        return []
    hits = []
    for e in ENTRIES:
        hay = [e["en"].lower(), e["zh_hans"].lower(), e["zh_hant"].lower(), e["smiles"].lower()] + [a.lower() for a in e["abbr"]]
        if any(q == h for h in hay):
            hits.insert(0, e)
        elif any(q in h for h in hay):
            hits.append(e)
    return hits


def alpha_sort_key(substituent: str, ignore_cyclo: bool = False) -> str:
    """Return canonical alphabetical sort key (keeps iso- and neo-!)."""
    s = substituent.strip().lstrip("0123456789,- ")
    s = IGNORE_PREFIX_RE.sub("", s)
    if ignore_cyclo:
        s = re.sub(r"^cyclo-?", "", s, flags=re.IGNORECASE)
    return s.lower()


def sort_substituents(names: List[str], ignore_cyclo: bool = False) -> List[str]:
    return sorted(names, key=lambda n: alpha_sort_key(n, ignore_cyclo=ignore_cyclo))


def principal_group(groups: List[str]) -> Optional[str]:
    best = None
    best_idx = len(FG_PRIORITY)
    for g in groups:
        if g in FG_PRIORITY and FG_PRIORITY.index(g) < best_idx:
            best = g
            best_idx = FG_PRIORITY.index(g)
    return best


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Multilingual chemistry name & IUPAC rule helper.")
    ap.add_argument("--query", help="Search by EN / zh-Hans / zh-Hant / abbreviation / SMILES")
    ap.add_argument("--sort", help="Comma-separated substituent names to sort alphabetically")
    ap.add_argument("--ignore-cyclo", action="store_true", help="Match CCST 4115 Ch 3 p.31 rule")
    args = ap.parse_args(argv)
    if args.query:
        print(json.dumps(lookup(args.query), ensure_ascii=False, indent=2))
        return 0
    if args.sort:
        items = [x.strip() for x in args.sort.split(",") if x.strip()]
        print(json.dumps(sort_substituents(items, ignore_cyclo=args.ignore_cyclo), ensure_ascii=False, indent=2))
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
