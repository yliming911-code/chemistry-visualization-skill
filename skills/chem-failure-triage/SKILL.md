---
name: chem-failure-triage
description: >-
  Automatically classifies, deduplicates, and prioritizes failures produced by
  the 2-hour auto_learner cycle (ocsr_failures.json, last_ocr_audit.json,
  failure_backlog.json, and last_mech_summary.json) into actionable engineering
  buckets with separate B&W vs Color metrics and exact target files.
---

# Chemical Failure Triage (`chem-failure-triage`)

Use this skill after any `auto_learner/run_cycle.ps1` run (or manually during
regression reviews) to turn raw failure logs into a **ranked repair queue**.

## Canonical Failure Categories

| Category | Signals | Primary Fix Target |
| :--- | :--- | :--- |
| `alpha_background` | `alpha_flattened == true` with `0` structures or `rdkit_invalid` | `proposals/app.py` / frontend white-flatten |
| `r_group_or_placeholder` | `[Z]`, `[X]`, `[Y]`, `[R\d*]`, `[SiH2]` hallucinations (**never** flags real `[Ru]`, `[Rh]`, `[Re]`, `[Ra]`, `[Rb]`, `[Rf]`, `[Rg]`, `[Rn]`) | `docs/index.html` (`dualArtifactPenalty` / cleaner) |
| `multi_panel_unsplit` | Multi-step scheme / high raw-segment bloat (`raw_decimer >= expected + 2`) / long horizontal aspect | `skills/chem-panel-splitter/panel_splitter.py` |
| `segmentation_runaway` | Elapsed `>= 45s`, repeated dot fragments (`>= 4x`), or huge chain `>= 80` chars | `proposals/app.py` segmentation cap |
| `heteroatom_or_fragment_error` | Wrong heteroatom or dropped/extra fragment vs expected | `docs/index.html` (dual-model adjudication) |
| `connectivity_or_regio_error` | Valid skeleton with wrong ring/regio connectivity | `proposals/app.py` / DECIMER+MolScribe crop quality |
| `protonation_delta` | Only protonation / charge difference vs expected | `docs/index.html` (tolerant grading / rule check) |
| `missing_abbreviation_stub` | OCR sees `CF3`/`CO2Et`/`Boc`/`Ts`/`MEM`/`Tr` while structure drops stub | `docs/index.html` (abbreviation dictionary / grafting) |
| `mech_engine_gap` | `failure_backlog.json` entries from `auto_mech_learner.js` | `docs/index.html` (mechanism step planner) |

## Hard Rules

1. **Never merge B&W and Color metrics**: Always report `color` and `bw` counts separately.
2. **Never patch single images**: Recommend category-level fixes and unit tests with negative guards.
3. **Zero external dependencies**: Pure Python stdlib so it runs reliably in the 2-hour Windows sidecar.

## CLI Usage

```bash
python skills/chem-failure-triage/triage_failures.py auto_learner
```

Outputs:
- `auto_learner/TRIAGE-REPORT.md` — concise prioritized repair queue
- `auto_learner/triage_summary.json` — structured JSON for sidecar/CI consumption
