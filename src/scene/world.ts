import * as THREE from "three";
import type {
  BuildRaceWorldFn,
  RaceWorldHandle,
  SceneFrameContext,
  VehicleCue,
  VehicleRole,
  WorldInitOptions,
} from "./types";
import { AssetLibrary, type LoadedVehicleRig } from "./world/assets";
import { createDefaultToonGradientMap, makeToonMesh } from "./world/materials";
import { buildWorldSetpieces, type HazardHandles } from "./world/setpieces";
import {
  buildTrackAndLandscape,
  RaceTrackCurve,
  TRACK_LENGTH_M,
} from "./world/track";

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function springOvershoot(t: number): number {
  const x = clamp01(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 + Math.sin(x * Math.PI * 1.5) * 0.28 * (1 - x);
}

interface PuffParticle {
  mesh: THREE.Mesh;
  seed: number;
  lobe: number;
}

function createPuffPool(
  count: number,
  color: THREE.ColorRepresentation,
  gradientMap: THREE.DataTexture,
  parent: THREE.Group
): PuffParticle[] {
  const geo = new THREE.IcosahedronGeometry(0.46, 1);
  const particles: PuffParticle[] = [];
  for (let i = 0; i < count; i++) {
    const mesh = makeToonMesh(geo, color, gradientMap, {
      castShadow: false,
      receiveShadow: false,
      transparent: true,
      opacity: 0.78,
    });
    mesh.visible = false;
    parent.add(mesh);
    particles.push({
      mesh,
      seed: i * 2.371 + 0.5,
      lobe: 0.65 + ((i * 7) % 5) * 0.16,
    });
  }
  return particles;
}

export const buildRaceWorld: BuildRaceWorldFn = async (
  options: WorldInitOptions
): Promise<RaceWorldHandle> => {
  const gradientMap = options.toonGradientMap ?? createDefaultToonGradientMap();
  const root = new THREE.Group();
  root.name = "RaceWorld";

  const preset = options.trackPreset ?? "gp-loop";
  void preset;
  const curve = new RaceTrackCurve();
  const trackGroup = buildTrackAndLandscape(curve, gradientMap);
  root.add(trackGroup);

  const assets = new AssetLibrary(options, gradientMap);

  const vm = options.vehicleModels;
  const underdogSpec = {
    glbPath: vm?.underdog?.glbPath ?? "models/car-kit/Models/GLB format/tractor.glb",
    targetLength: vm?.underdog?.targetLength ?? 2.35,
    wheelRadiusM: vm?.underdog?.wheelRadiusM ?? 0.38,
  };
  const rivalSpec = {
    glbPath: vm?.rival?.glbPath ?? "models/car-kit/Models/GLB format/race-future.glb",
    targetLength: vm?.rival?.targetLength ?? 3.1,
    wheelRadiusM: vm?.rival?.wheelRadiusM ?? 0.34,
  };
  const defaultPack = [
    { glbPath: "models/racing-kit/Models/GLTF format/raceCarRed.glb", targetLength: 2.85, wheelRadiusM: 0.3 },
    { glbPath: "models/racing-kit/Models/GLTF format/raceCarOrange.glb", targetLength: 2.85, wheelRadiusM: 0.3 },
    { glbPath: "models/car-kit/Models/GLB format/race.glb", targetLength: 2.85, wheelRadiusM: 0.32 },
  ];
  const packSpecs = [0, 1, 2].map((i) => ({
    glbPath: vm?.pack?.[i]?.glbPath ?? defaultPack[i].glbPath,
    targetLength: vm?.pack?.[i]?.targetLength ?? defaultPack[i].targetLength,
    wheelRadiusM: vm?.pack?.[i]?.wheelRadiusM ?? defaultPack[i].wheelRadiusM,
  }));
  const attachUpgradeWheels =
    Boolean(vm?.upgradeWheels) || underdogSpec.glbPath.toLowerCase().includes("tractor");

  const [setpiecesResult, underdogRig, rivalRig, pack1Rig, pack2Rig, pack3Rig] =
    await Promise.all([
      buildWorldSetpieces(assets, curve, gradientMap),
      assets.loadVehicle(underdogSpec.glbPath, {
        targetLength: underdogSpec.targetLength,
        wheelRadiusM: underdogSpec.wheelRadiusM,
        isHero: true,
        attachTractorTreads: attachUpgradeWheels,
        upgradeWheelPaths: vm?.upgradeWheels,
      }),
      assets.loadVehicle(rivalSpec.glbPath, {
        targetLength: rivalSpec.targetLength,
        wheelRadiusM: rivalSpec.wheelRadiusM,
        isHero: true,
      }),
      assets.loadVehicle(packSpecs[0].glbPath, {
        targetLength: packSpecs[0].targetLength,
        wheelRadiusM: packSpecs[0].wheelRadiusM,
      }),
      assets.loadVehicle(packSpecs[1].glbPath, {
        targetLength: packSpecs[1].targetLength,
        wheelRadiusM: packSpecs[1].wheelRadiusM,
      }),
      assets.loadVehicle(packSpecs[2].glbPath, {
        targetLength: packSpecs[2].targetLength,
        wheelRadiusM: packSpecs[2].wheelRadiusM,
      }),
    ]);

  const hazards: HazardHandles = setpiecesResult.handles;
  root.add(setpiecesResult.group);

  const vehiclesGroup = new THREE.Group();
  vehiclesGroup.name = "Vehicles";
  root.add(vehiclesGroup);

  const vehicleRigs: Record<VehicleRole, LoadedVehicleRig> = {
    underdog: underdogRig,
    rival: rivalRig,
    pack1: pack1Rig,
    pack2: pack2Rig,
    pack3: pack3Rig,
  };

  for (const role of Object.keys(vehicleRigs) as VehicleRole[]) {
    vehiclesGroup.add(vehicleRigs[role].root);
  }

  // Stylized twin nitro flame cones on rival hypercar rear exhaust
  const nitroGroup = new THREE.Group();
  const flameGeo = new THREE.ConeGeometry(0.24, 1.35, 8);
  flameGeo.rotateX(-Math.PI / 2); // tip points -Z (rearward)
  const flameMatOuter = new THREE.MeshBasicMaterial({
    color: "#9d6cff",
    transparent: true,
    opacity: 0.85,
  });
  const flameMatInner = new THREE.MeshBasicMaterial({
    color: "#7ae7ff",
  });
  for (const fx of [-0.36, 0.36]) {
    const outer = new THREE.Mesh(flameGeo, flameMatOuter);
    outer.position.set(fx, 0.42, -1.85);
    const inner = new THREE.Mesh(flameGeo, flameMatInner);
    inner.scale.set(0.55, 0.55, 0.72);
    inner.position.set(fx, 0.42, -1.65);
    nitroGroup.add(outer, inner);
  }
  nitroGroup.visible = false;
  rivalRig.root.add(nitroGroup);

  // Organic puff particle pools (100% deterministic)
  const effectsGroup = new THREE.Group();
  effectsGroup.name = "WorldParticles";
  root.add(effectsGroup);

  const purpleSmokePool = createPuffPool(22, "#9c6bc9", gradientMap, effectsGroup);
  const tractorChugPool = createPuffPool(14, "#8c837c", gradientMap, effectsGroup);
  const dustPool = createPuffPool(16, "#d8c3a0", gradientMap, effectsGroup);
  const crashDustPool = createPuffPool(16, "#cbb18c", gradientMap, effectsGroup);

  const updateVehicleTransform = (
    role: VehicleRole,
    cue: VehicleCue,
    ctx: SceneFrameContext
  ) => {
    const rig = vehicleRigs[role];
    const s = curve.sampleInternal(cue.trackProgress);

    const pos = s.position
      .clone()
      .addScaledVector(s.right, cue.lateralOffset)
      .addScaledVector(s.up, cue.airborneY);

    // Local vehicle axes: +Z = forward tangent, +Y = track up, +X = left
    const leftAxis = new THREE.Vector3().crossVectors(s.up, s.tangent).normalize();
    const basis = new THREE.Matrix4().makeBasis(leftAxis, s.up, s.tangent);
    const baseQuat = new THREE.Quaternion().setFromRotationMatrix(basis);

    const extraEuler = new THREE.Euler(
      cue.pitchRad ?? 0,
      cue.spinOut > 0.01 ? Math.sin(ctx.timeSec * 22) * cue.spinOut * 1.15 : 0,
      cue.rollRad ?? 0,
      "YXZ"
    );
    baseQuat.multiply(new THREE.Quaternion().setFromEuler(extraEuler));

    // Engine idle chug/vibration when waiting on grid
    const idleVib =
      cue.speedKmh < 5 && cue.crashProgress < 0.01
        ? Math.sin(ctx.timeSec * (role === "underdog" ? 26 : 44)) * 0.018
        : 0;

    rig.root.position.copy(pos).addScaledVector(s.up, Math.max(0, idleVib));
    rig.root.quaternion.copy(baseQuat);

    // Rival hypercar plummet & grounded nose-dive wreck in Beat 6
    if (role === "rival" && cue.crashProgress > 0.01) {
      const dropFrac = clamp01(cue.airborneY / 21.6);
      const settle = smootherstep((dropFrac - 0.58) / 0.42);
      // Settle cleanly onto the ground (no hovering 1.4m mid-air) and shift onto the runoff
      rig.root.position.y = THREE.MathUtils.lerp(pos.y, 0.14, settle);
      rig.root.position.x -= 2.2 * dropFrac;

      // Dramatic nose-down impact orientation rather than horizontal float
      const noseDive = THREE.MathUtils.lerp(0.68, 0.44, settle);
      const wreckQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          noseDive,
          0.55 + Math.sin(cue.crashProgress * 4.5) * 0.25 * (1 - settle),
          0.32 + settle * 0.22,
          "YXZ"
        )
      );
      rig.root.quaternion.multiply(wreckQuat);
    }

    // Deterministic wheel spin driven strictly by total track distance traveled
    const distM = cue.trackProgress * TRACK_LENGTH_M;
    const wheelAngle = distM / Math.max(0.15, rig.wheelRadiusM);
    for (const w of rig.wheels) {
      w.rotation.x = wheelAngle;
    }

    // Hero underdog tractor: bolt on giant grooved treads at Beat 3 ("wrench" @ 21.39s)
    if (role === "underdog" && rig.upgradeWheels) {
      const boltT = clamp01((ctx.timeSec - 21.32) / 0.55);
      const pop = springOvershoot(boltT);
      const showTreads = pop > 0.02;
      for (const tw of rig.upgradeWheels) {
        tw.visible = showTreads;
        if (showTreads) {
          const isFront = tw.parent?.name.toLowerCase().includes("front");
          tw.scale.setScalar(pop * (isFront ? 0.78 : 1.06));
        }
      }
    }
  };

  /**
   * Organic multi-lobe puff clusters with deterministic curl & spread (no "beads on a string").
   */
  const updateOrganicPuffCluster = (
    pool: PuffParticle[],
    origin: THREE.Vector3,
    backwardDir: THREE.Vector3,
    upDir: THREE.Vector3,
    intensity: number,
    timeSec: number,
    baseScale: number,
    spread: number,
    driftDist = 4.8
  ) => {
    const active = intensity > 0.04;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!active) {
        p.mesh.visible = false;
        continue;
      }
      // Pseudo-random staggered phase per puff so clusters overlap organically
      const phaseOffset = ((Math.sin(p.seed * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const life = ((timeSec * 1.55 + phaseOffset) % 1 + 1) % 1;

      const swirlX = Math.sin(p.seed * 13.7 + life * 5.2) * spread * (0.35 + life * 1.15);
      const swirlZ = Math.cos(p.seed * 9.3 + life * 4.6) * spread * (0.35 + life * 1.15);
      const lift = (0.3 + life * 2.1 + Math.sin(p.seed * 5.1) * 0.4) * (0.7 + 0.3 * intensity);

      p.mesh.visible = true;
      p.mesh.position
        .copy(origin)
        .addScaledVector(backwardDir, life * driftDist * (0.7 + 0.5 * p.lobe))
        .addScaledVector(upDir, lift)
        .add(new THREE.Vector3(swirlX, 0, swirlZ));

      const puffSize =
        baseScale * p.lobe * (0.42 + Math.sin(life * Math.PI * 0.85) * 1.25) * intensity;
      p.mesh.scale.set(puffSize * 1.15, puffSize * 0.9, puffSize * 1.15);
      p.mesh.rotation.set(life * 2.4 + p.seed, p.seed * 2.1 + life * 3.0, life * 1.5);

      const mat = p.mesh.material as THREE.MeshToonMaterial;
      mat.opacity = Math.pow(1 - life, 1.35) * 0.72 * intensity;
    }
  };

  const update = (ctx: SceneFrameContext) => {
    // 1. Update all 5 race vehicles deterministically
    const roles: VehicleRole[] = ["underdog", "rival", "pack1", "pack2", "pack3"];
    for (const r of roles) {
      updateVehicleTransform(r, ctx.vehicles[r], ctx);
    }

    // 2. Rival nitro flames & organic purple smoke
    const rivalCue = ctx.vehicles.rival;
    const rivalBoost = clamp01(rivalCue.boost);
    nitroGroup.visible = rivalBoost > 0.08 && rivalCue.crashProgress < 0.25;
    if (nitroGroup.visible) {
      const flicker = 0.85 + Math.sin(ctx.timeSec * 48) * 0.22;
      nitroGroup.scale.set(1, 1, rivalBoost * flicker * 1.35);
    }

    const rivalSample = curve.sampleInternal(rivalCue.trackProgress);
    const rivalPos = vehicleRigs.rival.root.position;
    const rivalBack = rivalSample.tangent.clone().negate();
    const smokeIntensity = Math.max(rivalBoost * 0.85, ctx.effects.dustIntensity * 0.9);
    updateOrganicPuffCluster(
      purpleSmokePool,
      rivalPos,
      rivalBack,
      rivalSample.up,
      rivalCue.crashProgress > 0.35 ? 0.52 : smokeIntensity,
      ctx.timeSec,
      1.1,
      1.25,
      4.6
    );

    // Ground impact dust ring around wrecked hypercar once it slams down
    const impactActive =
      rivalCue.crashProgress > 0.75 ? clamp01((rivalCue.crashProgress - 0.75) * 4) : 0;
    updateOrganicPuffCluster(
      crashDustPool,
      new THREE.Vector3(rivalPos.x, 0.2, rivalPos.z),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
      impactActive * 0.88,
      ctx.timeSec * 0.85,
      1.45,
      2.6,
      0
    );

    // 3. Underdog tractor exhaust stack puffs
    const heroCue = ctx.vehicles.underdog;
    const heroSample = curve.sampleInternal(heroCue.trackProgress);
    const stackPos = vehicleRigs.underdog.root.position
      .clone()
      .addScaledVector(heroSample.up, 2.05)
      .addScaledVector(heroSample.tangent, 0.55);
    updateOrganicPuffCluster(
      tractorChugPool,
      stackPos,
      heroSample.tangent.clone().negate(),
      heroSample.up,
      heroCue.speedKmh > 10 ? 0.62 : 0.3,
      ctx.timeSec * 1.3,
      0.55,
      0.48,
      3.4
    );

    // 4. Track dust clouds around underdog / pack launch
    updateOrganicPuffCluster(
      dustPool,
      vehicleRigs.underdog.root.position,
      heroSample.tangent.clone().negate(),
      heroSample.up,
      ctx.effects.dustIntensity,
      ctx.timeSec,
      1.2,
      1.55,
      4.0
    );

    // 5. Overhead start countdown lights (0=off, 1..3=red, 4=GO green)
    const stage = Math.round(ctx.effects.countdownStage);
    hazards.countdown.redBulbs.forEach((b, idx) => {
      const m = b.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = stage >= 1 && stage <= 3 && idx < stage ? 2.4 : 0.05;
    });
    hazards.countdown.greenBulbs.forEach((b) => {
      const m = b.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = stage >= 4 ? 2.6 : 0.05;
    });

    // 6. Banana peel spin-off & per-cone scattering strictly on physical impact
    const bananaTriggered = ctx.timeSec > 25 && rivalCue.trackProgress >= 0.283;
    if (bananaTriggered) {
      const bt = clamp01((rivalCue.trackProgress - 0.283) / 0.04);
      hazards.banana.position.set(
        hazards.bananaHome.x + bt * 3.8,
        hazards.bananaHome.y + Math.sin(bt * Math.PI) * 1.15,
        hazards.bananaHome.z - bt * 2.1
      );
      hazards.banana.rotation.set(bt * 7, bt * 10, bt * 5);
    } else {
      hazards.banana.position.copy(hazards.bananaHome);
      hazards.banana.rotation.set(0, 0.4, 0);
    }

    hazards.cones.forEach((c, idx) => {
      const hit = ctx.timeSec > 25 && rivalCue.trackProgress >= c.u;
      if (hit) {
        const ct = Math.min(2.0, Math.max(0.04, (rivalCue.trackProgress - c.u) * 30));
        const cy = Math.max(0.18, c.home.y + c.vy * ct - 0.5 * 14.0 * ct * ct);
        c.mesh.position.set(c.home.x + c.vx * ct, cy, c.home.z + c.vz * ct);
        c.mesh.rotation.set(ct * c.spin, ct * (idx + 2), ct * c.spin * 0.7);
      } else {
        c.mesh.position.copy(c.home);
        c.mesh.rotation.set(0, 0, 0);
      }
    });

    // 7. Raining debris parts from loop apex during Beat 6 payoff
    const burst = Math.max(ctx.effects.debrisBurst, rivalCue.crashProgress);
    if (burst > 0.02) {
      const tFall = burst * 3.1;
      for (const d of hazards.debris) {
        d.mesh.visible = true;
        const rawY = hazards.loopApexPos.y + d.vy * tFall - 0.5 * 9.8 * tFall * tFall;
        const groundY = 0.28;
        const bouncedY =
          rawY >= groundY
            ? rawY
            : groundY + Math.abs(Math.sin((tFall - 1.9) * 5.2)) * Math.max(0, 1.3 - tFall * 0.35);
        d.mesh.position.set(
          hazards.loopApexPos.x - 1.5 * clamp01(burst) + d.vx * tFall,
          bouncedY,
          hazards.loopApexPos.z + d.vz * tFall
        );
        d.mesh.rotation.set(d.rx * tFall, d.ry * tFall, d.rz * tFall);
      }
    } else {
      for (const d of hazards.debris) {
        d.mesh.visible = false;
      }
    }

    // 8. Living World motion: cheering crowd figures, waving flags, spinning radar, perimeter traffic
    const cheerBoost = ctx.beat === "payoff" ? 2.4 : ctx.beat === "escalation" ? 1.5 : 1.0;
    for (const ch of hazards.crowd) {
      const bounce = Math.abs(Math.sin(ctx.timeSec * 5.2 * cheerBoost + ch.phase)) * 0.16 * cheerBoost;
      ch.figure.position.y = ch.baseY + bounce;
      const wave = Math.sin(ctx.timeSec * 7.5 * cheerBoost + ch.phase * 1.4) * 0.55;
      ch.leftArm.rotation.x = -0.8 + wave;
      ch.rightArm.rotation.x = 0.8 - wave;
    }

    for (const fl of hazards.flags) {
      fl.mesh.rotation.y = fl.baseRotY + Math.sin(ctx.timeSec * 4.5 + fl.phase) * 0.18;
      fl.mesh.rotation.z = Math.cos(ctx.timeSec * 3.8 + fl.phase) * 0.05;
    }

    if (hazards.radarDish) {
      hazards.radarDish.rotation.y = ctx.timeSec * 1.4;
    }

    for (const bt of hazards.bgTraffic) {
      const ang = (bt.phaseOffset + ctx.timeSec * bt.speed) * Math.PI * 2;
      const cx = 24 + Math.cos(ang) * bt.radius;
      const cz = Math.sin(ang) * bt.radius;
      bt.mesh.position.set(cx, -0.1, cz);
      bt.mesh.rotation.y = -ang;
    }
  };

  return {
    group: root,
    update,
    sampleTrack: (u: number, lateralOffset = 0) => curve.sampleTrack(u, lateralOffset),
    getLocations: () => curve.getLocations(),
    dispose: () => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      });
    },
  };
};
