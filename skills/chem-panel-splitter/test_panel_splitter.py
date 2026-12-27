#!/usr/bin/env python3
"""Unit and smoke tests for chem-panel-splitter."""
from __future__ import annotations

import math
import struct
import sys
import tempfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import panel_splitter as ps  # noqa: E402


def _make_canvas(w: int, h: int, rgba: bool = False):
    ch = 4 if rgba else 3
    init = 0 if rgba else 255  # transparent background when rgba=True!
    return bytearray([init] * (w * h * ch)), ch


def _px(buf, w, ch, x, y, r, g, b, a=255):
    if 0 <= x < w and 0 <= y < len(buf) // (w * ch):
        i = (y * w + x) * ch
        buf[i], buf[i + 1], buf[i + 2] = r, g, b
        if ch == 4:
            buf[i + 3] = a


def _line(buf, w, ch, x0, y0, x1, y1, color=(10, 10, 10), thick=2):
    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    for k in range(steps + 1):
        x = int(round(x0 + (x1 - x0) * k / steps))
        y = int(round(y0 + (y1 - y0) * k / steps))
        for dx in range(-thick, thick + 1):
            for dy in range(-thick, thick + 1):
                _px(buf, w, ch, x + dx, y + dy, *color)


def _hex_ring(buf, w, ch, cx, cy, rad=34, color=(15, 15, 15)):
    pts = [(cx + rad * math.cos(math.radians(60 * k + 30)), cy + rad * math.sin(math.radians(60 * k + 30))) for k in range(6)]
    for i in range(6):
        _line(buf, w, ch, int(pts[i][0]), int(pts[i][1]), int(pts[(i + 1) % 6][0]), int(pts[(i + 1) % 6][1]), color=color, thick=2)


def _write_png(path: Path, w: int, h: int, buf: bytearray, rgba: bool = False):
    def chunk(ct, payload):
        return struct.pack(">I", len(payload)) + ct + payload + struct.pack(">I", zlib.crc32(ct + payload) & 0xFFFFFFFF)
    ch = 4 if rgba else 3
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        s = y * w * ch
        raw.extend(buf[s : s + w * ch])
    ctype = 6 if rgba else 2
    ihdr = struct.pack(">IIBBBBB", w, h, 8, ctype, 0, 0, 0)
    path.write_bytes(ps.PNG_SIG + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw))) + chunk(b"IEND", b""))


def run_tests():
    passed = 0
    failed = 0

    def check(name: str, cond: bool, detail: str = ""):
        nonlocal passed, failed
        if cond:
            print(f"PASS  {name}")
            passed += 1
        else:
            print(f"FAIL  {name}  ({detail})")
            failed += 1

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)

        # 1. Single molecule -> must NOT over-split
        w, h = 240, 200
        buf, ch = _make_canvas(w, h)
        _hex_ring(buf, w, h and ch, 120, 100, rad=45)
        p1 = tmp / "single.png"
        _write_png(p1, w, h, buf)
        r1 = ps.analyze_and_split(p1)
        check("single_ring_stays_1_panel", r1["panel_count"] == 1 and r1["category"] == "bw", str(r1))

        # 2. RGBA transparent two-molecule scheme with black arrow shaft
        w, h = 520, 200
        buf, ch = _make_canvas(w, h, rgba=True)
        _hex_ring(buf, w, ch, 100, 100, rad=42)
        _line(buf, w, ch, 195, 100, 325, 100, color=(0, 0, 0), thick=2)  # straight arrow shaft
        _hex_ring(buf, w, ch, 420, 100, rad=42)
        p2 = tmp / "rgba_two.png"
        _write_png(p2, w, h, buf, rgba=True)
        out2 = tmp / "out2"
        r2 = ps.analyze_and_split(p2, out_dir=out2)
        check("rgba_alpha_flattened", r2["alpha_flattened"] is True, str(r2["alpha_flattened"]))
        check("rgba_splits_into_2_panels", r2["panel_count"] == 2, f"got {r2['panel_count']}: {r2}")
        check("rgba_writes_2_crops", len(list(out2.glob("*.png"))) == 2, "missing crop PNGs")

        # 3. Color 3-panel horizontal scheme bridged by bright red curved arrow
        w, h = 760, 220
        buf, ch = _make_canvas(w, h)
        _hex_ring(buf, w, ch, 105, 115, rad=42)
        _hex_ring(buf, w, ch, 380, 115, rad=42)
        _hex_ring(buf, w, ch, 655, 115, rad=42)
        # Bright red curved arrows bridging across panels!
        for x in range(135, 345):
            y = int(115 - 65 * math.sin((x - 135) / 210 * math.pi))
            _line(buf, w, ch, x, y, x + 1, y, color=(220, 30, 30), thick=2)
        for x in range(415, 620):
            y = int(115 - 65 * math.sin((x - 415) / 205 * math.pi))
            _line(buf, w, ch, x, y, x + 1, y, color=(25, 90, 230), thick=2)
        p3 = tmp / "color_3.png"
        _write_png(p3, w, h, buf)
        r3 = ps.analyze_and_split(p3)
        check("color_detected", r3["category"] == "color", f"color_frac={r3['color_frac']}")
        check("color_arrows_do_not_fuse_3_panels", r3["panel_count"] == 3, f"got {r3['panel_count']}: {r3}")

        # 4. 2x2 multi-row mechanism grid -> 4 panels in row-major reading order
        w, h = 520, 440
        buf, ch = _make_canvas(w, h)
        for ry in (110, 330):
            for cx in (120, 400):
                _hex_ring(buf, w, ch, cx, ry, rad=44)
        p4 = tmp / "grid_2x2.png"
        _write_png(p4, w, h, buf)
        r4 = ps.analyze_and_split(p4)
        order = [(p["row"], p["col"]) for p in r4["panels"]]
        check("grid_2x2_4_panels_reading_order", r4["panel_count"] == 4 and order == [(0, 0), (0, 1), (1, 0), (1, 1)], f"order={order}")

    # 5. Real-world smoke check on auto_learner/mined_images if present
    mined = Path(r"c:\Users\ZhuanZ\Desktop\chemistry-antigravity\auto_learner\mined_images")
    if mined.exists():
        imgs = sorted(mined.glob("*.png"))
        if imgs:
            ok_real = 0
            for im in imgs:
                rr = ps.analyze_and_split(im)
                if rr["panel_count"] >= 1 and rr["width"] > 0:
                    ok_real += 1
            check(f"real_mined_images_smoke ({ok_real}/{len(imgs)})", ok_real == len(imgs), f"{ok_real}/{len(imgs)}")

    print(f"\nSUMMARY: {passed} PASS, {failed} FAIL")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
