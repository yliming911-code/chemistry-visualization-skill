---
name: chem-iupac-multilingual
description: >-
  Multilingual organic compound nomenclature lookup and IUPAC rule checker
  supporting Simplified Chinese, Traditional Chinese, English IUPAC/common names,
  and standard chemical abbreviations (Py, THF, DMF, TsCl, Boc, MEM, Tr, etc.).
  Includes functional-group priority ordering and alphabetical sort checking.
---

# Multilingual IUPAC & Abbreviation Validator (`chem-iupac-multilingual`)

Use this skill whenever labeling recognized organic molecules/reagents in
Simplified Chinese (`zh-Hans`), Traditional Chinese (`zh-Hant`), English (`en`),
or common abbreviations (`Py`, `THF`, `DMF`, `DMSO`, `DCM`, `TsCl`, `Tf2O`,
`Boc`, `MEM`, `Tr`, etc.), or when checking IUPAC prefix ordering.

## Key Rules

1. **Multilingual completeness**: Every curated entry exposes `en`, `zh_hans`,
   `zh_hant`, `abbr` (list), `smiles`, and `role`.
2. **Functional-group priority order (highest → lowest)**:
   `COOH > ester > amide > nitrile > aldehyde > ketone > alcohol > amine > alkene > alkyne > alkane > ether/halide`.
3. **Alphabetical prefix sorting**:
   - Ignore multiplicative prefixes: `di-`, `tri-`, `tetra-`, `sec-`, `tert-`, `n-`.
   - **Keep `iso-` and `neo-`** under `i` and `n` (e.g., `isopropyl` sorts under **`i`**, before `methyl`!).
   - Note explicitly when a course slide diverges (e.g., CCST 4115 Ch 3 p.31 also ignores `cyclo-`, whereas strict IUPAC keeps `cyclo-` under `c`).
4. **Zero external dependencies**: Pure Python stdlib lookup & sorting validator.

## CLI Usage

```bash
python skills/chem-iupac-multilingual/iupac_dict.py --query Py
python skills/chem-iupac-multilingual/iupac_dict.py --query 咪唑
python skills/chem-iupac-multilingual/iupac_dict.py --sort isopropyl,dimethyl,ethyl
```
