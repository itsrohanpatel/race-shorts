# Race Shorts Production Line

Reusable 9:16 (`1080x1920` @ `30fps`, `60s`) hybrid 2D-in-3D animated race Shorts pipeline built with **Remotion**, **Three.js / React Three Fiber**, **Canvas2D cartoon cutouts**, and **Python TTS + DSP audio**.

## Setup

1. Install Node dependencies:
   ```bash
   npm install
   ```

2. Extract the three Kenney CC0 3D asset packs into `public/models/`:
   - `kenney_car-kit.zip` -> `public/models/car-kit/`
   - `kenney_racing-kit.zip` -> `public/models/racing-kit/`
   - `kenney_toy-car-kit.zip` -> `public/models/toy-car-kit/`

3. Install Python audio dependencies (`edge-tts`, `numpy`, `scipy`) if generating voiceovers & SFX.

## Production-Line Commands

Generate episode narration, word timings, SFX, and stereo mix (`48kHz`):
```bash
python scripts/generate_audio.py --episode <slug>
# For Episode 1 initial setup (populates public/audio/ as well):
python scripts/generate_audio.py --episode tractor-vs-hypercar --sync-legacy-public
```

Export verification stills across key beats into `out/stills/`:
```bash
node scripts/render.mjs --episode=<slug> --stills
```

Render full 60s video (`1080x1920`, `30fps`, `1800` frames) and mux audio via `ffmpeg`:
```bash
node scripts/render.mjs --episode=<slug>
```

Verify output video resolution, fps, duration, loudness, and black frames:
```bash
python scripts/verify_video.py
```

## Project Structure

- `episodes/<slug>/story.json` — 6-beat narration, speaker settings, and SFX cue definitions
- `src/episodes/<slug>.ts` — declarative episode config, camera spline shots, vehicle curves, cast cues, and HUD state
- `src/scene/` — shared types, cel/golden-hour lighting & camera math, 3D race world (`world.ts`), 2D cutout cast (`cast.ts`, `expressions.ts`), and synced captions/HUD (`hud.tsx`)
- `scripts/generate_audio.py` — TTS (`edge-tts`) + Python DSP SFX & ducked music mixer
- `scripts/render.mjs` — Remotion render + `ffmpeg` mux CLI
- `scripts/verify_video.py` — `ffprobe` / `ffmpeg` QA & frame extractor
