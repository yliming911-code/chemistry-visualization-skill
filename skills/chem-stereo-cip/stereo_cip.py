#!/usr/bin/env python3
"""Pure-stdlib CIP priority comparison, 3D R/S determinant validator, and E/Z checker."""
from __future__ import annotations

import argparse
import json
import sys
from typing import Dict, List, Optional, Sequence, Tuple

ATOMIC_NUMBERS: Dict[str, int] = {
    "H": 1, "D": 1, "T": 1, "C": 6, "N": 7, "O": 8, "F": 9,
    "Si": 14, "P": 15, "S": 16, "Cl": 17, "Br": 35, "I": 53,
}

Vec3 = Tuple[float, float, float]


def _det3(a: Vec3, b: Vec3, c: Vec3) -> float:
    return (
        a[0] * (b[1] * c[2] - b[2] * c[1])
        - a[1] * (b[0] * c[2] - b[2] * c[0])
        + a[2] * (b[0] * c[1] - b[1] * c[0])
    )


def _sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def assign_rs(groups: Sequence[Dict], center: str = "C*") -> Dict:
    """Assign R/S from 4 groups containing `prio` (1..4), `label`, and `pos` [x, y, z].

    Right-handed coordinate convention:
      x = right, y = up, z = toward viewer (+z = bold wedge, -z = hashed dash).
    Calibration:
      1=(0,1,0), 2=(1,0,0), 3=(0,-1,0), 4=(0,0,-1) => CW with 4 away => ACR => R (det = -2 < 0).
    """
    if len(groups) != 4:
        raise ValueError(f"Expected exactly 4 groups around {center}, got {len(groups)}")
    by_prio = {int(g["prio"]): g for g in groups}
    if set(by_prio.keys()) != {1, 2, 3, 4}:
        raise ValueError("Group priorities must be exactly {1, 2, 3, 4}")

    p1 = tuple(float(v) for v in by_prio[1]["pos"])  # type: ignore
    p2 = tuple(float(v) for v in by_prio[2]["pos"])  # type: ignore
    p3 = tuple(float(v) for v in by_prio[3]["pos"])  # type: ignore
    p4 = tuple(float(v) for v in by_prio[4]["pos"])  # type: ignore

    det = _det3(_sub(p1, p4), _sub(p2, p4), _sub(p3, p4))
    if abs(det) < 1e-6:
        return {
            "center": center,
            "config": "AMBIGUOUS",
            "det": det,
            "reason": "Four substituents are coplanar; cannot determine R/S unambiguously.",
        }
    cfg = "R" if det < 0 else "S"

    # Quick TCS / ACR explanation based on 2D cross product of 1->2->3 and sign of z4
    ax, ay = p2[0] - p1[0], p2[1] - p1[1]
    bx, by = p3[0] - p1[0], p3[1] - p1[1]
    cross_z = ax * by - ay * bx
    direction_2d = "CW" if cross_z < 0 else ("CCW" if cross_z > 0 else "collinear")
    z4 = p4[2]
    mnemonic = None
    if z4 < -1e-4 and direction_2d == "CW" and cfg == "R":
        mnemonic = "ACR (Away + Clockwise -> R)"
    elif z4 < -1e-4 and direction_2d == "CCW" and cfg == "S":
        mnemonic = "ACS (Away + Counterclockwise -> S)"
    elif z4 > 1e-4 and direction_2d == "CW" and cfg == "S":
        mnemonic = "TCS (Towards + Clockwise -> S)"
    elif z4 > 1e-4 and direction_2d == "CCW" and cfg == "R":
        mnemonic = "TCR (Towards + Counterclockwise -> R)"

    return {
        "center": center,
        "config": cfg,
        "det": round(det, 4),
        "direction_2d": direction_2d,
        "group4_z": z4,
        "mnemonic": mnemonic,
        "priorities": [by_prio[i]["label"] for i in (1, 2, 3, 4)],
    }


def rank_cip_tuples(substituents: Sequence[Dict]) -> List[Dict]:
    """Rank substituents by CIP shell tuples, e.g.:
      {"label": "-C5", "shell1": "C", "shell2": ["S", "N", "H"]}
    Returns list sorted from priority 1 (highest Z) to N.
    """
    def key_fn(item: Dict):
        z1 = ATOMIC_NUMBERS.get(item.get("shell1", ""), int(item.get("z1", 0)))
        s2 = sorted(
            (ATOMIC_NUMBERS.get(a, 0) for a in item.get("shell2", [])),
            reverse=True,
        )
        s3 = sorted(
            (ATOMIC_NUMBERS.get(a, 0) for a in item.get("shell3", [])),
            reverse=True,
        )
        # Pad lists for stable tuple comparison
        s2 = (s2 + [0, 0, 0])[:3]
        s3 = (s3 + [0, 0, 0])[:3]
        return (z1, tuple(s2), tuple(s3))

    ranked = sorted(substituents, key=key_fn, reverse=True)
    out = []
    for idx, item in enumerate(ranked, 1):
        out.append({"prio": idx, "label": item["label"], "cip_key": key_fn(item)})
    return out


def assign_ez(left_high_y: float, right_high_y: float) -> str:
    """Assign E/Z for a horizontal C=C bond (higher-priority group y-offset on each carbon).

    Same side (both positive or both negative) -> Z (zusammen).
    Opposite sides -> E (entgegen).
    """
    if abs(left_high_y) < 1e-6 or abs(right_high_y) < 1e-6:
        return "AMBIGUOUS"
    return "Z" if (left_high_y * right_high_y) > 0 else "E"


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Validate R/S, CIP priority, and E/Z stereochemistry.")
    ap.add_argument("--rs-json", help="JSON object with center and 4 groups [{prio,label,pos}]")
    args = ap.parse_args(argv)
    if args.rs_json:
        obj = json.loads(args.rs_json)
        print(json.dumps(assign_rs(obj["groups"], obj.get("center", "C*")), ensure_ascii=False, indent=2))
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
