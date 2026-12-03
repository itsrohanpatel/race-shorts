"""
Reusable production-line audio generator for 60s Race Shorts.

Reads `episodes/<slug>/story.json` and writes:
  - public/episodes/<slug>/audio/voice.wav
  - public/episodes/<slug>/audio/mix.wav (48kHz stereo, ducked music + DSP SFX)
  - public/episodes/<slug>/audio/words.json

Leaves `public/audio/` untouched by default so Episode 1 never breaks.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import re
import shutil
import subprocess
import tempfile
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy import signal

SAMPLE_RATE = 48000
ROOT_DIR = Path(__file__).resolve().parent.parent


@dataclass
class SegmentSpec:
    id: str
    beat: str
    voice: str
    rate: str
    pitch: str
    gap_before: float
    text: str


@dataclass
class EpisodeStory:
    slug: str
    title: str
    target_duration_sec: float
    bpm: float
    silence_drop_before_beat: Optional[str]
    silence_drop_sec: float
    abrupt_ending_word: Optional[str]
    segments: List[SegmentSpec]
    sfx_cues: List[Dict[str, Any]]

    @property
    def target_samples(self) -> int:
        return int(round(SAMPLE_RATE * self.target_duration_sec))


def load_episode_story(slug: str) -> EpisodeStory:
    """Load and validate `episodes/<slug>/story.json`."""
    story_path = ROOT_DIR / "episodes" / slug / "story.json"
    if not story_path.exists():
        raise FileNotFoundError(f"Episode story file not found: {story_path}")

    raw = json.loads(story_path.read_text(encoding="utf-8"))
    voices = raw.get("voices", {})
    default_voice = voices.get("narrator", {"voice": "en-US-GuyNeural", "rate": "+24%", "pitch": "+0Hz"})

    segments: List[SegmentSpec] = []
    for seg in raw.get("segments", []):
        speaker = seg.get("speaker", "narrator")
        sp_cfg = voices.get(speaker, default_voice)
        segments.append(
            SegmentSpec(
                id=str(seg["id"]),
                beat=str(seg["beat"]),
                voice=str(seg.get("voice", sp_cfg.get("voice", "en-US-GuyNeural"))),
                rate=str(seg.get("rate", sp_cfg.get("rate", "+24%"))),
                pitch=str(seg.get("pitch", sp_cfg.get("pitch", "+0Hz"))),
                gap_before=float(seg.get("gapBefore", 0.18)),
                text=str(seg["text"]),
            )
        )

    if not segments:
        raise ValueError(f"Episode {slug} has no segments in {story_path}")

    return EpisodeStory(
        slug=str(raw.get("slug", slug)),
        title=str(raw.get("title", slug)),
        target_duration_sec=float(raw.get("targetDurationSec", 60.0)),
        bpm=float(raw.get("bpm", 132.0)),
        silence_drop_before_beat=raw.get("silenceDropBeforeBeat"),
        silence_drop_sec=float(raw.get("silenceDropSec", 0.32)),
        abrupt_ending_word=raw.get("abruptEndingWord"),
        segments=segments,
        sfx_cues=list(raw.get("sfxCues", [])),
    )


def _ffmpeg_decode_stereo_48k(input_path: Path) -> np.ndarray:
    """Decode any audio file into float32 stereo array at 48kHz via ffmpeg."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_wav = Path(tmp.name)
    try:
        cmd = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(input_path),
            "-ar",
            str(SAMPLE_RATE),
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(tmp_wav),
        ]
        subprocess.run(cmd, check=True)
        with wave.open(str(tmp_wav), "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            return audio.reshape(-1, 2)
    finally:
        if tmp_wav.exists():
            tmp_wav.unlink()


def _trim_silence(audio: np.ndarray, threshold: float = 0.008) -> Tuple[np.ndarray, float]:
    """Trim leading and trailing silence; return (trimmed, leading_trimmed_sec)."""
    mono = np.max(np.abs(audio), axis=1)
    idx = np.where(mono > threshold)[0]
    if len(idx) == 0:
        return audio, 0.0
    pad_head = min(int(0.015 * SAMPLE_RATE), idx[0])
    pad_tail = min(int(0.025 * SAMPLE_RATE), len(audio) - 1 - idx[-1])
    start = max(0, idx[0] - pad_head)
    end = min(len(audio), idx[-1] + 1 + pad_tail)
    return audio[start:end], start / SAMPLE_RATE


async def _synth_edge_segment(seg: SegmentSpec, out_mp3: Path) -> List[dict]:
    import edge_tts

    comm = edge_tts.Communicate(
        seg.text,
        seg.voice,
        rate=seg.rate,
        pitch=seg.pitch,
        boundary="WordBoundary",
    )
    words: List[dict] = []
    audio_bytes = bytearray()
    async for chunk in comm.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_bytes.extend(chunk["data"])
        elif ctype == "WordBoundary":
            start = chunk["offset"] / 1e7
            end = (chunk["offset"] + chunk["duration"]) / 1e7
            words.append({"word": chunk["text"], "start": start, "end": end})
    out_mp3.write_bytes(bytes(audio_bytes))
    return words


def _synth_sapi_segment(seg: SegmentSpec, out_wav: Path) -> List[dict]:
    """Offline fallback using Windows System.Speech via PowerShell."""
    escaped_wav = str(out_wav).replace("'", "''")
    escaped_text = seg.text.replace("'", "''")
    ps_script = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$s.Rate = 3; "
        f"$s.SetOutputToWaveFile('{escaped_wav}'); "
        f"$s.Speak('{escaped_text}'); "
        "$s.Dispose();"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps_script], check=True)
    audio = _ffmpeg_decode_stereo_48k(out_wav)
    trimmed, _ = _trim_silence(audio)
    dur = len(trimmed) / SAMPLE_RATE
    tokens = [t for t in seg.text.split() if t]
    weights = [max(1, len(re.sub(r"[^A-Za-z0-9]", "", t))) for t in tokens]
    total_w = float(sum(weights))
    words: List[dict] = []
    cur = 0.0
    for tok, w in zip(tokens, weights):
        wdur = dur * (w / total_w)
        words.append({"word": tok, "start": cur, "end": cur + wdur})
        cur += wdur
    return words


def _clean_word_tokens(
    raw_words: List[dict],
    text: str,
    abrupt_word: Optional[str],
    is_last_segment: bool,
) -> List[dict]:
    cleaned: List[dict] = []
    for item in raw_words:
        w = item["word"].strip()
        if not w:
            continue
        cleaned.append(
            {
                "word": w,
                "start": float(item["start"]),
                "end": max(float(item["start"]) + 0.04, float(item["end"])),
            }
        )
    if (
        is_last_segment
        and abrupt_word
        and cleaned
        and text.strip().lower().endswith(abrupt_word.lower())
        and not cleaned[-1]["word"].endswith("\u2014")
    ):
        cleaned[-1]["word"] = f"{cleaned[-1]['word']}\u2014"
    return cleaned


def _resample_stretch(audio: np.ndarray, target_sec: float) -> np.ndarray:
    """High-quality pitch-preserving time stretch via ffmpeg atempo."""
    cur_sec = len(audio) / SAMPLE_RATE
    tempo = cur_sec / max(target_sec, 0.1)
    with tempfile.TemporaryDirectory() as tmpdir:
        in_w = Path(tmpdir) / "in.wav"
        out_w = Path(tmpdir) / "out.wav"
        _write_wav(in_w, audio)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(in_w),
                "-filter:a",
                f"atempo={tempo:.5f}",
                "-ar",
                str(SAMPLE_RATE),
                "-ac",
                "2",
                str(out_w),
            ],
            check=True,
        )
        return _ffmpeg_decode_stereo_48k(out_w)


async def synthesize_voice_and_words(story: EpisodeStory) -> Tuple[np.ndarray, List[dict], List[dict]]:
    """Synthesize all segments, assemble voice track, and return word & beat timings."""
    use_edge = True
    try:
        import edge_tts  # noqa: F401
    except ImportError:
        use_edge = False

    seg_audios: List[Tuple[SegmentSpec, np.ndarray, List[dict]]] = []
    n_segs = len(story.segments)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        for idx, seg in enumerate(story.segments):
            mp3_path = tmp / f"{idx:02d}_{seg.id}.mp3"
            wav_path = tmp / f"{idx:02d}_{seg.id}.wav"
            if use_edge:
                try:
                    raw_words = await _synth_edge_segment(seg, mp3_path)
                    audio = _ffmpeg_decode_stereo_48k(mp3_path)
                except Exception as exc:
                    print(f"[warn] edge-tts failed on {seg.id} ({exc}); falling back to SAPI")
                    use_edge = False
                    raw_words = _synth_sapi_segment(seg, wav_path)
                    audio = _ffmpeg_decode_stereo_48k(wav_path)
            else:
                raw_words = _synth_sapi_segment(seg, wav_path)
                audio = _ffmpeg_decode_stereo_48k(wav_path)

            trimmed, lead_trim = _trim_silence(audio)
            tokens = _clean_word_tokens(
                raw_words,
                seg.text,
                story.abrupt_ending_word,
                is_last_segment=(idx == n_segs - 1),
            )
            shifted_words = [
                {
                    "word": w["word"],
                    "start": max(0.0, w["start"] - lead_trim),
                    "end": max(max(0.0, w["start"] - lead_trim) + 0.04, w["end"] - lead_trim),
                }
                for w in tokens
            ]

            rms = float(np.sqrt(np.mean(trimmed**2)) + 1e-8)
            trimmed = np.clip(trimmed * (0.14 / rms), -0.95, 0.95)
            seg_audios.append((seg, trimmed, shifted_words))

    total_natural = sum(s.gap_before + len(a) / SAMPLE_RATE for s, a, _ in seg_audios)
    print(f"[voice] natural assembled duration = {total_natural:.2f}s")

    target_dur = story.target_duration_sec
    max_voice_end = target_dur - 0.30
    speech_total = sum(len(a) / SAMPLE_RATE for _, a, _ in seg_audios)
    gaps_total = sum(s.gap_before for s, _, _ in seg_audios)
    gap_scale = 1.0
    if total_natural > max_voice_end and gaps_total > 1e-6:
        available_for_gaps = max(0.7, max_voice_end - speech_total)
        gap_scale = min(1.0, available_for_gaps / gaps_total)

    voice_buf = np.zeros((story.target_samples, 2), dtype=np.float32)
    all_words: List[dict] = []
    beat_ranges: Dict[str, Tuple[float, float]] = {}

    cur_sec = 0.0
    for seg, audio, seg_words in seg_audios:
        cur_sec += seg.gap_before * gap_scale
        seg_start_sec = cur_sec
        seg_dur = len(audio) / SAMPLE_RATE

        if cur_sec + seg_dur > target_dur - 0.18:
            needed_dur = (target_dur - 0.20) - cur_sec
            stretch = seg_dur / max(needed_dur, 1.0)
            if stretch <= 1.15:
                audio = _resample_stretch(audio, needed_dur)
                for w in seg_words:
                    w["start"] /= stretch
                    w["end"] /= stretch
                seg_dur = len(audio) / SAMPLE_RATE

        start_sample = int(round(cur_sec * SAMPLE_RATE))
        end_sample = min(story.target_samples, start_sample + len(audio))
        copy_len = end_sample - start_sample
        if copy_len > 0:
            voice_buf[start_sample:end_sample] += audio[:copy_len]

        for w in seg_words:
            ws = round(cur_sec + w["start"], 4)
            we = round(min(target_dur - 0.05, cur_sec + w["end"]), 4)
            if ws < target_dur - 0.08:
                all_words.append({"word": w["word"], "start": ws, "end": max(ws + 0.04, we)})

        seg_end_sec = cur_sec + seg_dur
        if seg.beat not in beat_ranges:
            beat_ranges[seg.beat] = (seg_start_sec, seg_end_sec)
        else:
            prev_s, _ = beat_ranges[seg.beat]
            beat_ranges[seg.beat] = (prev_s, seg_end_sec)

        cur_sec = seg_end_sec

    cutoff_sample = min(story.target_samples, int(round(cur_sec * SAMPLE_RATE)))
    fade_len = min(int(0.015 * SAMPLE_RATE), cutoff_sample)
    if fade_len > 0:
        voice_buf[cutoff_sample - fade_len : cutoff_sample] *= np.linspace(1.0, 0.0, fade_len)[:, None]

    beats_out = [
        {"beat": b, "start": round(s, 3), "end": round(e, 3)}
        for b, (s, e) in beat_ranges.items()
    ]
    print(f"[voice] final spoken end = {cur_sec:.2f}s | words = {len(all_words)} | wps = {len(all_words)/max(cur_sec, 0.1):.2f}")
    return voice_buf, all_words, beats_out


# ---------------------------------------------------------------------------
# Procedural DSP SFX & Music Synthesis (48kHz stereo)
# ---------------------------------------------------------------------------

def _butter_band(audio: np.ndarray, low: float, high: float, btype: str = "band") -> np.ndarray:
    nyq = SAMPLE_RATE * 0.5
    if btype == "low":
        sos = signal.butter(4, min(0.98, high / nyq), btype="low", output="sos")
    elif btype == "high":
        sos = signal.butter(4, max(0.002, low / nyq), btype="high", output="sos")
    else:
        sos = signal.butter(
            4,
            [max(0.002, low / nyq), min(0.98, high / nyq)],
            btype="band",
            output="sos",
        )
    return signal.sosfilt(sos, audio).astype(np.float32)


def _place_mono(buf: np.ndarray, mono: np.ndarray, start_sec: float, gain: float = 1.0, pan: float = 0.0) -> None:
    """Place a mono SFX clip onto stereo buf with equal-power pan (-1..+1)."""
    s = int(round(start_sec * SAMPLE_RATE))
    if s >= len(buf) or s + len(mono) <= 0:
        return
    src_start = max(0, -s)
    dst_start = max(0, s)
    length = min(len(mono) - src_start, len(buf) - dst_start)
    if length <= 0:
        return
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * math.pi * 0.25
    l_g = math.cos(angle) * gain
    r_g = math.sin(angle) * gain
    chunk = mono[src_start : src_start + length]
    buf[dst_start : dst_start + length, 0] += chunk * l_g
    buf[dst_start : dst_start + length, 1] += chunk * r_g


def sfx_beep(freq: float = 440.0, dur: float = 0.14) -> np.ndarray:
    t = np.linspace(0, dur, int(dur * SAMPLE_RATE), endpoint=False)
    env = np.exp(-t * 14.0) * np.minimum(1.0, t / 0.005)
    sig = 0.65 * np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(4 * np.pi * freq * t)
    return (sig * env).astype(np.float32)


def sfx_engine_rev(dur: float = 1.6, f_start: float = 75.0, f_end: float = 210.0) -> np.ndarray:
    t = np.linspace(0, dur, int(dur * SAMPLE_RATE), endpoint=False)
    phase_f = np.linspace(f_start, f_end, len(t))
    env = np.sin(np.pi * (t / dur)) ** 0.7
    phase = 2 * np.pi * np.cumsum(phase_f) / SAMPLE_RATE
    saw = 0.5 * signal.sawtooth(phase) + 0.35 * np.sin(2 * phase) + 0.2 * np.sin(0.5 * phase)
    return (_butter_band(saw, 80.0, 1600.0, "band") * env * 0.55).astype(np.float32)


def sfx_tractor_chug(dur: float = 2.8, rate_hz: float = 9.5) -> np.ndarray:
    t = np.linspace(0, dur, int(dur * SAMPLE_RATE), endpoint=False)
    pulse = np.maximum(0.0, np.sin(2 * np.pi * rate_hz * t)) ** 2.2
    thump = np.sin(2 * np.pi * 58.0 * t + 1.5 * np.sin(2 * np.pi * rate_hz * t))
    env = np.minimum(1.0, t / 0.12) * np.minimum(1.0, (dur - t) / 0.15)
    raw = _butter_band(thump * (0.4 + 0.6 * pulse), 40.0, 520.0, "band")
    return (raw * env * 0.6).astype(np.float32)


def sfx_wrench_ratchet(clicks: int = 4) -> np.ndarray:
    dur = max(0.25, 0.11 * clicks + 0.11)
    out = np.zeros(int(dur * SAMPLE_RATE), dtype=np.float32)
    rng = np.random.default_rng(101)
    for i in range(clicks):
        pos = int((0.04 + i * 0.11) * SAMPLE_RATE)
        cl = int(0.045 * SAMPLE_RATE)
        tt = np.linspace(0, 0.045, cl, endpoint=False)
        ping = (np.sin(2 * np.pi * (2100 + i * 160) * tt) * 0.5 + rng.normal(0, 0.35, cl)) * np.exp(-tt * 75.0)
        out[pos : pos + cl] += _butter_band(ping, 900.0, 6500.0, "band")
    return out


def sfx_whoosh(dur: float = 0.55, center_hi: float = 2400.0, center_lo: float = 240.0) -> np.ndarray:
    rng = np.random.default_rng(202)
    n = int(dur * SAMPLE_RATE)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.normal(0, 1.0, n).astype(np.float32)
    env = np.sin(np.pi * t / dur) ** 1.4
    lo = _butter_band(noise, 140.0, center_lo * 2.2, "band")
    hi = _butter_band(noise, 700.0, center_hi, "band")
    blend = t / dur
    return ((hi * (1.0 - blend * 0.75) + lo * (0.3 + blend * 0.7)) * env * 0.42).astype(np.float32)


def sfx_banana_slip(dur: float = 0.45) -> np.ndarray:
    t = np.linspace(0, dur, int(dur * SAMPLE_RATE), endpoint=False)
    freq = 920.0 * np.exp(-t * 2.5) + 260.0 + 180.0 * np.sin(2 * np.pi * 16 * t)
    phase = 2 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    env = np.minimum(1.0, t / 0.015) * np.exp(-t * 4.5)
    return (np.sin(phase) * env * 0.5).astype(np.float32)


def sfx_cone_hits(count: int = 3) -> np.ndarray:
    dur = max(0.25, 0.11 * count + 0.17)
    out = np.zeros(int(dur * SAMPLE_RATE), dtype=np.float32)
    rng = np.random.default_rng(303)
    for i in range(count):
        pos = int((0.02 + i * 0.11) * SAMPLE_RATE)
        cl = int(0.09 * SAMPLE_RATE)
        tt = np.linspace(0, 0.09, cl, endpoint=False)
        f = 220.0 - i * 18.0
        thud = (np.sin(2 * np.pi * f * np.exp(-tt * 8.0) * tt) * 0.75 + rng.normal(0, 0.25, cl) * np.exp(-tt * 40.0)) * np.exp(-tt * 24.0)
        out[pos : pos + cl] += thud
    return out


def sfx_boing_launch(dur: float = 0.65) -> np.ndarray:
    t = np.linspace(0, dur, int(dur * SAMPLE_RATE), endpoint=False)
    freq = 160.0 + 480.0 * (1.0 - np.exp(-t * 5.0)) + 40.0 * np.sin(2 * np.pi * 22 * t)
    phase = 2 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    env = np.minimum(1.0, t / 0.01) * np.exp(-t * 3.8)
    return ((0.7 * np.sin(phase) + 0.3 * np.sin(2 * phase)) * env * 0.55).astype(np.float32)


def sfx_riser(dur: float = 2.6) -> np.ndarray:
    rng = np.random.default_rng(404)
    n = int(dur * SAMPLE_RATE)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = 180.0 * (2.0 ** (2.4 * (t / dur)))
    phase = 2 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    tone = 0.45 * signal.sawtooth(phase) + 0.25 * _butter_band(rng.normal(0, 1, n).astype(np.float32), 600, 4500)
    env = (t / dur) ** 1.7
    fade = np.ones(n, dtype=np.float32)
    tail = min(n, int(0.025 * SAMPLE_RATE))
    fade[-tail:] = np.linspace(1.0, 0.0, tail)
    return (_butter_band(tone, 150, 5000) * env * fade * 0.45).astype(np.float32)


def sfx_tire_screech(dur: float = 0.85) -> np.ndarray:
    rng = np.random.default_rng(505)
    n = int(dur * SAMPLE_RATE)
    t = np.linspace(0, dur, n, endpoint=False)
    fm = 1350.0 + 210.0 * np.sin(2 * np.pi * 11 * t) + 120.0 * rng.normal(0, 1, n)
    phase = 2 * np.pi * np.cumsum(fm) / SAMPLE_RATE
    squeal = 0.55 * np.sin(phase) + 0.3 * np.sin(1.49 * phase) + 0.2 * np.sin(2.03 * phase)
    squeal = _butter_band(squeal.astype(np.float32), 900.0, 3800.0)
    env = np.minimum(1.0, t / 0.03) * np.exp(-t * 2.1)
    return (squeal * env * 0.45).astype(np.float32)


def sfx_crash_debris(dur: float = 1.8) -> np.ndarray:
    rng = np.random.default_rng(606)
    n = int(dur * SAMPLE_RATE)
    t = np.linspace(0, dur, n, endpoint=False)
    boom = np.sin(2 * np.pi * (95.0 * np.exp(-t * 6.0) + 32.0) * t) * np.exp(-t * 6.5)
    crunch = _butter_band(rng.normal(0, 1, n).astype(np.float32), 180.0, 4800.0) * np.exp(-t * 5.0)
    out = (boom * 0.85 + crunch * 0.65).astype(np.float32)
    for k in range(9):
        offset = int((0.12 + k * 0.14 + rng.uniform(0, 0.05)) * SAMPLE_RATE)
        cl = int(0.11 * SAMPLE_RATE)
        if offset + cl >= n:
            continue
        tt = np.linspace(0, 0.11, cl, endpoint=False)
        f1 = rng.uniform(420, 1450)
        clang = (np.sin(2 * np.pi * f1 * tt) + 0.5 * np.sin(2 * np.pi * f1 * 1.63 * tt)) * np.exp(-tt * 28.0)
        out[offset : offset + cl] += clang * (0.35 * (0.88**k))
    return np.clip(out * 0.75, -0.95, 0.95)


def sfx_crowd_cheer_fanfare(dur: float = 3.2) -> np.ndarray:
    rng = np.random.default_rng(707)
    n = int(dur * SAMPLE_RATE)
    t = np.linspace(0, dur, n, endpoint=False)
    crowd_raw = rng.normal(0, 1.0, n).astype(np.float32)
    crowd = _butter_band(crowd_raw, 350.0, 2900.0)
    crowd_env = np.minimum(1.0, t / 0.35) * np.minimum(1.0, (dur - t) / 0.6)
    notes = [(0.0, 523.25, 0.18), (0.14, 659.25, 0.18), (0.28, 783.99, 0.22), (0.44, 1046.50, 0.85)]
    fanfare = np.zeros(n, dtype=np.float32)
    for st, freq, ndur in notes:
        s0 = int(st * SAMPLE_RATE)
        nl = min(n - s0, int(ndur * SAMPLE_RATE))
        if nl <= 0:
            continue
        tt = np.linspace(0, nl / SAMPLE_RATE, nl, endpoint=False)
        tone = 0.55 * np.sin(2 * np.pi * freq * tt) + 0.25 * np.sin(4 * np.pi * freq * tt) + 0.12 * np.sin(6 * np.pi * freq * tt)
        env = np.minimum(1.0, tt / 0.012) * np.exp(-tt * 3.2)
        fanfare[s0 : s0 + nl] += tone * env * 0.4
    return (crowd * crowd_env * 0.30 + fanfare * 0.75).astype(np.float32)


def find_word_time(words: List[dict], target: str, after: float = 0.0) -> Optional[float]:
    t_low = re.sub(r"[^a-z0-9]", "", target.lower())
    for w in words:
        clean = re.sub(r"[^a-z0-9]", "", w["word"].lower())
        if w["start"] >= after and clean == t_low:
            return w["start"]
    return None


def _resolve_cue_start(cue: Dict[str, Any], words: List[dict], beats_by_name: Dict[str, dict]) -> Optional[float]:
    if "atSec" in cue:
        return float(cue["atSec"])
    if "word" in cue:
        wt = find_word_time(words, str(cue["word"]), float(cue.get("afterSec", 0.0)))
        if wt is None:
            return None
        return max(0.0, wt + float(cue.get("offsetSec", 0.0)))
    if "beat" in cue and cue["beat"] in beats_by_name:
        return max(0.0, float(beats_by_name[cue["beat"]]["start"]) + float(cue.get("offsetSec", 0.0)))
    return None


def build_sfx_track(story: EpisodeStory, words: List[dict], beats: List[dict]) -> np.ndarray:
    buf = np.zeros((story.target_samples, 2), dtype=np.float32)
    beats_by_name = {b["beat"]: b for b in beats}

    generators = {
        "beep": lambda c, _t: sfx_beep(float(c.get("freq", 440.0)), float(c.get("dur", 0.14))),
        "engine_rev": lambda c, _t: sfx_engine_rev(float(c.get("dur", 1.4)), float(c.get("fStart", 90.0)), float(c.get("fEnd", 240.0))),
        "tractor_chug": lambda c, _t: sfx_tractor_chug(float(c.get("dur", 2.4)), float(c.get("rateHz", 9.5))),
        "wrench_ratchet": lambda c, _t: sfx_wrench_ratchet(int(c.get("clicks", 4))),
        "whoosh": lambda c, _t: sfx_whoosh(float(c.get("dur", 0.55))),
        "banana_slip": lambda c, _t: sfx_banana_slip(float(c.get("dur", 0.42))),
        "cone_hits": lambda c, _t: sfx_cone_hits(int(c.get("count", 3))),
        "boing_launch": lambda c, _t: sfx_boing_launch(float(c.get("dur", 0.60))),
        "tire_screech": lambda c, _t: sfx_tire_screech(float(c.get("dur", 0.80))),
        "crash_debris": lambda c, _t: sfx_crash_debris(float(c.get("dur", 1.65))),
        "crowd_cheer_fanfare": lambda c, _t: sfx_crowd_cheer_fanfare(float(c.get("dur", 3.0))),
        "riser": lambda c, _t: sfx_riser(float(c.get("dur", 2.4))),
    }

    for cue in story.sfx_cues:
        t0 = _resolve_cue_start(cue, words, beats_by_name)
        if t0 is None:
            continue
        ctype = str(cue.get("type", ""))
        if ctype == "riser_until_beat":
            until_beat = str(cue.get("untilBeat", "pivot"))
            t_end = beats_by_name.get(until_beat, {}).get("start", t0 + 2.4)
            dur = max(0.8, float(t_end) - float(cue.get("stopBeforeSec", 0.30)) - t0)
            clip = sfx_riser(dur)
        elif ctype in generators:
            clip = generators[ctype](cue, t0)
        else:
            print(f"[warn] unknown sfxCue type '{ctype}', skipping")
            continue

        _place_mono(buf, clip, t0, gain=float(cue.get("gain", 0.5)), pan=float(cue.get("pan", 0.0)))

    return buf


def build_music_bed(story: EpisodeStory, t_pivot: float, t_payoff: float) -> np.ndarray:
    """Synthesize an upbeat quirky music bed with optional dramatic silence drop."""
    rng = np.random.default_rng(808)
    eighth = 60.0 / story.bpm / 2.0
    total_steps = int(story.target_duration_sec / eighth) + 2
    buf = np.zeros((story.target_samples, 2), dtype=np.float32)

    bass_prog = [48, 48, 55, 55, 46, 46, 53, 53]
    arp_pattern = [
        [72, 76, 79, 76, 84, 79, 76, 72],
        [71, 74, 79, 74, 83, 79, 74, 71],
        [70, 74, 77, 74, 82, 77, 74, 70],
        [69, 72, 77, 72, 81, 77, 72, 69],
    ]

    def midi_to_hz(m: int) -> float:
        return 440.0 * (2.0 ** ((m - 69) / 12.0))

    drop_window = (t_pivot - story.silence_drop_sec, t_pivot) if story.silence_drop_before_beat else None

    for step in range(total_steps):
        t0 = step * eighth
        if t0 >= story.target_duration_sec:
            break
        if drop_window and drop_window[0] <= t0 < drop_window[1]:
            continue

        bar = (step // 8) % 4
        beat_in_bar = step % 8
        in_pivot = t_pivot <= t0 < t_payoff

        if beat_in_bar in (0, 2, 4, 6, 7):
            root_midi = bass_prog[bar * 2 + (beat_in_bar // 4)]
            freq = midi_to_hz(root_midi)
            tt = np.linspace(0, 0.19, int(0.19 * SAMPLE_RATE), endpoint=False)
            bass = (0.7 * np.sin(2 * np.pi * freq * tt) + 0.3 * np.sin(4 * np.pi * freq * tt)) * np.exp(-tt * 14.0)
            _place_mono(buf, bass.astype(np.float32), t0, gain=0.22 if not in_pivot else 0.16, pan=-0.05)

        if not in_pivot or beat_in_bar % 2 == 0:
            freq = midi_to_hz(arp_pattern[bar][beat_in_bar])
            tt = np.linspace(0, 0.16, int(0.16 * SAMPLE_RATE), endpoint=False)
            pluck = (0.75 * np.sin(2 * np.pi * freq * tt) + 0.20 * np.sin(6 * np.pi * freq * tt)) * np.exp(-tt * 20.0)
            _place_mono(buf, pluck.astype(np.float32), t0, gain=0.14 if not in_pivot else 0.08, pan=-0.25 if beat_in_bar % 2 == 0 else 0.25)

        if not in_pivot:
            if beat_in_bar in (0, 4):
                kl = int(0.08 * SAMPLE_RATE)
                tt = np.linspace(0, 0.08, kl, endpoint=False)
                kick = np.sin(2 * np.pi * (120 * np.exp(-tt * 35) + 48) * tt) * np.exp(-tt * 22)
                _place_mono(buf, kick.astype(np.float32), t0, gain=0.24, pan=0.0)
            elif beat_in_bar in (2, 6):
                sl = int(0.06 * SAMPLE_RATE)
                tt = np.linspace(0, 0.06, sl, endpoint=False)
                snare = _butter_band(rng.normal(0, 1, sl).astype(np.float32), 1400, 6500) * np.exp(-tt * 42)
                _place_mono(buf, snare, t0, gain=0.10, pan=0.08)

    p_start = int(t_pivot * SAMPLE_RATE)
    p_end = story.target_samples
    if p_end > p_start:
        tt = np.linspace(0, (p_end - p_start) / SAMPLE_RATE, p_end - p_start, endpoint=False)
        chord = (
            np.sin(2 * np.pi * midi_to_hz(60) * tt)
            + np.sin(2 * np.pi * midi_to_hz(64) * tt)
            + np.sin(2 * np.pi * midi_to_hz(67) * tt)
        ) * 0.06
        fade_in = np.minimum(1.0, tt / 0.25)
        pad_stereo = np.stack([chord * fade_in, chord * fade_in], axis=1).astype(np.float32)
        buf[p_start:p_end] += pad_stereo

    tail = min(len(buf), int(0.010 * SAMPLE_RATE))
    buf[-tail:] *= np.linspace(1.0, 0.0, tail)[:, None]
    return buf


def compute_ducking_gain(voice: np.ndarray) -> np.ndarray:
    """Envelope follower: 80ms attack, 180ms release, -14 dB (0.20x) under voice."""
    mono = np.max(np.abs(voice), axis=1)
    hop = SAMPLE_RATE // 200
    n_ctrl = len(mono) // hop
    env_ctrl = np.max(mono[: n_ctrl * hop].reshape(n_ctrl, hop), axis=1)

    att_alpha = 1.0 - math.exp(-1.0 / (0.080 * 200))
    rel_alpha = 1.0 - math.exp(-1.0 / (0.180 * 200))
    smoothed = np.zeros_like(env_ctrl)
    cur = 0.0
    for i, val in enumerate(env_ctrl):
        alpha = att_alpha if val > cur else rel_alpha
        cur = cur + alpha * (val - cur)
        smoothed[i] = cur

    activity = np.clip((smoothed - 0.015) / 0.045, 0.0, 1.0)
    gain_ctrl = 1.0 - activity * (1.0 - 0.20)
    gain_full = np.interp(np.arange(len(mono)), np.arange(n_ctrl) * hop, gain_ctrl).astype(np.float32)
    return gain_full[:, None]


def _write_wav(path: Path, stereo: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(stereo, -0.99, 0.99)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())


async def generate_episode_audio(slug: str, dry_run: bool = False, sync_legacy_public: bool = False) -> None:
    story = load_episode_story(slug)
    out_dir = ROOT_DIR / "public" / "episodes" / story.slug / "audio"
    voice_wav = out_dir / "voice.wav"
    mix_wav = out_dir / "mix.wav"
    words_json = out_dir / "words.json"

    if dry_run:
        word_count = sum(len(s.text.split()) for s in story.segments)
        print(f"[dry-run] episode={story.slug} title={story.title!r}")
        print(f"[dry-run] target={story.target_duration_sec:.2f}s bpm={story.bpm} segments={len(story.segments)} ~words={word_count} sfxCues={len(story.sfx_cues)}")
        print(f"[dry-run] output dir: {out_dir}")
        return

    out_dir.mkdir(parents=True, exist_ok=True)
    voice, words, beats = await synthesize_voice_and_words(story)
    _write_wav(voice_wav, voice)

    t_pivot = next((b["start"] for b in beats if b["beat"] == (story.silence_drop_before_beat or "pivot")), story.target_duration_sec * 0.67)
    t_payoff = next((b["start"] for b in beats if b["beat"] == "payoff"), story.target_duration_sec * 0.80)

    sfx = build_sfx_track(story, words, beats)
    music = build_music_bed(story, t_pivot, t_payoff)
    duck = compute_ducking_gain(voice)

    mix = np.tanh((voice * 0.95 + music * duck * 0.65 + sfx * 0.52) * 1.15) * 0.92
    _write_wav(mix_wav, mix)

    words_payload = {
        "words": words,
        "totalDuration": story.target_duration_sec,
        "beats": beats,
    }
    words_json.write_text(json.dumps(words_payload, indent=2), encoding="utf-8")

    if sync_legacy_public:
        legacy_dir = ROOT_DIR / "public" / "audio"
        legacy_dir.mkdir(parents=True, exist_ok=True)
        for fname in ("voice.wav", "mix.wav", "words.json"):
            shutil.copy2(out_dir / fname, legacy_dir / fname)

    print("\n=== Beat Timestamps ===")
    for b in beats:
        print(f"  {b['beat']:12s}: {b['start']:6.3f}s -> {b['end']:6.3f}s")
    print(f"Wrote {voice_wav}, {mix_wav} ({story.target_duration_sec:.2f}s), {words_json} ({len(words)} words)")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate voiceover, words.json, SFX, and ducked mix.wav for a Race Short episode.")
    parser.add_argument(
        "--episode",
        default="tractor-vs-hypercar",
        help="Episode slug under episodes/<slug>/story.json (default: tractor-vs-hypercar)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate episode story.json and print planned output paths without synthesizing audio.",
    )
    parser.add_argument(
        "--sync-legacy-public",
        action="store_true",
        help="Also copy generated files to public/audio/ (off by default to leave Episode 1 untouched).",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    asyncio.run(generate_episode_audio(args.episode, dry_run=args.dry_run, sync_legacy_public=args.sync_legacy_public))
