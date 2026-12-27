---
name: chem-stereo-cip
description: >-
  Validates stereochemistry for organic molecules and exam diagrams: CIP
  priority ordering, 3D determinant-based R/S assignment (wedge/dash/in-plane
  coordinates), TCS/ACR quick-check explanation, E/Z alkene geometry, and
  stereocenter inversion checks for SN2/beta-lactam drawings.
---

# Chemical Stereochemistry & CIP Validator (`chem-stereo-cip`)

Use this skill whenever generating, auditing, or grading chiral centers (`R/S`),
alkene double bonds (`E/Z`), wedge/dash drawings, or stereospecific reactions
(e.g., `SN2` Walden inversion, Penicillin G `C6*` stereocenter).

## Hard Rules

1. **Always verify `R/S` mathematically**: Never eyeball a chiral center from
   text alone. Use the signed 3D determinant `det([p1 - p4, p2 - p4, p3 - p4])`
   in a right-handed frame (`x` right, `y` up, `z` toward viewer):
   - **`det < 0` → `(R)`**
   - **`det > 0` → `(S)`**
   - **`|det| < 1e-6` → `planar / ambiguous`** (refuse to assign!)
2. **Verify `TCS / ACR` mnemonic consistency**:
   - **A**way (group 4 on dash, `-z`) + **C**lockwise `1→2→3` = **`R`** (`ACR`)
   - **T**owards (group 4 on wedge, `+z`) + **C**lockwise `1→2→3` = **`S`** (`TCS`)
3. **Never silently invert a natural stereocenter**: When rendering drugs like
   Penicillin G (`(2S,5R,6R)`), verify cis/trans relationships (e.g., `H5` and
   `H6` both on dash).
4. **Zero external dependencies**: Pure Python stdlib (`math`, `json`, `argparse`).

## CLI Usage

```bash
# Run built-in stereochemistry self-tests
python skills/chem-stereo-cip/test_stereo_cip.py

# Check a single chiral center from JSON coordinates + CIP priority list
python skills/chem-stereo-cip/stereo_cip.py --rs-json '{"center":"C6*","groups":[{"prio":1,"label":"-NHCOR","pos":[-0.75,0.72,0.7]},{"prio":2,"label":"-C5","pos":[1,0,0]},{"prio":3,"label":"-C7=O","pos":[0,-1,0]},{"prio":4,"label":"-H","pos":[-0.2,0.85,-0.7]}]}'
```
