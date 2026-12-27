---
name: chem-exam-builder
description: >-
  Reusable workflow to turn lecture PDFs and an official mark distribution table
  into a printable A4 Mock Final Exam PDF (spoiler-free, with 2D molecular
  structures and mechanism diagrams) plus a separate Red-Text Suggested Answers
  & Marking Scheme PDF. Enforces exact mark totals, syllabus exclusions, and
  verified math/stereochemistry before printing.
---

# Chemistry Mock Exam & Answer PDF Builder (`chem-exam-builder`)

Codifies the end-to-end process used to build the **CCST 4115 100-mark Mock
Final Exam PDF** so any future chemistry course (Organic II, Biochemistry,
MCAT) can produce print-ready A4 papers with verified answers.

## Mandatory 5-Step Quality Gate

1. **Blueprint & Exclusion Validation**:
   - Every cell of the mark matrix (`Part A` / `Part B` / `Part C` by chapter)
     must sum to the exact target total (e.g., `100`).
   - Explicitly list **out-of-syllabus topics** (e.g., `nitration`, `sulfonation`,
     `f-orbital`) and scan the exam text to ensure zero forbidden topics slip in.
2. **Verify All Math & Stereochemistry First**:
   - Run Python assertions for stoichiometry, Hess's law, bond enthalpies,
     `Ksp`, `ΔG° = −RT ln Ksp`, `ΔS°` (`kJ` vs `J`!), quadratic `pH`.
   - Call `skills/chem-stereo-cip/stereo_cip.py` for every `R/S` and `E/Z` item.
3. **Render Real 2D Structures & Reaction Schemes**:
   - Use `docs/index.html` (`mechSideSVG`) via Node `vm` for organic skeletons
     so mechanism questions **always include crisp Starting → Product diagrams**.
   - Use white-background print CSS (`@page { size: A4; margin: 11mm 13mm; }`)
     and red answer ink (`#b91c1c`) with `(mark)` ticks on the Answer Key PDF.
4. **Print Two Separate PDFs via Headless Edge**:
   - Always pass `--no-pdf-header-footer` to keep pages clean.
   - Keep **Exam Paper** strictly spoiler-free and separate from **Answers PDF**.
5. **Mandatory Visual Page Inspection**:
   - Open every rendered page image before delivery to confirm zero orphan lines,
     zero clipped SVGs, and clean Chinese/English typography.

## Reference Script & Validator

- Blueprint validator: `skills/chem-exam-builder/validate_blueprint.py`
- Working reference generator: `proposals/build_ccst4115_mock_pdf.js`
