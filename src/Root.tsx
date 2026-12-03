import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { DEFAULT_EPISODE_SLUG, getEpisodeConfig } from "./episodes";
import type { RaceShortProps } from "./episodes/types";
import { RaceShort } from "./RaceShort";

const calculateMetadata: CalculateMetadataFunction<RaceShortProps> = ({
  props,
}) => {
  const episode = getEpisodeConfig(props.episodeSlug);
  return {
    durationInFrames: episode.durationInFrames,
    fps: episode.fps,
    width: episode.width,
    height: episode.height,
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="RaceShort"
      component={RaceShort}
      durationInFrames={1800}
      fps={30}
      width={1080}
      height={1920}
      calculateMetadata={calculateMetadata}
      defaultProps={{ episodeSlug: DEFAULT_EPISODE_SLUG }}
    />
  );
};
