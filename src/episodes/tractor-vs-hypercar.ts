import rawWordsJson from "../../public/audio/words.json";
import {
  clamp01,
  evaluateCameraShot,
  evaluateLighting,
  lerp,
  smootherstep,
} from "../scene/lighting";
import type {
  BeatWindow,
  CameraEval,
  CameraShot,
  CastCharacterState,
  CharacterId,
  HudState,
  RaceWorldHandle,
  SceneFrameContext,
  StoryBeatId,
  Vec3,
  VehicleCue,
  VehicleRole,
} from "../scene/types";
import type { EpisodeConfig } from "./types";

function smoothRange(t: number, start: number, end: number): number {
  return smootherstep((t - start) / Math.max(0.001, end - start));
}

function linearRange(t: number, start: number, end: number): number {
  return clamp01((t - start) / Math.max(0.001, end - start));
}

const BEATS: BeatWindow[] = [
  { id: "hook", startTime: 0.0, endTime: 3.16, label: "Hook" },
  { id: "setup", startTime: 3.16, endTime: 13.4, label: "Setup" },
  { id: "mocker", startTime: 13.4, endTime: 23.85, label: "Mocker" },
  { id: "escalation", startTime: 23.85, endTime: 39.15, label: "Escalation" },
  { id: "pivot", startTime: 39.15, endTime: 47.35, label: "You See Pivot" },
  { id: "payoff", startTime: 47.35, endTime: 60.0, label: "Payoff & Loop" },
];

function getBeatId(timeSec: number): StoryBeatId {
  for (let i = 0; i < BEATS.length; i++) {
    if (timeSec >= BEATS[i].startTime && timeSec < BEATS[i].endTime) {
      return BEATS[i].id;
    }
  }
  return "payoff";
}

function evaluateVehicles(timeSec: number): Record<VehicleRole, VehicleCue> {
  // --- Underdog Tractor ---
  let underdogU = 0.988;
  let underdogSpeed = 0;
  let underdogBoost = 0;

  if (timeSec >= 23.85 && timeSec < 29.0) {
    const p = smoothRange(timeSec, 23.85, 29.0);
    underdogU = 0.988 + p * 0.052;
    underdogSpeed = lerp(4, 46, p);
  } else if (timeSec >= 29.0 && timeSec < 39.15) {
    const p = linearRange(timeSec, 29.0, 39.15);
    underdogU = 1.04 + p * 0.31;
    underdogSpeed = lerp(46, 62, p);
  } else if (timeSec >= 39.15 && timeSec < 47.35) {
    const p = linearRange(timeSec, 39.15, 47.35);
    underdogU = 1.35 + p * 0.09; // -> 1.440 (approaching loop entry)
    underdogSpeed = lerp(62, 66, p);
  } else if (timeSec >= 47.35 && timeSec < 51.5) {
    const p = linearRange(timeSec, 47.35, 51.5);
    underdogU = 1.44 + p * 0.05; // -> 1.490 (entering stunt loop as debris falls)
    underdogSpeed = lerp(66, 72, p);
    underdogBoost = 0.25;
  } else if (timeSec >= 51.5 && timeSec < 54.6) {
    // Climbs and crests the wooden striped stunt loop right past dangling Rival (u=1.60 @ 53.67s)
    const p = linearRange(timeSec, 51.5, 54.6);
    underdogU = 1.48 + p * 0.17; // -> 1.650 (1610 @ 53.67s -> u=1.599 dead on loop apex!)
    underdogSpeed = lerp(72, 78, p);
    underdogBoost = 0.4;
  } else if (timeSec >= 54.6 && timeSec < 56.3) {
    // Exits loop (1.72) and charges under checkered finish gate (1.955 @ 56.17s)
    const p = smoothRange(timeSec, 54.6, 56.3);
    underdogU = 1.65 + p * 0.308; // -> 1.958
    underdogSpeed = lerp(78, 86, p);
    underdogBoost = 0.35;
  } else if (timeSec >= 56.3) {
    const p = smoothRange(timeSec, 56.3, 57.2);
    underdogU = 1.958 + p * 0.024; // -> 1.982 (slows past finish)
    underdogSpeed = lerp(86, 6, p);
  }

  // --- Rival Hypercar ---
  let rivalU = 0.018;
  let rivalSpeed = 0;
  let rivalSpin = 0;
  let rivalAir = 0;
  let rivalCrash = 0;
  let rivalBoost = 0;
  let rivalPitch = 0;
  let rivalRoll = 0;

  if (timeSec >= 23.85 && timeSec < 29.0) {
    const p = smoothRange(timeSec, 23.85, 29.0);
    rivalU = 0.018 + p * 0.242;
    rivalSpeed = lerp(15, 245, Math.min(1, p * 1.4));
    rivalBoost = 0.95;
  } else if (timeSec >= 29.0 && timeSec < 33.9) {
    const p = linearRange(timeSec, 29.0, 33.9);
    rivalU = 0.26 + p * 0.185;
    rivalSpeed = lerp(245, 215, p);
    if (timeSec >= 29.7 && timeSec <= 32.1) {
      const sp = linearRange(timeSec, 29.7, 32.1);
      rivalSpin = Math.sin(sp * Math.PI);
    }
    if (timeSec >= 32.1 && timeSec <= 33.8) {
      const jp = linearRange(timeSec, 32.1, 33.8);
      rivalAir = Math.sin(jp * Math.PI) * 4.6;
      rivalPitch = -Math.cos(jp * Math.PI) * 0.28;
    }
    rivalBoost = 0.5;
  } else if (timeSec >= 33.9 && timeSec < 39.15) {
    const p = smoothRange(timeSec, 33.9, 39.15);
    rivalU = 0.445 + p * 0.155;
    rivalSpeed = lerp(225, 312, p);
    rivalBoost = 1.0;
  } else if (timeSec >= 39.15 && timeSec < 47.35) {
    const p = linearRange(timeSec, 39.15, 47.35);
    rivalU = 0.6 + p * 0.008;
    rivalSpeed = lerp(42, 8, p);
    rivalSpin = 0.25 + p * 0.55;
    rivalBoost = 0.15 * (1 - p);
  } else if (timeSec >= 47.35) {
    const dropP = smoothRange(timeSec, 47.5, 50.8);
    rivalU = 0.608;
    rivalSpeed = 0;
    rivalCrash = clamp01((timeSec - 47.4) / 2.2);
    rivalAir = dropP * 21.6;
    rivalRoll = dropP * 2.85;
    rivalPitch = dropP * 0.5;
  }

  const makePack = (baseU: number, lane: number, pace: number): VehicleCue => {
    let u = baseU;
    let speed = 0;
    if (timeSec >= 23.85) {
      const p = linearRange(timeSec, 23.85, 60.0);
      u = baseU + Math.pow(p, 0.92) * pace;
      speed = 185 + Math.sin(timeSec * 1.4 + lane) * 18;
    }
    return {
      id: "pack1",
      trackProgress: u,
      lateralOffset: lane,
      speedKmh: speed,
      spinOut: 0,
      crashProgress: 0,
      airborneY: 0,
      boost: 0,
    };
  };

  return {
    underdog: {
      id: "underdog",
      trackProgress: underdogU,
      lateralOffset: timeSec < 23.85 ? 1.6 : -0.9,
      speedKmh: underdogSpeed,
      spinOut: 0,
      crashProgress: 0,
      airborneY: 0,
      boost: underdogBoost,
    },
    rival: {
      id: "rival",
      trackProgress: rivalU,
      lateralOffset: timeSec < 23.85 ? -0.2 : 0.4,
      speedKmh: rivalSpeed,
      spinOut: rivalSpin,
      crashProgress: rivalCrash,
      airborneY: rivalAir,
      pitchRad: rivalPitch,
      rollRad: rivalRoll,
      boost: rivalBoost,
    },
    pack1: { ...makePack(0.004, 2.0, 0.94), id: "pack1" },
    pack2: { ...makePack(0.008, -1.9, 0.89), id: "pack2" },
    pack3: { ...makePack(0.012, 1.7, 0.85), id: "pack3" },
  };
}

function evaluateCast(
  timeSec: number,
  world: RaceWorldHandle | null,
  vehicles: Record<VehicleRole, VehicleCue>
): Record<CharacterId, CastCharacterState> {
  const heroSample = world
    ? world.sampleTrack(vehicles.underdog.trackProgress, -1.2)
    : null;

  let underdogPos: Vec3 = [-3.2, 0, -4.2];
  let underdogExpr: CastCharacterState["expression"] = "calm";
  const underdogVisible = timeSec < 23.85 || timeSec >= 56.55;
  let underdogBounce = 0.15;
  let underdogLean = 0;

  if (timeSec >= 19.0 && timeSec < 23.85) {
    underdogExpr = "determined";
    underdogBounce = timeSec >= 21.0 && timeSec <= 22.8 ? 0.78 : 0.25;
    underdogLean = timeSec >= 21.0 && timeSec <= 22.8 ? 5 : 1;
  } else if (timeSec >= 56.55 && heroSample) {
    underdogPos = [
      heroSample.position[0] - 1.75,
      0.0,
      heroSample.position[2],
    ];
    underdogExpr = "celebrating";
    underdogBounce = 0.95;
    underdogLean = -4;
  }

  let rivalPos: Vec3 = [1.22, 0, 6.4];
  let rivalExpr: CastCharacterState["expression"] = "smug";
  const rivalVisible = timeSec < 23.85 || timeSec >= 39.15;
  let rivalBounce = 0.2;
  let rivalLean = -4;
  let rivalTalking = false;
  let rivalScale = 1.0;

  if (timeSec >= 13.4 && timeSec < 16.5) {
    rivalExpr = "laughing";
    rivalBounce = 0.85;
    rivalLean = -5;
  } else if (timeSec >= 16.5 && timeSec < 20.5) {
    rivalExpr = "smug";
    rivalTalking = timeSec >= 16.5 && timeSec <= 18.45;
    rivalBounce = rivalTalking ? 0.6 : 0.2;
    rivalLean = -3;
  } else if (timeSec >= 39.15 && timeSec < 47.35) {
    rivalPos = [53.75, 22.7, -8.0];
    rivalExpr = timeSec < 44.5 ? "shocked" : "panicked";
    rivalBounce = 0.45;
    rivalLean = 172;
    rivalScale = 0.78;
  } else if (timeSec >= 47.35) {
    rivalPos = [53.75, 22.65, -8.0];
    rivalExpr = timeSec < 56.5 ? "panicked" : "shocked";
    rivalTalking = timeSec >= 57.3;
    rivalBounce = 0.5;
    rivalLean = 176 + Math.sin(timeSec * 3.4) * 3.5;
    rivalScale = 0.88;
  }

  return {
    underdog: {
      id: "underdog",
      position: underdogPos,
      expression: underdogExpr,
      flipX: false,
      bouncePhase: timeSec * 5.2,
      bounceAmount: underdogBounce,
      leanDeg: underdogLean,
      talking: false,
      scale: 1.0,
      visible: underdogVisible,
    },
    rival: {
      id: "rival",
      position: rivalPos,
      expression: rivalExpr,
      flipX: true,
      bouncePhase: timeSec * 6.0,
      bounceAmount: rivalBounce,
      leanDeg: rivalLean,
      talking: rivalTalking,
      scale: rivalScale,
      visible: rivalVisible,
    },
    steward: {
      id: "steward",
      position: [4.8, 0, -14.2],
      expression:
        timeSec >= 55.0 ? "celebrating" : timeSec >= 47.35 ? "shocked" : "calm",
      flipX: true,
      bouncePhase: timeSec * 4.4,
      bounceAmount: timeSec >= 55.0 ? 0.9 : 0.2,
      leanDeg: timeSec >= 55.0 ? -4 : 0,
      talking: false,
      scale: 1.0,
      visible: true,
    },
    crew1: {
      id: "crew1",
      position: [9.8, 0, 4.5],
      expression: timeSec >= 50.0 ? "celebrating" : "determined",
      flipX: true,
      bouncePhase: timeSec * 4.9,
      bounceAmount: timeSec >= 50.0 ? 0.85 : 0.25,
      leanDeg: 2,
      talking: false,
      scale: 0.95,
      visible: true,
    },
    crew2: {
      id: "crew2",
      position: [9.8, 0, 12.5],
      expression: timeSec >= 48.0 ? "shocked" : "calm",
      flipX: true,
      bouncePhase: timeSec * 4.6 + 1.1,
      bounceAmount: timeSec >= 48.0 ? 0.75 : 0.2,
      leanDeg: -2,
      talking: false,
      scale: 0.95,
      visible: true,
    },
  };
}

function evaluateCamera(
  timeSec: number,
  world: RaceWorldHandle | null,
  vehicles: Record<VehicleRole, VehicleCue>
): CameraEval {
  const heroSample = world
    ? world.sampleTrack(vehicles.underdog.trackProgress, -0.9)
    : null;
  const heroPos = heroSample ? heroSample.position : ([0, 0, -4.4] as Vec3);
  const rivalPos = world
    ? world.sampleTrack(vehicles.rival.trackProgress, 0.4).position
    : ([0, 0, 6.5] as Vec3);

  const shots: CameraShot[] = [
    {
      id: "hook-hero",
      beat: "hook",
      startTime: 0.0,
      endTime: 3.16,
      posStart: [-3.6, 1.85, -10.8],
      posEnd: [-2.8, 1.9, -8.5],
      targetStart: [-1.7, 1.05, -0.8],
      targetEnd: [-1.8, 1.1, -1.4],
      fov: 52,
      pushInFactor: 0.06,
    },
    {
      id: "setup-pack",
      beat: "setup",
      startTime: 3.16,
      endTime: 7.4,
      posStart: [2.5, 2.2, -1.8],
      posEnd: [1.8, 2.5, 4.2],
      targetStart: [-0.2, 1.0, 4.2],
      targetEnd: [0.0, 1.2, 8.0],
      fov: 52,
      rollDegStart: -2,
      rollDegEnd: 2,
    },
    {
      id: "setup-underdog",
      beat: "setup",
      startTime: 7.4,
      endTime: 10.8,
      posStart: [-5.5, 1.75, -1.6],
      posEnd: [-4.6, 1.55, -2.5],
      targetStart: [-2.1, 1.25, -4.4],
      targetEnd: [-2.3, 1.35, -4.4],
      fov: 44,
    },
    {
      id: "setup-loop-reveal",
      beat: "setup",
      startTime: 10.8,
      endTime: 13.4,
      posStart: [-4.4, 1.65, -6.5],
      posEnd: [4.8, 6.8, -6.8],
      targetStart: [16.0, 6.0, -7.0],
      targetEnd: [53.75, 14.5, -8.0],
      fov: 52,
    },
    {
      id: "mocker-rival",
      beat: "mocker",
      startTime: 13.4,
      endTime: 19.2,
      posStart: [-2.45, 1.55, 8.7],
      posEnd: [-1.7, 1.48, 8.1],
      targetStart: [0.6, 1.15, 6.45],
      targetEnd: [0.7, 1.2, 6.45],
      fov: 42,
      pushInFactor: 0.055,
    },
    {
      id: "mocker-wrench",
      beat: "mocker",
      startTime: 19.2,
      endTime: 23.85,
      posStart: [-5.6, 1.65, 0.2],
      posEnd: [-4.9, 1.5, -0.7],
      targetStart: [-2.1, 1.0, -4.3],
      targetEnd: [-2.0, 0.95, -4.3],
      fov: 48,
      shake: { startTime: 21.45, amplitude: 0.14, durationSec: 0.26 },
    },
    {
      id: "esc-lights-go",
      beat: "escalation",
      startTime: 23.85,
      endTime: 26.4,
      posStart: [-4.5, 2.2, -7.5],
      posEnd: [-2.4, 2.8, -3.5],
      targetStart: [0.0, 2.4, 6.5],
      targetEnd: [0.0, 1.5, 19.0],
      fov: 54,
      shake: { startTime: 23.9, amplitude: 0.18, durationSec: 0.25 },
    },
    {
      id: "esc-tractor-smoke",
      beat: "escalation",
      startTime: 26.4,
      endTime: 29.0,
      posStart: [heroPos[0] + 3.6, 1.65, heroPos[2] + 5.4],
      posEnd: [heroPos[0] + 2.8, 1.45, heroPos[2] + 4.4],
      targetStart: [heroPos[0], 1.1, heroPos[2]],
      targetEnd: [heroPos[0], 1.15, heroPos[2]],
      fov: 46,
    },
    {
      id: "esc-banana-cones",
      beat: "escalation",
      startTime: 29.0,
      endTime: 32.0,
      posStart: [36.0, 3.8, 63.0],
      posEnd: [43.0, 3.2, 57.5],
      targetStart: [rivalPos[0], 1.1, rivalPos[2]],
      targetEnd: [rivalPos[0], 1.1, rivalPos[2]],
      fov: 50,
      rollDegStart: -3,
      rollDegEnd: 4,
      shake: { startTime: 31.42, amplitude: 0.22, durationSec: 0.28 },
    },
    {
      id: "esc-ramp-air",
      beat: "escalation",
      startTime: 32.0,
      endTime: 34.4,
      posStart: [46.0, 8.4, 26.5],
      posEnd: [45.0, 9.4, 16.5],
      targetStart: [
        rivalPos[0],
        rivalPos[1] + vehicles.rival.airborneY + 0.6,
        rivalPos[2],
      ],
      targetEnd: [
        rivalPos[0],
        rivalPos[1] + vehicles.rival.airborneY + 0.7,
        rivalPos[2],
      ],
      fov: 54,
      rollDegStart: 3,
      rollDegEnd: -3,
      shake: { startTime: 33.75, amplitude: 0.2, durationSec: 0.24 },
    },
    {
      id: "esc-loop-nitro",
      beat: "escalation",
      startTime: 34.4,
      endTime: 39.15,
      posStart: [35.0, 4.5, -20.5],
      posEnd: [33.5, 16.5, -18.0],
      targetStart: [rivalPos[0], Math.max(2.0, rivalPos[1] + 0.5), rivalPos[2]],
      targetEnd: [rivalPos[0], Math.max(2.0, rivalPos[1] + 0.5), rivalPos[2]],
      fov: 54,
      rollDegStart: -3,
      rollDegEnd: 5,
    },
    {
      id: "pivot-orbit",
      beat: "pivot",
      startTime: 39.15,
      endTime: 43.5,
      posStart: [38.0, 19.5, -18.0],
      posEnd: [39.5, 20.8, -1.5],
      targetStart: [53.75, 22.0, -8.0],
      targetEnd: [53.75, 22.0, -8.0],
      fov: 44,
      rollDegStart: 3,
      rollDegEnd: -2,
    },
    {
      id: "pivot-tires",
      beat: "pivot",
      startTime: 43.5,
      endTime: 47.35,
      posStart: [44.5, 19.2, -4.5],
      posEnd: [46.5, 20.5, -6.2],
      targetStart: [53.75, 22.2, -8.0],
      targetEnd: [53.75, 22.1, -8.0],
      fov: 40,
      pushInFactor: 0.06,
    },
    {
      id: "payoff-crash",
      beat: "payoff",
      startTime: 47.35,
      endTime: 51.6,
      posStart: [31.5, 11.5, -18.5],
      posEnd: [34.5, 6.8, -15.5],
      targetStart: [53.75, 16.0, -8.0],
      targetEnd: [53.75, 3.5, -8.0],
      fov: 54,
      shake: { startTime: 50.4, amplitude: 0.34, durationSec: 0.36 },
    },
    {
      id: "payoff-tractor-loop",
      beat: "payoff",
      startTime: 51.6,
      endTime: 54.6,
      posStart: [34.5, 13.5, -18.5],
      posEnd: [35.5, 19.5, -15.5],
      targetStart: [heroPos[0], Math.max(8.0, heroPos[1] - 0.5), heroPos[2]],
      targetEnd: [heroPos[0], Math.max(8.0, heroPos[1] - 0.5), heroPos[2]],
      fov: 54,
    },
    {
      id: "payoff-finish",
      beat: "payoff",
      startTime: 54.6,
      endTime: 57.15,
      posStart: [4.5, 2.5, -4.5],
      posEnd: [3.6, 2.2, -7.8],
      targetStart: [-0.4, 1.8, -16.5],
      targetEnd: [-0.4, 1.8, -16.0],
      fov: 50,
    },
    {
      id: "payoff-dangle",
      beat: "payoff",
      startTime: 57.15,
      endTime: 60.5,
      posStart: [44.8, 20.8, -11.5],
      posEnd: [47.4, 21.4, -9.8],
      targetStart: [53.75, 21.4, -8.0],
      targetEnd: [53.75, 21.3, -8.0],
      fov: 42,
      pushInFactor: 0.08,
    },
  ];

  const lighting = evaluateLighting(timeSec, 39.0, 2.3);
  return evaluateCameraShot(shots, timeSec, lighting.goldenMix);
}

function evaluateHud(
  timeSec: number,
  beat: StoryBeatId,
  vehicles: Record<VehicleRole, VehicleCue>
): HudState {
  const rivalStalled = timeSec >= 39.1 && timeSec < 49.5;
  const rivalWrecked = timeSec >= 49.5;
  const underdogWon = timeSec >= 55.8;

  let lap = 1;
  if (timeSec >= 51.5) lap = 2;

  let badgeText = "40 HP TRACTOR VS HYPERCAR";
  if (beat === "mocker") {
    badgeText =
      timeSec < 20.5 ? "HE MOCKED THE TRACTOR" : "BOLTING GROOVED TREADS";
  } else if (beat === "escalation") {
    badgeText = timeSec < 34.8 ? "CHAOS CHICANE" : "90% NITRO CHASE";
  } else if (beat === "pivot") {
    badgeText = "PHYSICS PIVOT: FRICTION";
  } else if (beat === "payoff") {
    badgeText = underdogWon ? "UNDERDOG WINS!" : "DOWNFORCE LOST!";
  }

  let lowerThird: HudState["lowerThird"] = null;
  if (timeSec >= 41.2 && timeSec < 47.1) {
    lowerThird = {
      title: "SLICK TIRES ON A LOOP RIDGE",
      subtitle: "Zero tread = sudden friction drop upside down",
    };
  }

  return {
    lap,
    totalLaps: 2,
    underdogPos: underdogWon ? 1 : rivalWrecked ? 2 : 20,
    rivalPos: rivalWrecked ? 0 : 1,
    rivalStatus: rivalWrecked ? "DNF" : rivalStalled ? "STALLED" : "P1",
    hideUnderdogPill: timeSec >= 57.0,
    underdogSpeedKmh: vehicles.underdog.speedKmh,
    rivalSpeedKmh: vehicles.rival.speedKmh,
    badgeText,
    lowerThird,
  };
}

function evaluateEffects(timeSec: number): SceneFrameContext["effects"] {
  let countdownStage = 0;
  if (timeSec >= 22.2 && timeSec < 22.7) countdownStage = 1;
  else if (timeSec >= 22.7 && timeSec < 23.25) countdownStage = 2;
  else if (timeSec >= 23.25 && timeSec < 23.8) countdownStage = 3;
  else if (timeSec >= 23.8 && timeSec < 25.1) countdownStage = 4;

  const dustIntensity =
    timeSec >= 23.85 && timeSec < 29.5
      ? smoothRange(timeSec, 23.85, 24.4) * (1 - linearRange(timeSec, 27.5, 29.5))
      : 0;

  const debrisBurst =
    timeSec >= 47.4 ? clamp01((timeSec - 47.4) / 2.2) : 0;

  const loopActive = timeSec >= 35.0 && timeSec <= 55.0 ? 1 : 0;

  return {
    countdownStage,
    dustIntensity,
    debrisBurst,
    loopActive,
  };
}

export const tractorVsHypercarEpisode: EpisodeConfig = {
  slug: "tractor-vs-hypercar",
  title: "The Tractor That Beat a Hypercar",
  fps: 30,
  width: 1080,
  height: 1920,
  durationInFrames: 1800,
  audio: {
    wordsData: rawWordsJson,
    mixPath: "audio/mix.wav",
  },
  lighting: {
    pivotStartSec: 39.0,
    pivotTransitionSec: 2.3,
  },
  trackPreset: "gp-loop",
  beats: BEATS,
  evaluateFrame(timeSec, world) {
    const beat = getBeatId(timeSec);
    const vehicles = evaluateVehicles(timeSec);
    const camera = evaluateCamera(timeSec, world, vehicles);
    const cast = evaluateCast(timeSec, world, vehicles);
    const hud = evaluateHud(timeSec, beat, vehicles);
    const effects = evaluateEffects(timeSec);
    return { vehicles, camera, cast, hud, effects };
  },
};
