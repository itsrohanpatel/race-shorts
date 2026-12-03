import * as THREE from "three";
import type {
  CameraEval,
  CameraShot,
  LightingEval,
  StoryBeatId,
  Vec3,
} from "./types";

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function lerpColorHex(hexA: string, hexB: string, t: number): string {
  const cA = new THREE.Color(hexA);
  const cB = new THREE.Color(hexB);
  cA.lerp(cB, clamp01(t));
  return `#${cA.getHexString()}`;
}

/**
 * Converts azimuth/elevation angles (in degrees) to a directional light position.
 */
export function sunPositionFromAngles(
  azimuthDeg: number,
  elevationDeg: number,
  distance = 75
): Vec3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const cosEl = Math.cos(el);
  return [
    Math.sin(az) * cosEl * distance,
    Math.sin(el) * distance,
    Math.cos(az) * cosEl * distance,
  ];
}

/**
 * 3-step nearest-filtered cel-shading gradient map.
 * Keeps lowest shadow step at 110/255 (~0.43) so blacks are never crushed.
 */
export function createToonGradientMap(): THREE.DataTexture {
  const steps = new Uint8Array([112, 188, 255]);
  const tex = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Evaluates scene lighting from daylight (Hook/Setup/Mocker/Escalation)
 * into golden backlit cinema during the "You see," physics pivot & payoff.
 */
export function evaluateLighting(
  timeSec: number,
  pivotStartSec = 39.5,
  pivotTransitionSec = 2.4
): LightingEval {
  const rawMix = (timeSec - pivotStartSec) / Math.max(0.001, pivotTransitionSec);
  const goldenMix = smootherstep(rawMix);

  const az = lerp(75, 6, goldenMix);
  const el = lerp(48, 9, goldenMix);
  const sunPosition = sunPositionFromAngles(az, el, 80);

  return {
    goldenMix,
    sunPosition,
    sunColor: lerpColorHex("#fff6e3", "#ffd08a", goldenMix),
    sunIntensity: lerp(1.9, 2.35, goldenMix),
    ambientColor: lerpColorHex("#d8e4f5", "#7270b0", goldenMix),
    ambientIntensity: lerp(0.74, 0.58, goldenMix),
    hemiSkyColor: lerpColorHex("#88b8ef", "#ffb978", goldenMix),
    hemiGroundColor: lerpColorHex("#c9b091", "#444380", goldenMix),
    hemiIntensity: lerp(0.66, 0.62, goldenMix),
    skyTop: lerpColorHex("#3e7fd2", "#8a6f8a", goldenMix),
    skyBottom: lerpColorHex("#b8d0ec", "#ffc47c", goldenMix),
    fogColor: lerpColorHex("#b2cbe8", "#eab998", goldenMix),
    fogNear: lerp(55, 42, goldenMix),
    fogFar: lerp(175, 155, goldenMix),
    shadowTint: lerpColorHex("#5f6f92", "#444380", goldenMix),
    saturation: lerp(1.08, 1.12, goldenMix),
  };
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  update: (lighting: LightingEval) => void;
  dispose: () => void;
}

/**
 * Stylized vertical sky gradient dome with soft sun disc glow.
 * Renders unlit behind all 3D geometry without fog washout.
 */
export function createSkyDomeMesh(): SkyDomeHandle {
  const geometry = new THREE.SphereGeometry(260, 32, 20);
  const uniforms = {
    uSkyTop: { value: new THREE.Color("#3e7fd2") },
    uSkyBottom: { value: new THREE.Color("#b8d0ec") },
    uSunColor: { value: new THREE.Color("#fff6e3") },
    uSunDir: { value: new THREE.Vector3(0.6, 0.7, 0.2).normalize() },
    uGoldenMix: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSkyTop;
      uniform vec3 uSkyBottom;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uGoldenMix;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 0.85 + 0.15, 0.0, 1.0);
        vec3 sky = mix(uSkyBottom, uSkyTop, pow(h, 0.75));

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * (0.28 + 0.35 * uGoldenMix);
        float disc = smoothstep(0.996, 0.999, sunDot) * 0.75;
        vec3 col = sky + uSunColor * (halo + disc);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "SkyDome";
  mesh.frustumCulled = false;

  return {
    mesh,
    update(lighting: LightingEval) {
      uniforms.uSkyTop.value.set(lighting.skyTop);
      uniforms.uSkyBottom.value.set(lighting.skyBottom);
      uniforms.uSunColor.value.set(lighting.sunColor);
      uniforms.uSunDir.value
        .set(lighting.sunPosition[0], lighting.sunPosition[1], lighting.sunPosition[2])
        .normalize();
      uniforms.uGoldenMix.value = lighting.goldenMix;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Evaluates active camera shot with smootherstep glides, constant creeping push-in,
 * banking roll, and decaying impact flip-shake.
 */
export function evaluateCameraShot(
  shots: CameraShot[],
  timeSec: number,
  goldenMix: number
): CameraEval {
  let shot = shots[shots.length - 1];
  for (let i = 0; i < shots.length; i++) {
    if (timeSec >= shots[i].startTime && timeSec < shots[i].endTime) {
      shot = shots[i];
      break;
    }
  }
  if (timeSec < shots[0].startTime) {
    shot = shots[0];
  }

  const dur = Math.max(0.05, shot.endTime - shot.startTime);
  const rawT = clamp01((timeSec - shot.startTime) / dur);
  const eased = smootherstep(rawT);

  const pos = lerpVec3(shot.posStart, shot.posEnd, eased);
  const target = lerpVec3(shot.targetStart, shot.targetEnd, eased);

  // Constant creeping push-in so there are zero static holds (>= 4 frames)
  const pushFactor = (shot.pushInFactor ?? 0.045) * rawT;
  const dx = target[0] - pos[0];
  const dy = target[1] - pos[1];
  const dz = target[2] - pos[2];
  const pushedPos: Vec3 = [
    pos[0] + dx * pushFactor,
    pos[1] + dy * pushFactor,
    pos[2] + dz * pushFactor,
  ];

  let shakeX = 0;
  let shakeY = 0;
  let shakeRoll = 0;
  if (shot.shake) {
    const dt = timeSec - shot.shake.startTime;
    if (dt >= 0 && dt <= shot.shake.durationSec) {
      const decay = 1 - dt / shot.shake.durationSec;
      const envelope = decay * decay * shot.shake.amplitude;
      shakeX = Math.sin(dt * 48) * envelope;
      shakeY = Math.cos(dt * 62) * envelope * 0.8;
      shakeRoll = Math.sin(dt * 55) * envelope * 0.08;
    }
  }

  const rollDeg = lerp(shot.rollDegStart ?? 0, shot.rollDegEnd ?? 0, eased);
  const rollRad = THREE.MathUtils.degToRad(rollDeg) + shakeRoll;

  return {
    position: [pushedPos[0] + shakeX, pushedPos[1] + shakeY, pushedPos[2]],
    target,
    fov: shot.fov ?? 48,
    rollRad,
    shotId: shot.id,
    beat: shot.beat as StoryBeatId,
    goldenMix,
  };
}
