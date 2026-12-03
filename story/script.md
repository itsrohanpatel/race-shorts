# Story Script: "The Tractor That Beat a Hypercar" (60s Short)

- **Format:** 9:16 Vertical Short (`1080x1920` @ `30fps`, `1800` frames / `60.0s`)
- **Structure:** `@RicksClips3000` 6-Beat Formula (~224 words, ~3.85–3.95 words/sec)
- **Hero (Underdog):** Calm eccentric mechanic driving `models/car-kit/Models/GLB format/tractor.glb` (with oversized `wheel-tractor-back.glb` / `wheel-tractor-front.glb` treads)
- **Antagonist (Mocker):** Arrogant defending champion driving `models/car-kit/Models/GLB format/race-future.glb`
- **Pack Racers:** `models/racing-kit/Models/GLTF format/raceCarRed.glb`, `raceCarGreen.glb`, `raceCarOrange.glb`, `models/car-kit/Models/GLB format/race.glb`
- **Track & Chaos Props:** Hybrid Grand Prix start grid + pit lane + grandstands (`racing-kit`) feeding into a giant 50-ft toy stunt loop & ramp (`toy-car-kit`: `track-striped-narrow-looping.glb`, `item-banana.glb`, `item-cone.glb`, `roadRamp.glb`, `gate-finish.glb`) and flying car wreckage (`car-kit`: `debris-bumper.glb`, `debris-door.glb`, `debris-tire.glb`, `debris-spoiler-a.glb`).

---

## Exact Measured Audio & Beat Timestamps (`public/audio/words.json`, `public/audio/mix.wav` = `60.000s`, 48kHz stereo, 221 words)

| Beat | Window | Key Visual/Audio Cue Timestamps |
| :--- | :--- | :--- |
| `hook` | `0.180s – 2.967s` | `"tractor"` @ `2.53s` |
| `setup` | `3.167s – 13.186s` | `"supercars"` @ `3.97s`, `"loop"` @ `12.92s` |
| `mocker` | `13.406s – 23.639s` | `"laughed"` @ `16.02s`, Rival quote `"Hey..."` `16.51s – 18.42s`, `"wrench"` @ `21.39s` |
| `escalation` | `23.859s – 38.855s` | `"Lights"` @ `23.86s`, `"vanished"` @ `25.34s`, `"banana"` @ `30.02s`, `"cones"` @ `31.47s`, `"ramp"` @ `33.15s`, `"nitro"` @ `35.11s`, `"loop"` @ `36.84s`, Rival quote `"Watch and learn, Grandpa!"` `37.41s – 38.83s` |
| `pivot` | `39.195s – 47.134s` | `"You see,"` @ `39.20s` (0.34s silence drop before!), `"friction"` @ `45.94s` |
| `payoff` | `47.394s – 59.263s` | `"raining"` @ `49.81s`, `"chugging"` @ `55.06s`, `"finish"` @ `56.29s`, `"dangled"` @ `57.31s`, `"how—"` @ `58.95s–59.23s` |

## Beat-by-Beat Script & Visual Cues

### Beat 1 — Hook (`0.0s – 3.0s`)
> **Narrator (Brisk US Male):**
> He showed up to a million-dollar Grand Prix in a tiny farm tractor.

- **Visuals:** Wide low-angle hero push-in on the starting grid; gleaming supercars flank the tiny red tractor. Countdown lights flash.
- **Audio Cue:** `0.05s` crisp race-beep + engine idle contrast (V10 purr vs. tractor putt-putt).

---

### Beat 2 — Setup (`3.0s – 12.2s`)
> **Narrator:**
> Twenty carbon-fiber supercars sat revving on the starting grid, engineered for two hundred miles an hour. And tucked dead last sat a quiet mechanic in forty horsepower of stubborn steel, staring up at a fifty-foot stunt loop.

- **Visuals:** Smootherstep glide across pit garages, grandstands, and the pack (`raceCarRed`, `raceCarGreen`, `raceCarOrange`, `race`), landing on the calm Underdog mechanic beside his tractor looking up at the towering vertical `track-striped-narrow-looping.glb`.
- **Audio Cue:** Rising pack engine rev + camera glide whoosh.

---

### Beat 3 — The Mocker (`12.2s – 20.5s`)
> **Narrator:**
> The defending champion leaned out of his futuristic hypercar and laughed.
>
> **Rival (Cocky, smug):**
> "Hey buddy, the cornfield is three miles back!"
>
> **Narrator:**
> The mechanic didn't blink. He just cranked his wrench and bolted giant grooved treads onto every wheel.

- **Visuals:** Tight close-up on the smug Rival (`laughing` -> `smug`) beside `race-future.glb`, cutting to deadpan Underdog (`calm` -> `determined`) wrenching oversized tractor treads onto his axles.
- **Audio Cue:** Rival scoff/rev + mechanical wrench ratchet clanks.

---

### Beat 4 — 3x Escalation (`20.5s – 40.0s`)

- **Escalation 1 (`20.5s – 26.2s`):**
> **Narrator:**
> Lights went green, and the hypercar vanished in a blur, leaving the tractor coughing in purple tire smoke.
  - **Visuals:** Overhead lights turn green (`countdownStage = 4`); hypercar rockets off in a blur while the tractor chugs through purple exhaust clouds.
  - **Audio Cue:** Green-light chime + high-RPM turbo launch + flyby whoosh.

- **Escalation 2 (`26.2s – 33.2s`):**
> **Narrator:**
> On lap one, the champion clipped a stray banana peel, smashed four orange cones, and caught crazy air off the timber ramp.
  - **Visuals:** Hypercar clips `item-banana.glb` (`spinOut`), scatters `cone.glb` / `item-cone.glb`, and launches airborne off the ramp (`airborneY` spike + camera shake).
  - **Audio Cue:** Cartoon banana slip whistle + cone impacts + springy ramp launch.

- **Escalation 3 (`33.2s – 40.0s`):**
> **Narrator:**
> Still grinning, he hit ninety percent nitro and rocketed straight up the striped toy loop, yelling,
>
> **Rival:**
> "Watch and learn, Grandpa!"
  - **Visuals:** Hypercar stabilizes, blasts purple/blue nitro up `track-striped-narrow-looping.glb` as camera tilts up with a 5-degree roll.
  - **Audio Cue:** Ascending turbine nitro riser -> **0.30s dramatic silence drop** right before Beat 5.

---

### Beat 5 — `"You see,"` Physics Pivot (`40.0s – 48.0s`)
> **Narrator:**
> You see, swinging a heavy bucket on a string only works when the ride stays smooth. The moment slick racing tires hit one ridge upside down, they lose friction and drop like bricks.

- **Visuals:** Lighting shifts to **Golden/Cinematic** (`goldenMix: 0 -> 1`, warm backlit sun `#ffd08a`, cool navy-violet shadows `#444380`). Slow-motion orbital shot at the loop apex showing smooth slick tires skidding off a track seam.
- **Audio Cue:** Deep bass drop on `"You see,"` + sharp tire screech at `"lose friction"`.

---

### Beat 6 — Visual Payoff & Abrupt Loop Cutoff (`48.0s – 59.8s`)
> **Narrator:**
> At the loop's peak, the hypercar's slicks lost downforce, raining bumpers and doors across the asphalt. Meanwhile, the tractor's chunky treads bit into every wooden stripe, chugging smoothly under the checkered finish gate while the champion dangled upside down, asking himself how—

- **Visuals:** Hypercar crashes down in slow-to-real-time chaos (`debris-bumper.glb`, `debris-door.glb`, `debris-tire.glb`, `debris-spoiler-a.glb` flying), Rival cutout `panicked`/`shocked` dangling from loop rail; Underdog tractor (`celebrating`) grips the inverted loop cleanly, exits, and crosses `gate-finish.glb` + checkered flags as grandstands erupt. Abrupt cutoff on `"how—"` for seamless loop back to Beat 1 (`"He showed up..."`).
- **Audio Cue:** Heavy metallic crash & debris clatter -> triumphant tractor chug + crowd cheer + bright finish fanfare -> clean abrupt loop cutoff at `60.0s`.
