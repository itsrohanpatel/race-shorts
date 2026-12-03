import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DEFAULT_EPISODE = "tractor-vs-hypercar";
const ENTRY = "src/index.ts";
const COMP_ID = "RaceShort";

const args = process.argv.slice(2);
const isStills = args.includes("--stills");

function getArgValue(prefix, fallback = null) {
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const episodeSlug = getArgValue("--episode=", DEFAULT_EPISODE);
const concurrencyArg = getArgValue("--concurrency=", null);

const OUT_DIR = "out";
const STILLS_DIR =
  episodeSlug === DEFAULT_EPISODE
    ? "out/stills"
    : `out/stills-${episodeSlug}`;
const SILENT_VIDEO =
  episodeSlug === DEFAULT_EPISODE
    ? "out/video-silent.mp4"
    : `out/${episodeSlug}-silent.mp4`;
const FINAL_VIDEO =
  episodeSlug === DEFAULT_EPISODE
    ? "out/race-short-60s.mp4"
    : `out/${episodeSlug}.mp4`;

function resolveMixWav(slug) {
  const epMix = `public/episodes/${slug}/audio/mix.wav`;
  if (fs.existsSync(path.resolve(ROOT, epMix))) {
    return epMix;
  }
  const legacyMix = "public/audio/mix.wav";
  if (fs.existsSync(path.resolve(ROOT, legacyMix))) {
    return legacyMix;
  }
  return epMix;
}

function ensureDir(dir) {
  fs.mkdirSync(path.resolve(ROOT, dir), { recursive: true });
}

function runCommand(bin, cmdArgs, label, useShell = false) {
  console.log(`\n[render.mjs] ${label}`);
  console.log(`> ${bin} ${cmdArgs.join(" ")}`);
  execFileSync(bin, cmdArgs, {
    cwd: ROOT,
    stdio: "inherit",
    shell: useShell,
  });
}

function getFramesArg() {
  const explicit = getArgValue("--frames=", null);
  if (explicit) {
    return explicit;
  }
  // 13 keyframes spanning Hook, Setup, Mocker, Wrench, Escalation (Smoke/Cones/Ramp/Loop),
  // "You see," Pivot, Debris Crash, Tractor-on-Loop, Finish Gate, and Upside-Down Dangle
  return "30,180,495,645,840,900,1005,1125,1260,1495,1610,1685,1755";
}

function main() {
  ensureDir(OUT_DIR);
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  const useShell = process.platform === "win32";
  const propsFileAbs = path.resolve(ROOT, OUT_DIR, `props-${episodeSlug}.json`);
  fs.writeFileSync(propsFileAbs, JSON.stringify({ episodeSlug }), "utf8");
  const propsRel = `out/props-${episodeSlug}.json`;
  const extraConcurrency = concurrencyArg ? [`--concurrency=${concurrencyArg}`] : [];

  if (isStills) {
    const stillsAbs = path.resolve(ROOT, STILLS_DIR);
    fs.rmSync(stillsAbs, { recursive: true, force: true });
    ensureDir(STILLS_DIR);
    const frames = getFramesArg();
    runCommand(
      npxBin,
      [
        "remotion",
        "render",
        ENTRY,
        COMP_ID,
        STILLS_DIR,
        `--props=${propsRel}`,
        `--frames=${frames}`,
        "--image-format=png",
        "--gl=angle",
        "--overwrite",
        ...extraConcurrency,
      ],
      `Exporting verification stills for "${episodeSlug}" (${frames}) to ${STILLS_DIR}/`,
      useShell
    );
    console.log(`\n[render.mjs] Stills ready in ${stillsAbs}`);
    return;
  }

  runCommand(
    npxBin,
    [
      "remotion",
      "render",
      ENTRY,
      COMP_ID,
      SILENT_VIDEO,
      `--props=${propsRel}`,
      "--codec=h264",
      "--crf=16",
      "--gl=angle",
      "--overwrite",
      ...extraConcurrency,
    ],
    `Rendering "${episodeSlug}" via Remotion`,
    useShell
  );

  const mixWav = resolveMixWav(episodeSlug);
  if (!fs.existsSync(path.resolve(ROOT, mixWav))) {
    throw new Error(
      `Missing audio file: ${mixWav}. Cannot mux final video.`
    );
  }

  runCommand(
    "ffmpeg",
    [
      "-y",
      "-i",
      SILENT_VIDEO,
      "-i",
      mixWav,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-shortest",
      "-movflags",
      "+faststart",
      FINAL_VIDEO,
    ],
    `Muxing "${episodeSlug}" video with ${mixWav} via ffmpeg`,
    false
  );

  console.log(`\n[render.mjs] Final video ready: ${path.resolve(ROOT, FINAL_VIDEO)}`);
}

main();
