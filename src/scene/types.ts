import type * as THREE from "three";

export type Vec3 = [number, number, number];

export type StoryBeatId =
  | "hook"
  | "setup"
  | "mocker"
  | "escalation"
  | "pivot"
  | "payoff";

export interface WordTiming {
  word: string;
  start: number; // seconds
  end: number;   // seconds
}

export interface WordsData {
  words: WordTiming[];
  totalDuration: number;
}

export interface BeatWindow {
  id: StoryBeatId;
  startTime: number;
  endTime: number;
  label: string;
}

export interface CameraShake {
  startTime: number;
  amplitude: number;
  durationSec: number;
}

export interface CameraShot {
  id: string;
  beat: StoryBeatId;
  startTime: number;
  endTime: number;
  posStart: Vec3;
  posEnd: Vec3;
  targetStart: Vec3;
  targetEnd: Vec3;
  fov?: number;
  rollDegStart?: number;
  rollDegEnd?: number;
  /** Subtle creeping push-in fraction across shot duration (e.g. 0.04 = 4% push-in) */
  pushInFactor?: number;
  shake?: CameraShake;
}

export interface CameraEval {
  position: Vec3;
  target: Vec3;
  fov: number;
  rollRad: number;
  shotId: string;
  beat: StoryBeatId;
  goldenMix: number;
}

export interface LightingEval {
  goldenMix: number; // 0 = daylight, 1 = golden "You see," pivot
  sunPosition: Vec3;
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  shadowTint: string;
  saturation: number;
}

export type VehicleRole = "underdog" | "rival" | "pack1" | "pack2" | "pack3";

export interface VehicleCue {
  id: VehicleRole;
  /** Normalized progress along closed or open track spline [0, 1+] */
  trackProgress: number;
  /** Lateral offset across track width in meters (negative = left, positive = right) */
  lateralOffset: number;
  /** Display speed in km/h (also drives wheel spin velocity) */
  speedKmh: number;
  /** 0..1 spinout wobble intensity */
  spinOut: number;
  /** 0..1 crash / flying debris animation progress */
  crashProgress: number;
  /** Extra vertical airborne offset in meters (e.g. ramp jump) */
  airborneY: number;
  /** Extra pitch/roll in radians for dramatic stunts/wrecks */
  pitchRad?: number;
  rollRad?: number;
  /** Visual boost / exhaust puff intensity 0..1 */
  boost: number;
}

export type CharacterId = "underdog" | "rival" | "steward" | "crew1" | "crew2";

export type ExpressionId =
  | "calm"
  | "smug"
  | "laughing"
  | "shocked"
  | "panicked"
  | "determined"
  | "celebrating"
  | "deadpan";

export interface CastCharacterState {
  id: CharacterId;
  position: Vec3;
  expression: ExpressionId;
  /** Mirror horizontally (false = faces right/camera-right, true = faces left) */
  flipX?: boolean;
  /** Continuous phase for walk/idle bounce (seconds or radians) */
  bouncePhase: number;
  /** Bounce amplitude multiplier (0 = idle breathing, 1 = brisk walk/excitement) */
  bounceAmount: number;
  /** Character torso lean in degrees (-7 to +7) */
  leanDeg: number;
  /** True during character's dialogue/reaction beat */
  talking?: boolean;
  /** Uniform scale multiplier (default 1.0) */
  scale?: number;
  /** Whether character cutout is visible */
  visible: boolean;
}

export interface HudState {
  lap: number;
  totalLaps: number;
  underdogPos: number;
  rivalPos: number;
  underdogSpeedKmh: number;
  rivalSpeedKmh: number;
  rivalStatus?: "P1" | "STALLED" | "DNF";
  hideUnderdogPill?: boolean;
  badgeText?: string;
  lowerThird?: {
    title: string;
    subtitle?: string;
  } | null;
}

export interface SceneFrameContext {
  frame: number;
  fps: number;
  timeSec: number;
  durationSec: number;
  beat: StoryBeatId;
  beatProgress: number;
  goldenMix: number;
  camera: CameraEval;
  lighting: LightingEval;
  vehicles: Record<VehicleRole, VehicleCue>;
  cast: Record<CharacterId, CastCharacterState>;
  activeWord: WordTiming | null;
  hud: HudState;
  effects: {
    countdownStage: number; // 0=none, 1=3, 2=2, 3=1, 4=GO
    dustIntensity: number;  // 0..1
    debrisBurst: number;    // 0..1
    loopActive: number;     // 0..1
  };
}

export interface TrackSample {
  position: Vec3;
  tangent: Vec3;
  up: Vec3;
  bankRad: number;
}

export interface WorldLocations {
  startGrid: Vec3;
  pitLane: Vec3;
  chicane: Vec3;
  loopEntry: Vec3;
  loopApex: Vec3;
  rampLaunch: Vec3;
  finishLine: Vec3;
}

export type TrackPresetId = "gp-loop";

export interface VehicleModelSpec {
  glbPath: string;
  targetLength?: number;
  wheelRadiusM?: number;
}

export interface VehicleModelOverrides {
  underdog?: VehicleModelSpec;
  rival?: VehicleModelSpec;
  pack?: VehicleModelSpec[];
  upgradeWheels?: {
    frontGlbPath?: string;
    backGlbPath?: string;
  };
}

export interface CharacterVisualOverride {
  name?: string;
  hatType?: "mechanicCap" | "racerVisor" | "stewardCap" | "pitCap" | "none";
  hatColor?: string;
  outfitColor?: string;
  accentColor?: string;
  prop?: "wrench" | "flag" | "clipboard" | "none";
  headColor?: string;
}

export interface WorldInitOptions {
  /** Resolves relative public paths (e.g. "models/racing-kit/raceCarRed.glb") via Remotion staticFile */
  resolveAssetUrl: (relativePath: string) => string;
  /** Optional shared cel-shading gradient map */
  toonGradientMap?: THREE.DataTexture;
  /** Optional per-episode vehicle .glb overrides (defaults to Tractor vs Hypercar) */
  vehicleModels?: VehicleModelOverrides;
  /** Optional track layout preset (defaults to "gp-loop") */
  trackPreset?: TrackPresetId;
}

export interface RaceWorldHandle {
  readonly group: THREE.Group;
  /** Deterministic per-frame update driven by Remotion frame context */
  update: (ctx: SceneFrameContext) => void;
  /** Sample position and orientation along the main race spline at normalized u */
  sampleTrack: (u: number, lateralOffset?: number) => TrackSample;
  /** Key landmark positions in world coordinates */
  getLocations: () => WorldLocations;
  dispose?: () => void;
}

export type BuildRaceWorldFn = (options: WorldInitOptions) => Promise<RaceWorldHandle>;

export interface RaceCastHandle {
  readonly group: THREE.Group;
  /** Deterministic per-frame update driven by Remotion frame context */
  update: (ctx: SceneFrameContext) => void;
  dispose?: () => void;
}

export type CreateRaceCastFn = (
  overrides?: Partial<Record<CharacterId, CharacterVisualOverride>>
) => RaceCastHandle;

export function normalizeWordsData(raw: WordsData | WordTiming[]): WordsData {
  if (Array.isArray(raw)) {
    const last = raw[raw.length - 1];
    return {
      words: raw,
      totalDuration: last ? last.end : 60,
    };
  }
  return raw;
}
