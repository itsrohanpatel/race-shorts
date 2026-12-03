import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import {
  AbsoluteFill,
  cancelRender,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import { getEpisodeConfig } from "./episodes";
import type { RaceShortProps } from "./episodes/types";
import { createRaceCast } from "./scene/cast";
import { RaceHud } from "./scene/hud";
import {
  clamp01,
  createSkyDomeMesh,
  createToonGradientMap,
  evaluateLighting,
} from "./scene/lighting";
import type { SkyDomeHandle } from "./scene/lighting";
import {
  normalizeWordsData,
  type RaceCastHandle,
  type RaceWorldHandle,
  type SceneFrameContext,
  type StoryBeatId,
  type WordTiming,
} from "./scene/types";
import { buildRaceWorld } from "./scene/world";

function getBeatProgress(
  timeSec: number,
  episode: ReturnType<typeof getEpisodeConfig>
): { beat: StoryBeatId; progress: number } {
  for (let i = 0; i < episode.beats.length; i++) {
    const b = episode.beats[i];
    if (timeSec >= b.startTime && timeSec < b.endTime) {
      const span = Math.max(0.001, b.endTime - b.startTime);
      return { beat: b.id, progress: clamp01((timeSec - b.startTime) / span) };
    }
  }
  const last = episode.beats[episode.beats.length - 1];
  return { beat: last ? last.id : "payoff", progress: 1 };
}

interface SceneRigProps {
  world: RaceWorldHandle;
  cast: RaceCastHandle;
  sky: SkyDomeHandle;
  ctx: SceneFrameContext;
}

const SceneRig: React.FC<SceneRigProps> = ({ world, cast, sky, ctx }) => {
  const { camera, scene, gl } = useThree();
  const dirLightRef = React.useRef<THREE.DirectionalLight>(null);

  useLayoutEffect(() => {
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1.05;

    sky.update(ctx.lighting);
    scene.fog = new THREE.Fog(
      ctx.lighting.fogColor,
      ctx.lighting.fogNear,
      ctx.lighting.fogFar
    );

    world.update(ctx);
    cast.update(ctx);

    if (dirLightRef.current) {
      const tx = ctx.camera.target[0];
      const tz = ctx.camera.target[2];
      dirLightRef.current.position.set(
        tx + ctx.lighting.sunPosition[0],
        ctx.lighting.sunPosition[1],
        tz + ctx.lighting.sunPosition[2]
      );
      dirLightRef.current.target.position.set(tx, 0, tz);
      dirLightRef.current.target.updateMatrixWorld();
    }

    const persp = camera as THREE.PerspectiveCamera;
    persp.position.set(
      ctx.camera.position[0],
      ctx.camera.position[1],
      ctx.camera.position[2]
    );
    persp.lookAt(
      ctx.camera.target[0],
      ctx.camera.target[1],
      ctx.camera.target[2]
    );
    if (Math.abs(ctx.camera.rollRad) > 1e-4) {
      persp.rotateZ(ctx.camera.rollRad);
    }
    if (Math.abs(persp.fov - ctx.camera.fov) > 0.05) {
      persp.fov = ctx.camera.fov;
      persp.updateProjectionMatrix();
    }
  }, [camera, scene, gl, world, cast, sky, ctx]);

  return (
    <>
      <ambientLight
        color={ctx.lighting.ambientColor}
        intensity={ctx.lighting.ambientIntensity}
      />
      <hemisphereLight
        args={[
          ctx.lighting.hemiSkyColor,
          ctx.lighting.hemiGroundColor,
          ctx.lighting.hemiIntensity,
        ]}
      />
      <directionalLight
        ref={dirLightRef}
        position={ctx.lighting.sunPosition}
        color={ctx.lighting.sunColor}
        intensity={ctx.lighting.sunIntensity}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={10}
        shadow-camera-far={200}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-bias={-0.0005}
        shadow-normalBias={0.08}
      />
      <primitive object={sky.mesh} />
      <primitive object={world.group} />
      <primitive object={cast.group} />
    </>
  );
};

export const RaceShort: React.FC<RaceShortProps> = ({ episodeSlug }) => {
  const episode = useMemo(() => getEpisodeConfig(episodeSlug), [episodeSlug]);
  const wordsData = useMemo(
    () => normalizeWordsData(episode.audio.wordsData),
    [episode]
  );

  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const timeSec = frame / fps;
  const durationSec = durationInFrames / fps;

  const [assets, setAssets] = useState<{
    world: RaceWorldHandle;
    cast: RaceCastHandle;
    sky: SkyDomeHandle;
  } | null>(null);

  const [loadHandle] = useState(() =>
    delayRender(`Loading 3D race world & cast for ${episode.slug}`)
  );

  useEffect(() => {
    let cancelled = false;
    const gradientMap = createToonGradientMap();
    const sky = createSkyDomeMesh();
    const cast = createRaceCast(episode.castOverrides);

    buildRaceWorld({
      resolveAssetUrl: (relPath) => staticFile(relPath),
      toonGradientMap: gradientMap,
      vehicleModels: episode.vehicleModels,
      trackPreset: episode.trackPreset,
    })
      .then((world) => {
        if (cancelled) {
          world.dispose?.();
          cast.dispose?.();
          sky.dispose();
          gradientMap.dispose();
          return;
        }
        setAssets({ world, cast, sky });
        continueRender(loadHandle);
      })
      .catch((err) => {
        if (!cancelled) {
          cancelRender(err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadHandle, episode]);

  const frameCtx = useMemo<SceneFrameContext>(() => {
    const { beat, progress } = getBeatProgress(timeSec, episode);
    const lighting = evaluateLighting(
      timeSec,
      episode.lighting.pivotStartSec,
      episode.lighting.pivotTransitionSec
    );
    const evalResult = episode.evaluateFrame(timeSec, assets?.world ?? null);

    let activeWord: WordTiming | null = null;
    for (let i = 0; i < wordsData.words.length; i++) {
      const w = wordsData.words[i];
      if (timeSec >= w.start && timeSec <= w.end) {
        activeWord = w;
        break;
      }
    }

    return {
      frame,
      fps,
      timeSec,
      durationSec,
      beat,
      beatProgress: progress,
      goldenMix: lighting.goldenMix,
      camera: evalResult.camera,
      lighting,
      vehicles: evalResult.vehicles,
      cast: evalResult.cast,
      activeWord,
      hud: evalResult.hud,
      effects: evalResult.effects,
    };
  }, [frame, fps, timeSec, durationSec, assets, episode, wordsData]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#3e7fd2" }}>
      {assets ? (
        <ThreeCanvas
          width={width}
          height={height}
          shadows
          dpr={1}
          camera={{
            fov: 48,
            near: 0.25,
            far: 450,
            position: frameCtx.camera.position,
          }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
        >
          <SceneRig
            world={assets.world}
            cast={assets.cast}
            sky={assets.sky}
            ctx={frameCtx}
          />
        </ThreeCanvas>
      ) : null}

      <RaceHud
        timeSec={timeSec}
        fps={fps}
        beat={frameCtx.beat}
        hud={frameCtx.hud}
        words={wordsData.words}
        countdownStage={frameCtx.effects.countdownStage}
      />
    </AbsoluteFill>
  );
};
