---
name: chem-panel-splitter
description: >-
  Detects and splits multi-molecule reaction schemes, multi-row mechanism
  illustrations, and arrow-connected chemistry figures into clean single-molecule
  crop panels before running OCSR (DECIMER / MolScribe). Works zero-dependency on
  local PNGs (pure stdlib) with optional Pillow fallback on Hugging Face Space for
  JPEG/WebP/indexed PNGs.
---

# Chemical Panel Splitter (`chem-panel-splitter`)

Use this skill whenever an input chemistry image contains **multiple molecules,
reaction arrows, reagents above/below arrows, or multi-row mechanism diagrams**
that cause DECIMER / MolScribe to miss panels, merge reactants with products,
or hallucinate bridge atoms across arrows.

## Design Goals & Hard Constraints

1. **Free CPU tier friendly**: Pure geometric projection + connected-component
   filtering — runs in ~50–300 ms per image on CPU with zero neural models.
2. **Alpha safety first**: Always flatten `RGBA` / `LA` transparency onto solid
   white `(255, 255, 255)` before computing ink density.
3. **Color-aware without losing chemistry**: Report `color_frac` using the same
   criterion as `chem-ocsr-regression` (`max(R,G,B) - min(R,G,B) > 40` and
   `min(R,G,B) < 230`; `>= 0.005` → `color`). During valley projection only,
   **exclude highly saturated colored strokes** (typical curved red/blue arrows
   and highlight boxes) so arrows do not bridge separate molecule panels — while
   **preserving the original colors inside the saved crop** (unless explicitly
   flattened).
4. **Never over-split a single molecule**: Protect lone rings and heteroatom
   labels (`OH`, `NH2`, `CO2Et`) by merging nearby components within adaptive
   horizontal/vertical dilation gaps and refusing to split across narrow valleys
   unless both sides carry substantial structural ink.
5. **Keep reading order deterministic**: Output panels ordered top-to-bottom by
   row band, then left-to-right within each row.

## CLI Usage

```bash
# Inspect split boxes as JSON (no images written)
python skills/chem-panel-splitter/panel_splitter.py path/to/scheme.png --json-only

# Export padded PNG crops + manifest.json
python skills/chem-panel-splitter/panel_splitter.py path/to/scheme.png --out-dir out_panels/

# Batch-audit a folder (separates bw vs color summary)
python skills/chem-panel-splitter/panel_splitter.py ab96-benchmark/images/libretexts --batch --json-only
```

## Output Schema (`manifest.json`)

```json
{
  "file": "01_sn1_tbutyl_bromide_hydrolysis.png",
  "width": 1200,
  "height": 420,
  "alpha_flattened": false,
  "color_frac": 0.0241,
  "category": "color",
  "rows": 1,
  "panel_count": 3,
  "panels": [
    { "id": "r1_p1", "row": 0, "col": 0, "bbox": [18, 42, 310, 360], "ink_pixels": 4820, "kind": "panel" }
  ],
  "skipped_arrows": [],
  "dropped_noise": []
}
```

## Integration Notes

- **Offline / local audit**: Run before re-evaluating `ab96-benchmark/images/`
  or `auto_learner/mined_images/` to measure single-panel vs full-image hit rate.
- **HF Space (`proposals/app.py`)**: Reuse the same box-splitting parameters
  (`pad`, `arrow_aspect`, `min_panel_ink`, `min_valley_gap`) with Pillow/OpenCV
  for JPEG/WebP uploads. Never change live production behavior without running
  `tests/run.js`, `tests/*.test.js`, and a before/after **B&W vs Color** table.
