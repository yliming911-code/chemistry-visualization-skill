#!/usr/bin/env python3
"""Automatic root-cause triage for chemistry auto_learner failure logs.

Pure Python stdlib. Reads:
  - ocsr_failures.json
  - last_ocr_audit.json
  - failure_backlog.json
  - last_mech_summary.json

Writes:
  - triage_summary.json
  - TRIAGE-REPORT.md
"""
from __future__ import annotations

import argparse
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

# Real elements starting with R must NEVER be flagged as R-group placeholders!
REAL_R_ELEMENTS = {"Ra", "Rb", "Re", "Rf", "Rg", "Rh", "Rn", "Ru"}

# Regex for placeholder/artifact brackets: [Z], [X], [Y], [R], [R1], [R19a], [SiH2], [*]
PLACEHOLDER_RE = re.compile(r"\[([XYZ]|R\d*[a-z]?|SiH2?|\*)\]")

# Known abbreviations whose presence in OCR alongside missed structure suggests missing grafting
ABBR_RE = re.compile(r"\b(CF3|CO2Et|CO2Me|COOEt|COOMe|Boc|Cbz|Fmoc|Ts|Tf|Ms|MEM|MOM|TBS|TBDMS|TMS|Tr|Ac|Bn|Bz|Ph|Py|DMF|THF)\b")

CATEGORY_META: Dict[str, Dict] = {
    "multi_panel_unsplit": {
        "target": "skills/chem-panel-splitter/panel_splitter.py",
        "fixability": 3,
        "impact": 3,
        "action": "先用 chem-panel-splitter 切出单分子子图，再送 DECIMER / MolScribe 双模型识别，避免多步反应式粘连。",
    },
    "r_group_or_placeholder": {
        "target": "docs/index.html (dualArtifactPenalty / cleanSmiles)",
        "fixability": 3,
        "impact": 3,
        "action": "增强占位符与假杂原子（[Z]/[X]/[Y]/[R#]/[SiH2]）惩罚，确保真实催化剂 [Ru]/[Rh]/[Re] 不被误伤。",
    },
    "alpha_background": {
        "target": "proposals/app.py (white-flatten preprocessing)",
        "fixability": 3,
        "impact": 2,
        "action": "确认透明 PNG/SVG 导出图在分割与 OCR 前均已白底合成，避免透明通道变成黑底导致 0 切图或乱码。",
    },
    "segmentation_runaway": {
        "target": "proposals/app.py (segmentation timeout / fragment cap)",
        "fixability": 2,
        "impact": 3,
        "action": "为超长链/重复碎片/超时（>=45s）加快速熔断与重切策略，保护免费 CPU 额度。",
    },
    "heteroatom_or_fragment_error": {
        "target": "docs/index.html (dual-model adjudication + ocrElementSupportScore)",
        "fixability": 2,
        "impact": 3,
        "action": "对比 DECIMER 与 MolScribe 的杂原子/碎片差异，利用 OCR 元素 token 加权裁决。",
    },
    "connectivity_or_regio_error": {
        "target": "skills/chem-panel-splitter/panel_splitter.py + HF Space dual crop",
        "fixability": 1,
        "impact": 3,
        "action": "提高单分子裁切分辨率与留白padding，并在双向仲裁中优先校验环系/取代位点。",
    },
    "missing_abbreviation_stub": {
        "target": "docs/index.html (abbreviation dictionary / grafting)",
        "fixability": 3,
        "impact": 2,
        "action": "将高频未嫁接缩写（CF3/CO2Et/Boc/Ts/MEM/Tr）补入词典与嫁接规则。",
    },
    "protonation_delta": {
        "target": "docs/index.html (protonation-aware grading)",
        "fixability": 3,
        "impact": 1,
        "action": "骨架已正确，仅质子化/电荷态差 1；在自动评测与教学提示中区分骨架正确 vs 电荷差异。",
    },
    "mech_engine_gap": {
        "target": "docs/index.html (mechanism step rules / templates)",
        "fixability": 2,
        "impact": 3,
        "action": "按 reaction family 补充缺失的机理规则与回归测试（见 failure_backlog.json）。",
    },
    "other_ocsr_failure": {
        "target": "auto_learner/ocsr_failures.json (manual review)",
        "fixability": 1,
        "impact": 1,
        "action": "人工抽检原图与原始 JSON，归入现有类别后再做规则级修复。",
    },
}


def find_placeholders(smiles_list: List[str]) -> List[str]:
    hits: List[str] = []
    for s in smiles_list:
        for m in PLACEHOLDER_RE.finditer(s or ""):
            tok = m.group(1)
            if tok in REAL_R_ELEMENTS:
                continue
            if tok not in hits:
                hits.append(f"[{tok}]")
    return hits


def classify_ocsr_failure(item: Dict) -> List[str]:
    cats: List[str] = []
    structures = item.get("structures") or []
    timings = item.get("timings") or {}
    elapsed = float(item.get("elapsed_s") or timings.get("total_s") or 0.0)
    tag = str(item.get("tag") or "")

    ph = find_placeholders(structures)
    if ph:
        cats.append("r_group_or_placeholder")
    if timings.get("alpha_flattened") and (len(structures) == 0 or tag in ("zero_segments", "rdkit_invalid")):
        cats.append("alpha_background")
    if elapsed >= 45.0 or any(s.count(".") >= 4 or len(s) >= 80 for s in structures):
        cats.append("segmentation_runaway")
    if "step" in str(item.get("title") or "").lower() or "mechanism" in str(item.get("title") or "").lower():
        if len(structures) >= 2:
            cats.append("multi_panel_unsplit")
    if not cats:
        cats.append("other_ocsr_failure")
    return cats


def classify_audit_item(item: Dict) -> List[str]:
    cats: List[str] = []
    raw = item.get("raw_decimer") or []
    finals = item.get("finals") or []
    exp_n = int(item.get("expected_n") or 0)
    hit = int(item.get("hit") or 0)
    wall = float(item.get("total_wall_s") or 0.0)

    if hit >= exp_n and exp_n > 0:
        return []  # Passed!

    if find_placeholders(raw) or find_placeholders(finals):
        cats.append("r_group_or_placeholder")
    if exp_n > 0 and len(raw) >= exp_n + 2:
        cats.append("multi_panel_unsplit")
    if wall >= 45.0 or any(s.count(".") >= 4 or len(s) >= 80 for s in raw):
        cats.append("segmentation_runaway")
    if item.get("alpha_flattened") and len(finals) == 0:
        cats.append("alpha_background")

    for miss in item.get("misses") or []:
        if isinstance(miss, dict):
            b = str(miss.get("bucket") or miss.get("reason") or "")
            if b in CATEGORY_META:
                cats.append(b)
            elif "r_group" in b or "placeholder" in b:
                cats.append("r_group_or_placeholder")
            elif "hetero" in b or "frag" in b:
                cats.append("heteroatom_or_fragment_error")
            elif "connect" in b or "regio" in b:
                cats.append("connectivity_or_regio_error")
            elif "proton" in b:
                cats.append("protonation_delta")
            elif "abbr" in b or ABBR_RE.search(str(miss.get("expected") or "")):
                cats.append("missing_abbreviation_stub")
        elif isinstance(miss, str):
            ml = miss.lower()
            if "proton" in ml:
                cats.append("protonation_delta")
            elif "hetero" in ml or "frag" in ml:
                cats.append("heteroatom_or_fragment_error")
            elif "connect" in ml or "regio" in ml:
                cats.append("connectivity_or_regio_error")

    if not cats:
        cats.append("connectivity_or_regio_error")
    return list(dict.fromkeys(cats))


def _load_json(path: Path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception:
        return default


def run_triage(auto_dir: Path, write_outputs: bool = True) -> Dict:
    ocsr_failures = _load_json(auto_dir / "ocsr_failures.json", [])
    audit = _load_json(auto_dir / "last_ocr_audit.json", {})
    backlog = _load_json(auto_dir / "failure_backlog.json", [])
    mech_sum = _load_json(auto_dir / "last_mech_summary.json", {})

    cat_counts: Counter = Counter()
    cat_examples: Dict[str, List[str]] = defaultdict(list)
    by_modality: Dict[str, Counter] = {"color": Counter(), "bw": Counter(), "mech": Counter(), "unknown": Counter()}

    def add(cat: str, modality: str, label: str):
        cat_counts[cat] += 1
        by_modality[modality][cat] += 1
        if len(cat_examples[cat]) < 3 and label not in cat_examples[cat]:
            cat_examples[cat].append(label)

    # 1. Mined OCSR failures (Wikimedia SVG/PNG defaults to bw unless color info present)
    for item in (ocsr_failures if isinstance(ocsr_failures, list) else []):
        if not isinstance(item, dict):
            continue
        mod = "color" if item.get("category") == "color" else "bw"
        label = str(item.get("title") or item.get("file") or "unknown")
        ph = find_placeholders(item.get("structures") or [])
        suffix = f" ({','.join(ph)})" if ph else ""
        for cat in classify_ocsr_failure(item):
            add(cat, mod, f"{label}{suffix}")

    # 2. Live OCR audit (color vs bw_wikimedia kept strictly separate!)
    audit_buckets = audit.get("buckets") or {}
    for item in (audit.get("items") or []):
        if not isinstance(item, dict):
            continue
        raw_cat = str(item.get("category") or "")
        mod = "color" if "color" in raw_cat else ("bw" if "bw" in raw_cat else "unknown")
        label = str(item.get("key") or "unknown")
        for cat in classify_audit_item(item):
            add(cat, mod, label)

    # Merge explicit top-level audit bucket counts where items lacked structured miss objects
    bucket_alias = {
        "r_group_placeholder": "r_group_or_placeholder",
        "heteroatom_or_fragment_error": "heteroatom_or_fragment_error",
        "connectivity_or_regio_error": "connectivity_or_regio_error",
        "protonation_delta": "protonation_delta",
    }
    for bk, cnt in audit_buckets.items():
        mapped = bucket_alias.get(bk, bk if bk in CATEGORY_META else "")
        if mapped and int(cnt) > 0 and cat_counts[mapped] < int(cnt):
            diff = int(cnt) - cat_counts[mapped]
            cat_counts[mapped] += diff
            by_modality["unknown"][mapped] += diff

    # 3. Mechanism engine backlog
    mech_items = backlog if isinstance(backlog, list) else (backlog.get("items") or [])
    for item in mech_items:
        label = str(item.get("id") or item.get("case") or item.get("family") or "mech") if isinstance(item, dict) else str(item)
        add("mech_engine_gap", "mech", label)

    # Build prioritized queue
    queue = []
    for cat, cnt in cat_counts.items():
        meta = CATEGORY_META.get(cat, CATEGORY_META["other_ocsr_failure"])
        score = cnt * meta["impact"] * meta["fixability"]
        queue.append({
            "category": cat,
            "count": cnt,
            "priority_score": score,
            "impact": meta["impact"],
            "fixability": meta["fixability"],
            "target": meta["target"],
            "action": meta["action"],
            "examples": cat_examples[cat],
        })
    queue.sort(key=lambda x: (-x["priority_score"], -x["count"], x["category"]))

    # Preserve strict separate denominators from last_ocr_audit.json
    audit_cats = audit.get("categories") or {}
    summary = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "audit_timestamp": audit.get("timestamp", ""),
        "mech_snapshot": {
            "base": mech_sum.get("base"),
            "variants": mech_sum.get("variants"),
            "verified_bank_total": mech_sum.get("verified_bank_total"),
        },
        "separate_metrics": {
            "color": audit_cats.get("color", {}),
            "bw_wikimedia": audit_cats.get("bw_wikimedia", {}),
        },
        "counts_by_modality": {k: dict(v) for k, v in by_modality.items() if v},
        "total_issues_tagged": sum(cat_counts.values()),
        "queue": queue,
    }

    if write_outputs:
        (auto_dir / "triage_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        md_lines = [
            "# 自动学习失败归因与修复优先级报告（`chem-failure-triage`）",
            "",
            f"> 生成时间：{summary['generated_at']}",
            f"> 关联 OCR 审计时间：{summary['audit_timestamp'] or '无'}",
            f"> 累计归因标签数：**{summary['total_issues_tagged']}**",
            "",
            "## 1. 黑白 vs 彩色口径（严格分开统计）",
            "",
            "| 类别 | 命中 / 总数 | 整图全对 | 耗时 (s) | highQ 误放行 |",
            "| :--- | :---: | :---: | :--- | :---: |",
        ]
        for key, label in (("color", "彩色机理图 (LibreTexts)"), ("bw_wikimedia", "黑白反应图 (Wikimedia)")):
            st = summary["separate_metrics"].get(key) or {}
            if st:
                md_lines.append(
                    f"| {label} | **{st.get('hit', 0)} / {st.get('exp', 0)}** ({st.get('imgs', 0)} 图) | {st.get('full', 0)} | {st.get('times', [])} | {st.get('highQFalsePass', 0)} |"
                )
        md_lines += [
            "",
            "## 2. 按修复优先级排序的问题队列",
            "",
            "| 优先级 | 失败类别 | 次数 | 建议修改位置 | 典型样本 |",
            "| :---: | :--- | :---: | :--- | :--- |",
        ]
        for idx, q in enumerate(queue, 1):
            ex = "; ".join(q["examples"][:2]) if q["examples"] else "—"
            md_lines.append(f"| P{idx} ({q['priority_score']}) | `{q['category']}` | **{q['count']}** | `{q['target']}` | {ex} |")
        md_lines += ["", "## 3. 建议动作", ""]
        for idx, q in enumerate(queue[:5], 1):
            md_lines.append(f"{idx}. **`{q['category']}`** — {q['action']}")
        (auto_dir / "TRIAGE-REPORT.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    return summary


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Triage auto_learner OCSR & mechanism failure logs.")
    ap.add_argument("auto_dir", nargs="?", default=r"c:\Users\ZhuanZ\Desktop\chemistry-antigravity\auto_learner")
    ap.add_argument("--no-write", action="store_true")
    args = ap.parse_args(argv)
    res = run_triage(Path(args.auto_dir), write_outputs=not args.no_write)
    print(json.dumps({"total_issues_tagged": res["total_issues_tagged"], "top": res["queue"][:5]}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
