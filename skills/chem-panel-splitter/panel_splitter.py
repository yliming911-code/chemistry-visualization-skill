#!/usr/bin/env python3
"""Zero-dependency chemical reaction scheme / multi-panel splitter.

Supports non-interlaced PNG (color types 0, 2, 3, 4, 6; bit depth 8) via stdlib
struct+zlib, with optional Pillow fallback for JPEG/WebP/interlaced PNGs.

Separates bright colored arrow/highlight ink during valley projection so
curved mechanism arrows do not fuse adjacent molecule panels, flattens RGBA
alpha onto solid white, and exports deterministic reading-order panel crops.
"""
from __future__ import annotations

import argparse
import json
import os
import struct
import sys
import zlib
from pathlib import Path
from typing import Dict, List, Optional, Tuple

PNG_SIG = b"\x89PNG\r\n\x1a\n"


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def load_image_rgb(path: Path) -> Tuple[int, int, bytearray, bool]:
    """Return (width, height, rgb_bytes_flattened_on_white, alpha_flattened)."""
    data = path.read_bytes()
    if data[:8] == PNG_SIG:
        try:
            return _decode_png_rgb(data)
        except Exception as exc:
            # Fall back to Pillow if installed (e.g. interlaced or 16-bit PNG)
            try:
                return _decode_with_pil(path)
            except Exception:
                raise RuntimeError(f"Unsupported PNG {path.name}: {exc}") from exc
    return _decode_with_pil(path)


def _decode_with_pil(path: Path) -> Tuple[int, int, bytearray, bool]:
    from PIL import Image  # type: ignore

    im = Image.open(path)
    alpha_flattened = im.mode in ("RGBA", "LA") or ("transparency" in im.info)
    if alpha_flattened:
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        bg.alpha_composite(rgba)
        rgb = bg.convert("RGB")
    else:
        rgb = im.convert("RGB")
    w, h = rgb.size
    return w, h, bytearray(rgb.tobytes()), alpha_flattened


def _decode_png_rgb(data: bytes) -> Tuple[int, int, bytearray, bool]:
    pos = 8
    ihdr = None
    plte = None
    trns = None
    idat_parts: List[bytes] = []
    while pos + 8 <= len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", chunk)
        elif ctype == b"PLTE":
            plte = chunk
        elif ctype == b"tRNS":
            trns = chunk
        elif ctype == b"IDAT":
            idat_parts.append(chunk)
        elif ctype == b"IEND":
            break
    if ihdr is None:
        raise ValueError("Missing IHDR")
    w, h, bit_depth, color_type, comp, filt, interlace = ihdr
    if interlace != 0:
        raise ValueError("Interlaced PNG requires Pillow")
    if bit_depth != 8:
        raise ValueError(f"Unsupported bit depth {bit_depth}")
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(color_type)
    if channels is None:
        raise ValueError(f"Unsupported color type {color_type}")
    raw = zlib.decompress(b"".join(idat_parts))
    stride = w * channels
    rows: List[bytearray] = []
    idx = 0
    for _ in range(h):
        ftype = raw[idx]
        idx += 1
        row = bytearray(raw[idx : idx + stride])
        idx += stride
        prev = rows[-1] if rows else bytearray(stride)
        if ftype == 1:  # Sub
            for i in range(channels, stride):
                row[i] = (row[i] + row[i - channels]) & 0xFF
        elif ftype == 2:  # Up
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:  # Average
            for i in range(stride):
                left = row[i - channels] if i >= channels else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:  # Paeth
            for i in range(stride):
                left = row[i - channels] if i >= channels else 0
                up = prev[i]
                ul = prev[i - channels] if i >= channels else 0
                row[i] = (row[i] + _paeth(left, up, ul)) & 0xFF
        elif ftype != 0:
            raise ValueError(f"Invalid PNG filter {ftype}")
        rows.append(row)

    out = bytearray(w * h * 3)
    alpha_flattened = color_type in (4, 6) or (color_type == 3 and trns is not None)
    oi = 0
    if color_type == 6:  # RGBA
        for row in rows:
            for x in range(0, stride, 4):
                r, g, b, a = row[x], row[x + 1], row[x + 2], row[x + 3]
                if a == 255:
                    out[oi], out[oi + 1], out[oi + 2] = r, g, b
                elif a == 0:
                    out[oi] = out[oi + 1] = out[oi + 2] = 255
                else:
                    inv = 255 - a
                    out[oi] = (r * a + 255 * inv) // 255
                    out[oi + 1] = (g * a + 255 * inv) // 255
                    out[oi + 2] = (b * a + 255 * inv) // 255
                oi += 3
    elif color_type == 2:  # RGB
        for row in rows:
            out[oi : oi + stride] = row
            oi += stride
    elif color_type == 0:  # Gray
        for row in rows:
            for v in row:
                out[oi] = out[oi + 1] = out[oi + 2] = v
                oi += 3
    elif color_type == 4:  # Gray + Alpha
        for row in rows:
            for x in range(0, stride, 2):
                v, a = row[x], row[x + 1]
                nv = (v * a + 255 * (255 - a)) // 255
                out[oi] = out[oi + 1] = out[oi + 2] = nv
                oi += 3
    elif color_type == 3:  # Indexed
        if plte is None:
            raise ValueError("Missing PLTE for indexed PNG")
        for row in rows:
            for p in row:
                base = p * 3
                r, g, b = plte[base], plte[base + 1], plte[base + 2]
                if trns is not None and p < len(trns):
                    a = trns[p]
                    inv = 255 - a
                    r = (r * a + 255 * inv) // 255
                    g = (g * a + 255 * inv) // 255
                    b = (b * a + 255 * inv) // 255
                out[oi], out[oi + 1], out[oi + 2] = r, g, b
                oi += 3
    return w, h, out, alpha_flattened


def save_png_rgb(path: Path, w: int, h: int, rgb: bytearray) -> None:
    """Write an 8-bit RGB PNG using pure stdlib."""
    def chunk(ctype: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", zlib.crc32(ctype + payload) & 0xFFFFFFFF)

    stride = w * 3
    raw = bytearray()
    for y in range(h):
        raw.append(0)  # filter None
        s = y * stride
        raw.extend(rgb[s : s + stride])
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png = PNG_SIG + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def crop_rgb(w: int, rgb: bytearray, x0: int, y0: int, x1: int, y1: int, pad_white: int = 8) -> Tuple[int, int, bytearray]:
    cw = x1 - x0
    ch = y1 - y0
    ow = cw + pad_white * 2
    oh = ch + pad_white * 2
    out = bytearray([255] * (ow * oh * 3))
    for y in range(ch):
        src_s = ((y0 + y) * w + x0) * 3
        dst_s = ((y + pad_white) * ow + pad_white) * 3
        out[dst_s : dst_s + cw * 3] = rgb[src_s : src_s + cw * 3]
    return ow, oh, out


def _find_runs(counts: List[int], thresh: int, min_gap: int) -> List[Tuple[int, int]]:
    """Find [start, end) active intervals separated by gaps >= min_gap."""
    active = [c > thresh for c in counts]
    raw: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for i, a in enumerate(active):
        if a and start is None:
            start = i
        elif not a and start is not None:
            raw.append((start, i))
            start = None
    if start is not None:
        raw.append((start, len(active)))
    if not raw:
        return []
    merged = [raw[0]]
    for s, e in raw[1:]:
        ps, pe = merged[-1]
        if s - pe < min_gap:
            merged[-1] = (ps, e)
        else:
            merged.append((s, e))
    return merged


def analyze_and_split(
    path: Path,
    out_dir: Optional[Path] = None,
    pad: int = 10,
    min_panel_ink: int = 60,
    min_dim: int = 24,
) -> Dict:
    w, h, rgb, alpha_flattened = load_image_rgb(path)
    total_px = w * h

    # Build structural ink mask (dark/neutral pixels) & measure color fraction
    # Same color criterion as chem-ocsr-regression: max-min > 40 and min < 230
    color_px = 0
    row_struct = [0] * h
    mask = bytearray(total_px)  # 1 = structural dark ink, 2 = colored arrow/highlight ink
    pi = 0
    for y in range(h):
        rs = 0
        base = y * w
        for x in range(w):
            r, g, b = rgb[pi], rgb[pi + 1], rgb[pi + 2]
            pi += 3
            mx = r if (r >= g and r >= b) else (g if g >= b else b)
            mn = r if (r <= g and r <= b) else (g if g <= b else b)
            chroma = mx - mn
            if chroma > 40 and mn < 230:
                color_px += 1
            # Ignore pure bright background
            if mx > 235 and chroma < 25:
                continue
            # Saturated bright/mid colors (curved red/blue/green arrows, highlights)
            # excluded from valley projection so arrows don't fuse separate molecules.
            if chroma > 75 and mn > 35:
                mask[base + x] = 2
                continue
            # Dark structural ink (bonds, C/N/O/Cl labels)
            lum = (r * 299 + g * 587 + b * 114) // 1000
            if lum < 210:
                mask[base + x] = 1
                rs += 1
        row_struct[y] = rs

    color_frac = round(color_px / max(1, total_px), 5)
    category = "color" if color_frac >= 0.005 else "bw"

    # Adaptive row gap: allow small intra-molecule gaps (subscripts/bond breaks)
    # while cleanly separating stacked mechanism rows.
    min_row_gap = max(12, min(42, int(h * 0.045)))
    row_thresh = max(1, int(w * 0.002))
    row_bands = _find_runs(row_struct, row_thresh, min_row_gap)
    # Filter tiny text caption / border lines
    row_bands = [(y0, y1) for (y0, y1) in row_bands if (y1 - y0) >= max(16, int(h * 0.03))]
    if not row_bands:
        # Fallback: include all non-white pixels (e.g. purely colored diagram)
        all_row = [0] * h
        for y in range(h):
            base = y * w
            all_row[y] = sum(1 for x in range(w) if mask[base + x] > 0)
        row_bands = _find_runs(all_row, 1, min_row_gap)

    panels: List[Dict] = []
    skipped_arrows: List[Dict] = []
    dropped_noise: List[Dict] = []

    if out_dir is not None:
        out_dir.mkdir(parents=True, exist_ok=True)

    for r_idx, (ry0, ry1) in enumerate(row_bands):
        band_h = ry1 - ry0
        col_counts = [0] * w
        for y in range(ry0, ry1):
            base = y * w
            for x in range(w):
                if mask[base + x] == 1:
                    col_counts[x] += 1
        # Detect thin horizontal arrow-shaft columns (very low vertical ink span)
        # so black straight reaction arrows split cleanly from molecules!
        # A column belonging only to a horizontal shaft (+ optional small reagent text)
        # has far fewer structural ink pixels than actual rings/labels.
        shaft_cap = max(2, int(band_h * 0.06))
        filtered_col = [0 if c <= shaft_cap else c for c in col_counts]
        # Minimum horizontal gap between distinct species in a reaction scheme
        min_col_gap = max(14, min(46, int(min(w, band_h * 2.2) * 0.06)))
        col_bands = _find_runs(filtered_col, 0, min_col_gap)
        if not col_bands:
            col_bands = _find_runs(col_counts, 0, min_col_gap)

        p_col = 0
        for cx0, cx1 in col_bands:
            # Tighten top/bottom bbox to exact non-white ink (including dark+color within x range)
            bx0, by0, bx1, by1 = cx1, ry1, cx0, ry0
            s_ink = 0
            c_ink = 0
            for y in range(ry0, ry1):
                base = y * w
                for x in range(cx0, cx1):
                    mv = mask[base + x]
                    if mv == 1:
                        s_ink += 1
                    elif mv == 2:
                        c_ink += 1
                    if mv == 1 or mv == 2:
                        if x < bx0: bx0 = x
                        if x > bx1: bx1 = x
                        if y < by0: by0 = y
                        if y > by1: by1 = y
            if bx1 < bx0 or by1 < by0:
                continue
            bw = bx1 - bx0 + 1
            bh = by1 - by0 + 1
            aspect = bw / max(1, bh)

            # Classify segment
            if s_ink < min_panel_ink and c_ink < min_panel_ink * 2:
                dropped_noise.append({"bbox": [bx0, by0, bx1 + 1, by1 + 1], "ink": s_ink, "color_ink": c_ink, "reason": "tiny_ink"})
                continue
            if bw < min_dim or bh < min_dim:
                dropped_noise.append({"bbox": [bx0, by0, bx1 + 1, by1 + 1], "ink": s_ink, "color_ink": c_ink, "reason": "too_small"})
                continue
            # Purely flat horizontal arrow or very thin vertical divider
            if aspect > 4.2 and bh < max(36, int(band_h * 0.25)):
                skipped_arrows.append({"bbox": [bx0, by0, bx1 + 1, by1 + 1], "ink": s_ink, "reason": "horizontal_arrow"})
                continue
            if c_ink > s_ink * 2.5 and s_ink < min_panel_ink * 2:
                skipped_arrows.append({"bbox": [bx0, by0, bx1 + 1, by1 + 1], "ink": s_ink, "color_ink": c_ink, "reason": "color_arrow"})
                continue

            px0 = max(0, bx0 - pad)
            py0 = max(0, by0 - pad)
            px1 = min(w, bx1 + 1 + pad)
            py1 = min(h, by1 + 1 + pad)
            entry: Dict = {
                "id": f"r{r_idx + 1}_p{p_col + 1}",
                "row": r_idx,
                "col": p_col,
                "bbox": [px0, py0, px1, py1],
                "size": [px1 - px0, py1 - py0],
                "ink_pixels": s_ink,
                "color_pixels": c_ink,
                "kind": "panel",
            }
            if out_dir is not None:
                ow, oh, crop = crop_rgb(w, rgb, px0, py0, px1, py1, pad_white=8)
                out_name = f"{path.stem}__{entry['id']}.png"
                out_path = out_dir / out_name
                save_png_rgb(out_path, ow, oh, crop)
                entry["crop_file"] = str(out_path)
            panels.append(entry)
            p_col += 1

    # Fallback: if filtering dropped everything on a valid image, keep full frame
    if not panels and (row_bands or color_px > min_panel_ink):
        entry = {
            "id": "r1_p1",
            "row": 0,
            "col": 0,
            "bbox": [0, 0, w, h],
            "size": [w, h],
            "ink_pixels": sum(row_struct),
            "color_pixels": color_px,
            "kind": "panel_fallback_full",
        }
        if out_dir is not None:
            out_path = out_dir / f"{path.stem}__r1_p1.png"
            save_png_rgb(out_path, w, h, rgb)
            entry["crop_file"] = str(out_path)
        panels.append(entry)

    return {
        "file": path.name,
        "path": str(path),
        "width": w,
        "height": h,
        "alpha_flattened": alpha_flattened,
        "color_frac": color_frac,
        "category": category,
        "rows": len(row_bands),
        "panel_count": len(panels),
        "panels": panels,
        "skipped_arrows": skipped_arrows,
        "dropped_noise": dropped_noise,
    }


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Split multi-molecule chemistry images into single-molecule panels.")
    ap.add_argument("target", help="PNG/JPEG image path or directory (with --batch)")
    ap.add_argument("--out-dir", help="Directory to write cropped PNG panels and manifest.json")
    ap.add_argument("--batch", action="store_true", help="Scan directory recursively for PNG images")
    ap.add_argument("--json-only", action="store_true", help="Do not write crop PNGs; print JSON summary")
    ap.add_argument("--pad", type=int, default=10)
    ap.add_argument("--min-ink", type=int, default=60)
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args(argv)

    target = Path(args.target)
    out_dir = None if (args.json_only or not args.out_dir) else Path(args.out_dir)

    if args.batch:
        files = sorted(p for p in target.rglob("*.png"))
        if args.limit > 0:
            files = files[: args.limit]
        results = []
        errors = []
        for f in files:
            try:
                sub = (out_dir / f.stem) if out_dir else None
                results.append(analyze_and_split(f, out_dir=sub, pad=args.pad, min_panel_ink=args.min_ink))
            except Exception as exc:
                errors.append({"file": str(f), "error": str(exc)})
        bw = [r for r in results if r["category"] == "bw"]
        col = [r for r in results if r["category"] == "color"]
        summary = {
            "total": len(results),
            "errors": len(errors),
            "bw": {
                "images": len(bw),
                "multi_panel": sum(1 for r in bw if r["panel_count"] >= 2),
                "total_panels": sum(r["panel_count"] for r in bw),
                "skipped_arrows": sum(len(r["skipped_arrows"]) for r in bw),
                "alpha_flattened": sum(1 for r in bw if r["alpha_flattened"]),
            },
            "color": {
                "images": len(col),
                "multi_panel": sum(1 for r in col if r["panel_count"] >= 2),
                "total_panels": sum(r["panel_count"] for r in col),
                "skipped_arrows": sum(len(r["skipped_arrows"]) for r in col),
                "alpha_flattened": sum(1 for r in col if r["alpha_flattened"]),
            },
            "items": results,
            "error_items": errors,
        }
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return 0

    res = analyze_and_split(target, out_dir=out_dir, pad=args.pad, min_panel_ink=args.min_ink)
    if out_dir is not None:
        (out_dir / "manifest.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
