import * as THREE from "three";
import type {
  CharacterId,
  CharacterVisualOverride,
  CreateRaceCastFn,
  RaceCastHandle,
  SceneFrameContext,
} from "./types";
import {
  CANVAS_H,
  CANVAS_W,
  SOLES_Y,
  computeBoilPhase,
  computeStridePhase,
  computeTalkPhase,
  evaluateBlinkState,
  renderCharacterToCanvas,
  resolveCharacterSpecs,
} from "./expressions";

export type { CharacterVisualOverride } from "./types";

export const CHARACTER_IDS: readonly CharacterId[] = [
  "underdog",
  "rival",
  "steward",
  "crew1",
  "crew2",
] as const;

/** World-space height of the 600x1000 cutout billboard (~1.96m character body). */
export const BILLBOARD_HEIGHT_M = 2.35;
export const BILLBOARD_WIDTH_M = BILLBOARD_HEIGHT_M * (CANVAS_W / CANVAS_H);

/**
 * Generates a soft dark-plum contact ambient-occlusion texture for character grounding.
 */
function createContactShadowTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([36, 23, 38, 128]);
    const fallback = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    fallback.needsUpdate = true;
    return fallback;
  }

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.48);
    grad.addColorStop(0, "rgba(36, 23, 38, 0.54)");
    grad.addColorStop(0.55, "rgba(36, 23, 38, 0.28)");
    grad.addColorStop(1, "rgba(36, 23, 38, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPlaceholderTexture(): THREE.DataTexture {
  const data = new Uint8Array([246, 244, 238, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface CharacterRigNode {
  id: CharacterId;
  index: number;
  root: THREE.Group;
  billboardPivot: THREE.Group;
  leanPivot: THREE.Group;
  billboardMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  aoShadowMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  sunTailMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  canvas: HTMLCanvasElement | null;
  ctx2d: CanvasRenderingContext2D | null;
  texture: THREE.Texture;
  lastRenderKey: string;
}

/**
 * Creates the 2D-in-3D cartoon cutout cast system (@RicksClips3000 aesthetic).
 * Accepts optional per-character visual overrides for episode reuse.
 * All updates are 100% deterministic from SceneFrameContext.
 */
export const createRaceCast: CreateRaceCastFn = (
  overrides?: Partial<Record<CharacterId, CharacterVisualOverride>>
): RaceCastHandle => {
  const resolvedSpecs = resolveCharacterSpecs(overrides);
  const group = new THREE.Group();
  group.name = "RaceCast";

  const sharedBillboardGeo = new THREE.PlaneGeometry(
    BILLBOARD_WIDTH_M,
    BILLBOARD_HEIGHT_M
  );
  // Shift plane so local y = 0 aligns exactly with character soles (y = 975 / 1000)
  const solesOffsetFromBottom = (CANVAS_H - SOLES_Y) / CANVAS_H;
  sharedBillboardGeo.translate(
    0,
    BILLBOARD_HEIGHT_M * (0.5 - solesOffsetFromBottom),
    0
  );

  const sharedAoGeo = new THREE.PlaneGeometry(1.18, 0.72);
  const sharedTailGeo = new THREE.PlaneGeometry(1.45, 0.56);
  // Anchor tail near character feet so rotation extends away from the sun
  sharedTailGeo.translate(0.52, 0, 0);

  const contactShadowTex = createContactShadowTexture();
  const sharedAoMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const sharedTailMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.44,
  });

  const daylightTint = new THREE.Color("#ffffff");
  const goldenTint = new THREE.Color("#fff1dc");
  const workingTint = new THREE.Color("#ffffff");

  const rigs: CharacterRigNode[] = CHARACTER_IDS.map((id, index) => {
    const root = new THREE.Group();
    root.name = `Cast_${id}`;

    const aoShadowMesh = new THREE.Mesh(sharedAoGeo, sharedAoMat);
    aoShadowMesh.name = `CastAO_${id}`;
    aoShadowMesh.rotation.x = -Math.PI / 2;
    aoShadowMesh.position.y = 0.014;
    aoShadowMesh.renderOrder = 1;
    aoShadowMesh.userData.noInk = true;
    root.add(aoShadowMesh);

    const sunTailMesh = new THREE.Mesh(sharedTailGeo, sharedTailMat);
    sunTailMesh.name = `CastSunTail_${id}`;
    sunTailMesh.rotation.x = -Math.PI / 2;
    sunTailMesh.position.y = 0.012;
    sunTailMesh.renderOrder = 1;
    sunTailMesh.userData.noInk = true;
    root.add(sunTailMesh);

    const billboardPivot = new THREE.Group();
    billboardPivot.name = `CastBillboardPivot_${id}`;
    root.add(billboardPivot);

    const leanPivot = new THREE.Group();
    leanPivot.name = `CastLeanPivot_${id}`;
    billboardPivot.add(leanPivot);

    let canvas: HTMLCanvasElement | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;
    let texture: THREE.Texture;

    if (typeof document !== "undefined") {
      canvas = document.createElement("canvas");
      canvas.width = CANVAS_W;
      canvas.height = CANVAS_H;
      ctx2d = canvas.getContext("2d");
      const canvasTex = new THREE.CanvasTexture(canvas);
      canvasTex.colorSpace = THREE.SRGBColorSpace;
      canvasTex.minFilter = THREE.LinearMipmapLinearFilter;
      canvasTex.magFilter = THREE.LinearFilter;
      canvasTex.anisotropy = 4;
      texture = canvasTex;
    } else {
      texture = createPlaceholderTexture();
    }

    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: true,
      toneMapped: false,
    });

    const billboardMesh = new THREE.Mesh(sharedBillboardGeo, mat);
    billboardMesh.name = `CastSprite_${id}`;
    billboardMesh.userData.noInk = true;
    billboardMesh.renderOrder = 2;
    leanPivot.add(billboardMesh);

    group.add(root);

    const rig: CharacterRigNode = {
      id,
      index,
      root,
      billboardPivot,
      leanPivot,
      billboardMesh,
      aoShadowMesh,
      sunTailMesh,
      canvas,
      ctx2d,
      texture,
      lastRenderKey: "",
    };

    // Initial default draw so first frame is never blank
    if (ctx2d) {
      renderCharacterToCanvas(
        ctx2d,
        {
          id,
          expression: "calm",
          blink: "open",
          talking: false,
          talkPhase: 0,
          boilPhase: 0,
          stridePhase: 0,
          bounceAmount: 0,
        },
        resolvedSpecs[id]
      );
      texture.needsUpdate = true;
      rig.lastRenderKey = "calm|open|0|0|0";
    }

    return rig;
  });

  function update(ctx: SceneFrameContext): void {
    const camPos = ctx.camera.position;
    const sunX = ctx.lighting.sunPosition[0];
    const sunZ = ctx.lighting.sunPosition[2];
    const tailAngle = Math.atan2(sunZ, -sunX);
    const boilPhase = computeBoilPhase(ctx.frame);

    workingTint.copy(daylightTint).lerp(goldenTint, ctx.lighting.goldenMix);

    for (const rig of rigs) {
      const state = ctx.cast[rig.id];
      if (!state || !state.visible) {
        rig.root.visible = false;
        continue;
      }

      rig.root.visible = true;
      const charScale = state.scale ?? 1;
      rig.root.position.set(state.position[0], state.position[1], state.position[2]);
      rig.root.scale.setScalar(charScale);

      // Face camera position with grounded yaw + clamped pitch so feet never clip floor
      const dx = camPos[0] - state.position[0];
      const dy = camPos[1] - state.position[1];
      const dz = camPos[2] - state.position[2];
      const horizDist = Math.max(0.001, Math.hypot(dx, dz));
      const yaw = Math.atan2(dx, dz);
      const camPitch = Math.atan2(dy - 1.0, horizDist);
      const clampedPitch = -THREE.MathUtils.clamp(camPitch * 0.32, -0.22, 0.25);

      rig.billboardPivot.rotation.order = "YXZ";
      rig.billboardPivot.rotation.y = yaw;
      rig.billboardPivot.rotation.x = clampedPitch;

      // Mirror horizontally via flipX; lean forward in facing direction
      const flipSign = state.flipX ? -1 : 1;
      rig.billboardMesh.scale.x = flipSign;
      rig.leanPivot.rotation.z = THREE.MathUtils.degToRad(-state.leanDeg * flipSign);

      // Walk/idle bounce & volume-preserving squash-and-stretch (sx * sy = 1)
      const bounceAmt = Math.max(0, state.bounceAmount);
      const walkBob =
        Math.abs(Math.sin(state.bouncePhase)) * bounceAmt * 0.11;
      const breath =
        Math.sin(state.bouncePhase * 0.8 + rig.index * 1.1) *
        0.016 *
        Math.max(0, 1 - bounceAmt * 0.5);
      const talkPop = state.talking
        ? Math.abs(Math.sin(ctx.timeSec * 14)) * 0.03
        : 0;
      const squashBounce =
        bounceAmt * Math.cos(state.bouncePhase * 2) * 0.025;
      const sy = THREE.MathUtils.clamp(
        1 + breath + talkPop - squashBounce,
        0.88,
        1.14
      );
      const sx = 1 / sy;
      rig.leanPivot.position.y = walkBob;
      rig.leanPivot.scale.set(sx, sy, 1);

      // Contact AO blob shrinks slightly during jump/walk apex; hide when dangling upside-down
      const grounded = Math.abs(state.leanDeg) <= 45;
      rig.aoShadowMesh.visible = grounded;
      rig.sunTailMesh.visible = grounded;
      const aoScale = Math.max(0.75, 1 - walkBob * 1.4);
      rig.aoShadowMesh.scale.set(aoScale, aoScale, 1);
      rig.sunTailMesh.rotation.z = tailAngle;

      // Harmonize billboard tint slightly with golden-hour pivot
      rig.billboardMesh.material.color.copy(workingTint);

      // Redraw Canvas2D texture only when visual state key changes
      if (rig.ctx2d) {
        const spec = resolvedSpecs[rig.id];
        const blink = evaluateBlinkState(ctx.timeSec, spec.blinkOffsetSec);
        const talkPhase = computeTalkPhase(ctx.frame, Boolean(state.talking));
        const stridePhase = computeStridePhase(state.bouncePhase, bounceAmt);
        const renderKey = `${state.expression}|${blink}|${talkPhase}|${boilPhase}|${stridePhase}`;

        if (renderKey !== rig.lastRenderKey) {
          renderCharacterToCanvas(
            rig.ctx2d,
            {
              id: rig.id,
              expression: state.expression,
              blink,
              talking: Boolean(state.talking),
              talkPhase,
              boilPhase,
              stridePhase,
              bounceAmount: bounceAmt,
            },
            spec
          );
          rig.texture.needsUpdate = true;
          rig.lastRenderKey = renderKey;
        }
      }
    }
  }

  function dispose(): void {
    sharedBillboardGeo.dispose();
    sharedAoGeo.dispose();
    sharedTailGeo.dispose();
    contactShadowTex.dispose();
    sharedAoMat.dispose();
    sharedTailMat.dispose();
    for (const rig of rigs) {
      rig.texture.dispose();
      rig.billboardMesh.material.dispose();
    }
  }

  return {
    group,
    update,
    dispose,
  };
};
