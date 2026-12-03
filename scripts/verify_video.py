"""Verify the rendered 60s Race Short MP4 (ffprobe, audio levels, blackdetect, beat stills)."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO_PATH = ROOT / "out" / "race-short-60s.mp4"
VERIFY_DIR = ROOT / "out" / "verify"

BEAT_STILLS = [
    ("beat1_hook.png", 1.5),
    ("beat2_setup.png", 8.0),
    ("beat3_mocker.png", 17.5),
    ("beat4_escalation.png", 32.5),
    ("beat5_pivot.png", 42.5),
    ("beat6_payoff.png", 56.0),
]


def run(cmd: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, check=False)


def parse_fps(rate_str: str) -> float:
    if "/" in rate_str:
        num, den = rate_str.split("/", 1)
        return float(num) / float(den)
    return float(rate_str)


def main() -> int:
    if not VIDEO_PATH.is_file():
        print(f"FAIL: missing {VIDEO_PATH}", file=sys.stderr)
        return 1

    size_mb = VIDEO_PATH.stat().st_size / (1024 * 1024)
    probe = run([
        "ffprobe", "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", str(VIDEO_PATH),
    ])
    if probe.returncode != 0:
        print(f"FAIL: ffprobe error: {probe.stderr}", file=sys.stderr)
        return 1

    info = json.loads(probe.stdout)
    streams = info.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not v_stream or not a_stream:
        print("FAIL: missing video or audio stream", file=sys.stderr)
        return 1

    width = int(v_stream["width"])
    height = int(v_stream["height"])
    codec = v_stream.get("codec_name")
    fps = parse_fps(v_stream.get("avg_frame_rate") or v_stream.get("r_frame_rate", "0/1"))
    duration = float(info["format"]["duration"])
    nb_frames = int(v_stream.get("nb_frames") or round(duration * fps))

    vol = run(["ffmpeg", "-hide_banner", "-i", str(VIDEO_PATH), "-af", "volumedetect", "-f", "null", "-"])
    mean_m = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", vol.stderr)
    max_m = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", vol.stderr)
    mean_db = float(mean_m.group(1)) if mean_m else -999.0
    max_db = float(max_m.group(1)) if max_m else -999.0

    blk = run([
        "ffmpeg", "-hide_banner", "-i", str(VIDEO_PATH),
        "-vf", "blackdetect=d=0.1:pix_th=0.05", "-an", "-f", "null", "-",
    ])
    black_hits = re.findall(r"black_start:[^\n]+", blk.stderr)

    VERIFY_DIR.mkdir(parents=True, exist_ok=True)
    extracted: list[str] = []
    for name, sec in BEAT_STILLS:
        out_png = VERIFY_DIR / name
        res = run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-ss", f"{sec:.2f}", "-i", str(VIDEO_PATH),
            "-frames:v", "1", "-update", "1", str(out_png),
        ])
        if res.returncode != 0 or not out_png.is_file() or out_png.stat().st_size == 0:
            print(f"FAIL: could not extract {out_png}: {res.stderr}", file=sys.stderr)
            return 1
        extracted.append(f"{name}@{sec:.1f}s")

    checks = [
        ("resolution", (width, height) == (1080, 1920), f"{width}x{height}"),
        ("fps", abs(fps - 30.0) < 0.05, f"{fps:.3f}"),
        ("duration", 58.0 <= duration <= 62.0, f"{duration:.3f}s ({nb_frames} frames)"),
        ("codec", codec == "h264", str(codec)),
        ("audio", mean_db > -40.0 and max_db > -20.0,
         f"{a_stream.get('codec_name')} {a_stream.get('sample_rate')}Hz {a_stream.get('channels')}ch mean={mean_db}dB max={max_db}dB"),
        ("black_frames", len(black_hits) == 0, f"{len(black_hits)} intervals"),
    ]
    print(f"File: {VIDEO_PATH} ({size_mb:.2f} MB)")
    for label, ok, detail in checks:
        print(f"[{'PASS' if ok else 'FAIL'}] {label}: {detail}")
    print(f"Extracted stills ({len(extracted)}): {', '.join(extracted)}")

    return 0 if all(ok for _, ok, _ in checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
