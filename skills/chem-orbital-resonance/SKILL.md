---
name: chem-orbital-resonance
description: >-
  Checks aromaticity (4 criteria + Hückel 4n+2), assigns heterocycle lone-pair
  orbital orientations (parallel p vs perpendicular sp2 for imidazole, pyrrole,
  furan, pyridine), predicts the first protonation site without breaking
  aromaticity, and validates/ranks resonance contributors (net charge
  conservation, octet rule, charge separation).
---

# Heterocycle Orbital & Resonance Validator (`chem-orbital-resonance`)

Use this skill when drawing orbital diagrams, explaining aromaticity/basicity
of heterocycles (`imidazole`, `pyrrole`, `furan`, `pyridine`), or checking
Wheland σ-complex / amide / carboxylate / nitro resonance contributors.

## Core Rules

1. **Four Aromaticity Criteria**: cyclic + planar + continuous ring of `p`
   orbitals + **`(4n + 2)` π electrons** (`n = 0, 1, 2, ...`).
   - `4n` cyclic planar conjugated → **antiaromatic**.
   - Non-cyclic, non-planar, or broken conjugation (e.g., cyclopentadiene `sp³`
     CH₂) → **non-aromatic**.
2. **Heterocycle lone pairs**:
   - Pyrrole-like **`–NH–`** or furan **`–O–`** (1 lone pair): **parallel `p`
     orbital**, **participates** in `6π` aromatic sextet, **NOT** basic.
   - Pyridine-like **`=N–`**: **perpendicular `sp²` orbital**, **does NOT
     participate** in `6π` aromatic sextet, **BASIC** (protonated first!).
3. **Resonance Contributor Validation**:
   - Total **net charge must be identical** across every contributor.
   - Rank contributors: (1) all atoms satisfy octet > (2) fewer formal charges /
     no charge separation > (3) negative charge on more electronegative atom.
   - Zero external dependencies (pure Python stdlib).

## CLI Usage

```bash
python skills/chem-orbital-resonance/orbital_resonance.py --heterocycle imidazole
python skills/chem-orbital-resonance/test_orbital_resonance.py
```
