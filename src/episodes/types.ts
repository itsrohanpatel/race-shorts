import type {
  BeatWindow,
  CameraEval,
  CastCharacterState,
  CharacterId,
  CharacterVisualOverride,
  HudState,
  RaceWorldHandle,
  SceneFrameContext,
  TrackPresetId,
  VehicleCue,
  VehicleModelOverrides,
  VehicleRole,
  WordTiming,
  WordsData,
} from "../scene/types";

export interface EpisodeFrameEvaluation {
  vehicles: Record<VehicleRole, VehicleCue>;
  camera: CameraEval;
  cast: Record<CharacterId, CastCharacterState>;
  hud: HudState;
  effects: SceneFrameContext["effects"];
}

export interface EpisodeConfig {
  slug: string;
  title: string;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  audio: {
    wordsData: WordsData | WordTiming[];
    mixPath: string;
  };
  lighting: {
    pivotStartSec: number;
    pivotTransitionSec: number;
  };
  trackPreset?: TrackPresetId;
  vehicleModels?: VehicleModelOverrides;
  castOverrides?: Partial<Record<CharacterId, CharacterVisualOverride>>;
  beats: BeatWindow[];
  evaluateFrame: (
    timeSec: number,
    world: RaceWorldHandle | null
  ) => EpisodeFrameEvaluation;
}

export type RaceShortProps = {
  readonly episodeSlug: string;
};
