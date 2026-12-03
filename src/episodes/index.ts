import { tractorVsHypercarEpisode } from "./tractor-vs-hypercar";
import type { EpisodeConfig } from "./types";

export const DEFAULT_EPISODE_SLUG = "tractor-vs-hypercar";

const EPISODES: Record<string, EpisodeConfig> = {
  [tractorVsHypercarEpisode.slug]: tractorVsHypercarEpisode,
};

export function getEpisodeConfig(slug?: string): EpisodeConfig {
  const key = slug && slug in EPISODES ? slug : DEFAULT_EPISODE_SLUG;
  return EPISODES[key];
}

export function listEpisodeSlugs(): string[] {
  return Object.keys(EPISODES);
}
