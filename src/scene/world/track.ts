import * as THREE from "three";
import type { TrackSample, Vec3, WorldLocations } from "../types";
import { makeToonMesh } from "./materials";

export const TRACK_HALF_WIDTH = 5.8;
export const LOOP_RADIUS = 11.5;
export const LOOP_U_START = 0.48;
export const LOOP_U_END = 0.72;
export const LOOP_ENTRY_X = 58.0;
export const LOOP_EXIT_X = 49.0;
export const LOOP_Z = -8.0;
export const TRACK_LENGTH_M = 365;

interface HermiteWaypoint {
  pos: THREE.Vector3;
  tan: THREE.Vector3;
  bankRad: number;
  widthHalf: number;
}

interface InternalSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3;
  bankRad: number;
  widthHalf: number;
  isLoop: boolean;
}

function smootherstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function smootherstepDeriv(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 30 * x * x * (x - 1) * (x - 1);
}

function evalHermite(
  a: HermiteWaypoint,
  b: HermiteWaypoint,
  t: number,
  tangentScale = 1
): { pos: THREE.Vector3; tan: THREE.Vector3; bankRad: number; widthHalf: number } {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const dh00 = 6 * t2 - 6 * t;
  const dh10 = 3 * t2 - 4 * t + 1;
  const dh01 = -6 * t2 + 6 * t;
  const dh11 = 3 * t2 - 2 * t;

  const dist = a.pos.distanceTo(b.pos) * tangentScale;
  const m0 = a.tan.clone().normalize().multiplyScalar(dist);
  const m1 = b.tan.clone().normalize().multiplyScalar(dist);

  const pos = new THREE.Vector3()
    .addScaledVector(a.pos, h00)
    .addScaledVector(m0, h10)
    .addScaledVector(b.pos, h01)
    .addScaledVector(m1, h11);

  const tan = new THREE.Vector3()
    .addScaledVector(a.pos, dh00)
    .addScaledVector(m0, dh10)
    .addScaledVector(b.pos, dh01)
    .addScaledVector(m1, dh11)
    .normalize();

  const s = smootherstep(t);
  return {
    pos,
    tan,
    bankRad: THREE.MathUtils.lerp(a.bankRad, b.bankRad, s),
    widthHalf: THREE.MathUtils.lerp(a.widthHalf, b.widthHalf, s),
  };
}

function samplePiecewiseHermite(
  waypoints: HermiteWaypoint[],
  tNorm: number
): { pos: THREE.Vector3; tan: THREE.Vector3; bankRad: number; widthHalf: number } {
  const segCount = waypoints.length - 1;
  const scaled = Math.max(0, Math.min(segCount - 1e-6, tNorm * segCount));
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  return evalHermite(waypoints[idx], waypoints[idx + 1], localT, 0.92);
}

const PRE_LOOP_WAYPOINTS: HermiteWaypoint[] = [
  { pos: new THREE.Vector3(0, 0, 0), tan: new THREE.Vector3(0, 0, 1), bankRad: 0, widthHalf: 5.8 },
  { pos: new THREE.Vector3(0, 0, 26), tan: new THREE.Vector3(0, 0, 1), bankRad: 0, widthHalf: 5.8 },
  { pos: new THREE.Vector3(2, 0, 46), tan: new THREE.Vector3(0.32, 0, 0.95), bankRad: 0.08, widthHalf: 5.8 },
  { pos: new THREE.Vector3(22, 0, 62), tan: new THREE.Vector3(0.95, 0, 0.3), bankRad: 0.16, widthHalf: 5.8 },
  { pos: new THREE.Vector3(44, 0, 56), tan: new THREE.Vector3(0.82, 0, -0.57), bankRad: -0.06, widthHalf: 5.4 },
  { pos: new THREE.Vector3(56, 0, 42), tan: new THREE.Vector3(0.45, 0, -0.89), bankRad: 0.06, widthHalf: 5.1 },
  { pos: new THREE.Vector3(62, 0, 24), tan: new THREE.Vector3(0.0, 0, -1), bankRad: 0, widthHalf: 4.8 },
  { pos: new THREE.Vector3(59, 0, 8), tan: new THREE.Vector3(-0.12, 0, -0.99), bankRad: 0, widthHalf: 4.0 },
  { pos: new THREE.Vector3(LOOP_ENTRY_X, 0, LOOP_Z), tan: new THREE.Vector3(0, 0, -1), bankRad: 0, widthHalf: 3.5 },
];

const POST_LOOP_WAYPOINTS: HermiteWaypoint[] = [
  { pos: new THREE.Vector3(LOOP_EXIT_X, 0, LOOP_Z), tan: new THREE.Vector3(0, 0, -1), bankRad: 0, widthHalf: 3.5 },
  { pos: new THREE.Vector3(49.5, 0, -32), tan: new THREE.Vector3(-0.08, 0, -0.99), bankRad: 0.06, widthHalf: 5.1 },
  { pos: new THREE.Vector3(38, 0, -56), tan: new THREE.Vector3(-0.82, 0, -0.57), bankRad: 0.24, widthHalf: 5.8 },
  { pos: new THREE.Vector3(16, 0, -64), tan: new THREE.Vector3(-0.98, 0, 0.2), bankRad: 0.26, widthHalf: 5.8 },
  { pos: new THREE.Vector3(2, 0, -48), tan: new THREE.Vector3(-0.24, 0, 0.97), bankRad: 0.12, widthHalf: 5.8 },
  { pos: new THREE.Vector3(0, 0, -28), tan: new THREE.Vector3(0, 0, 1), bankRad: 0, widthHalf: 5.8 },
  { pos: new THREE.Vector3(0, 0, -14), tan: new THREE.Vector3(0, 0, 1), bankRad: 0, widthHalf: 5.8 },
  { pos: new THREE.Vector3(0, 0, 0), tan: new THREE.Vector3(0, 0, 1), bankRad: 0, widthHalf: 5.8 },
];

function evaluateAnalyticalTrack(uRaw: number): InternalSample {
  const u = ((uRaw % 1) + 1) % 1;

  if (u < LOOP_U_START) {
    const t = u / LOOP_U_START;
    const { pos, tan, bankRad, widthHalf } = samplePiecewiseHermite(PRE_LOOP_WAYPOINTS, t);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const rightFlat = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    const up = worldUp
      .clone()
      .addScaledVector(rightFlat, -Math.sin(bankRad))
      .normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    return { position: pos, tangent: tan, up, right, bankRad, widthHalf, isLoop: false };
  }

  if (u <= LOOP_U_END) {
    const t = (u - LOOP_U_START) / (LOOP_U_END - LOOP_U_START);
    const theta = t * Math.PI * 2;
    const shift = LOOP_EXIT_X - LOOP_ENTRY_X; // -4.5m helical clearance

    const x = LOOP_ENTRY_X + shift * smootherstep(t);
    const y = LOOP_RADIUS * (1 - Math.cos(theta));
    const z = LOOP_Z - LOOP_RADIUS * Math.sin(theta);

    const dx = shift * smootherstepDeriv(t);
    const dy = LOOP_RADIUS * 2 * Math.PI * Math.sin(theta);
    const dz = -LOOP_RADIUS * 2 * Math.PI * Math.cos(theta);
    const tan = new THREE.Vector3(dx, dy, dz).normalize();

    // Inward loop normal points toward loop center (y = R, z = LOOP_Z)
    const rawUp = new THREE.Vector3(0, Math.cos(theta), Math.sin(theta));
    rawUp.addScaledVector(tan, -rawUp.dot(tan)).normalize();
    const right = new THREE.Vector3().crossVectors(tan, rawUp).normalize();

    return {
      position: new THREE.Vector3(x, y, z),
      tangent: tan,
      up: rawUp,
      right,
      bankRad: 0,
      widthHalf: 3.5,
      isLoop: true,
    };
  }

  const t = (u - LOOP_U_END) / (1 - LOOP_U_END);
  const { pos, tan, bankRad, widthHalf } = samplePiecewiseHermite(POST_LOOP_WAYPOINTS, t);
  const worldUp = new THREE.Vector3(0, 1, 0);
  const rightFlat = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
  const up = worldUp
    .clone()
    .addScaledVector(rightFlat, -Math.sin(bankRad))
    .normalize();
  const right = new THREE.Vector3().crossVectors(tan, up).normalize();
  return { position: pos, tangent: tan, up, right, bankRad, widthHalf, isLoop: false };
}

export class RaceTrackCurve {
  private readonly samples: InternalSample[];
  private readonly count = 720;

  constructor() {
    this.samples = [];
    for (let i = 0; i < this.count; i++) {
      this.samples.push(evaluateAnalyticalTrack(i / this.count));
    }
  }

  sampleInternal(uRaw: number): InternalSample {
    const u = ((uRaw % 1) + 1) % 1;
    const f = u * this.count;
    const i0 = Math.floor(f) % this.count;
    const i1 = (i0 + 1) % this.count;
    const alpha = f - Math.floor(f);

    const a = this.samples[i0];
    const b = this.samples[i1];

    const position = a.position.clone().lerp(b.position, alpha);
    const tangent = a.tangent.clone().lerp(b.tangent, alpha).normalize();
    const up = a.up.clone().lerp(b.up, alpha);
    up.addScaledVector(tangent, -up.dot(tangent)).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

    return {
      position,
      tangent,
      up,
      right,
      bankRad: THREE.MathUtils.lerp(a.bankRad, b.bankRad, alpha),
      widthHalf: THREE.MathUtils.lerp(a.widthHalf, b.widthHalf, alpha),
      isLoop: alpha < 0.5 ? a.isLoop : b.isLoop,
    };
  }

  sampleTrack(u: number, lateralOffset = 0): TrackSample {
    const s = this.sampleInternal(u);
    const p = s.position.clone().addScaledVector(s.right, lateralOffset);
    return {
      position: [p.x, p.y, p.z],
      tangent: [s.tangent.x, s.tangent.y, s.tangent.z],
      up: [s.up.x, s.up.y, s.up.z],
      bankRad: s.bankRad,
    };
  }

  getLocations(): WorldLocations {
    const at = (u: number, lat = 0): Vec3 => this.sampleTrack(u, lat).position;
    return {
      startGrid: at(0.0, 0),
      pitLane: [12.5, 0, 12.0],
      chicane: at(0.28, 0),
      loopEntry: at(LOOP_U_START, 0),
      loopApex: at((LOOP_U_START + LOOP_U_END) * 0.5, 0),
      rampLaunch: at(0.415, 0),
      finishLine: at(0.955, 0),
    };
  }

  getSamples(): readonly InternalSample[] {
    return this.samples;
  }
}

function buildRibbonStripGeometry(
  samples: readonly InternalSample[],
  startIdx: number,
  endIdx: number,
  leftOffsetScale: number,
  rightOffsetScale: number,
  yOffset: number,
  thickness: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const segCount = endIdx - startIdx;
  for (let i = 0; i <= segCount; i++) {
    const idx = (startIdx + i) % samples.length;
    const s = samples[idx];
    const pL = s.position
      .clone()
      .addScaledVector(s.right, -s.widthHalf * leftOffsetScale)
      .addScaledVector(s.up, yOffset);
    const pR = s.position
      .clone()
      .addScaledVector(s.right, s.widthHalf * rightOffsetScale)
      .addScaledVector(s.up, yOffset);
    const pLBot = pL.clone().addScaledVector(s.up, -thickness);
    const pRBot = pR.clone().addScaledVector(s.up, -thickness);

    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z, pLBot.x, pLBot.y, pLBot.z, pRBot.x, pRBot.y, pRBot.z);

    // Subtle striped color on vertex color attribute
    const stripe = i % 4 < 2 ? 1.0 : 0.88;
    for (let k = 0; k < 4; k++) {
      colors.push(stripe, stripe, stripe);
    }
  }

  for (let i = 0; i < segCount; i++) {
    const b0 = i * 4;
    const b1 = (i + 1) * 4;
    // Top face (+up normal)
    indices.push(b0, b0 + 1, b1, b0 + 1, b1 + 1, b1);
    // Bottom face (-up normal)
    indices.push(b0 + 2, b1 + 2, b0 + 3, b0 + 3, b1 + 2, b1 + 3);
    // Left side wall (-right outward normal)
    indices.push(b0, b1, b0 + 2, b0 + 2, b1, b1 + 2);
    // Right side wall (+right outward normal)
    indices.push(b0 + 1, b0 + 3, b1 + 1, b0 + 3, b1 + 3, b1 + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the continuous 3D road deck, FIA curbs, striped toy loop track,
 * timber ramp, and multi-plane warm desert/meadow terrain & distant hills.
 */
export function buildTrackAndLandscape(
  curve: RaceTrackCurve,
  gradientMap: THREE.DataTexture
): THREE.Group {
  const group = new THREE.Group();
  group.name = "TrackAndLandscape";
  const samples = curve.getSamples();
  const n = samples.length;

  // 1. Warm muted landscape base (terracotta-ochre desert floor + muted sage-olive aprons; green never dominant)
  const floorGeo = new THREE.PlaneGeometry(460, 460);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = makeToonMesh(floorGeo, "#c7ad87", gradientMap, {
    receiveShadow: true,
    castShadow: false,
  });
  floorMesh.position.y = -0.34;
  group.add(floorMesh);

  // Subtle infield meadow patch strictly inside track circuit
  const infieldGeo = new THREE.CircleGeometry(24, 32);
  infieldGeo.rotateX(-Math.PI / 2);
  const infieldMesh = makeToonMesh(infieldGeo, "#939660", gradientMap, {
    receiveShadow: true,
    castShadow: false,
  });
  infieldMesh.position.set(27, -0.3, 0);
  infieldMesh.scale.set(0.95, 1, 1.35);
  group.add(infieldMesh);

  // Layered rolling hills & flat-top mesas circling the horizon (no pointy pyramids)
  const ridgeBands = [
    { dist: 112, count: 16, hMin: 7, hVar: 4, rMin: 22, rVar: 8, color: "#c29c75", mesa: false },
    { dist: 144, count: 18, hMin: 11, hVar: 6, rMin: 28, rVar: 10, color: "#ab886b", mesa: true },
    { dist: 174, count: 20, hMin: 15, hVar: 7, rMin: 34, rVar: 12, color: "#967a68", mesa: false },
  ];
  for (let b = 0; b < ridgeBands.length; b++) {
    const band = ridgeBands[b];
    for (let i = 0; i < band.count; i++) {
      const ang = ((i + b * 0.45) / band.count) * Math.PI * 2;
      const dist = band.dist + ((i % 3) - 1) * 7;
      const h = band.hMin + ((i * 7 + b * 3) % 5) * (band.hVar / 4);
      const r = band.rMin + ((i * 5 + b) % 4) * (band.rVar / 3);
      const hillGeo = band.mesa
        ? new THREE.CylinderGeometry(r * 0.58, r, h, 10)
        : new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const hill = makeToonMesh(hillGeo, band.color, gradientMap, {
        castShadow: false,
        receiveShadow: false,
      });
      hill.position.set(
        Math.cos(ang) * dist + 24,
        band.mesa ? h * 0.44 - 0.5 : -0.45,
        Math.sin(ang) * dist
      );
      if (band.mesa) {
        hill.scale.set(1.45, 1, 0.85);
      } else {
        hill.scale.set(1.5, h / r, 0.9);
      }
      hill.rotation.y = ang + Math.PI * 0.5;
      group.add(hill);
    }
  }

  // 2. Main asphalt ribbon (entire circuit outside the loop, plus dark underside support)
  const loopStartIdx = Math.floor(LOOP_U_START * n);
  const loopEndIdx = Math.ceil(LOOP_U_END * n);

  const preRoadGeo = buildRibbonStripGeometry(samples, 0, loopStartIdx, 1, 1, 0.05, 0.24);
  const preRoadMesh = new THREE.Mesh(
    preRoadGeo,
    new THREE.MeshToonMaterial({ color: "#4d4957", gradientMap, vertexColors: true })
  );
  preRoadMesh.castShadow = false;
  preRoadMesh.receiveShadow = true;
  group.add(preRoadMesh);

  const postRoadGeo = buildRibbonStripGeometry(samples, loopEndIdx, n, 1, 1, 0.05, 0.24);
  const postRoadMesh = new THREE.Mesh(
    postRoadGeo,
    new THREE.MeshToonMaterial({ color: "#4d4957", gradientMap, vertexColors: true })
  );
  postRoadMesh.castShadow = false;
  postRoadMesh.receiveShadow = true;
  group.add(postRoadMesh);

  // FIA curbs on left and right edges (alternating terracotta-red & cream chunks)
  const addCurbs = (fromIdx: number, toIdx: number) => {
    const curbGeo = new THREE.BoxGeometry(0.65, 0.09, 1.5);
    const redMat = new THREE.MeshToonMaterial({ color: "#c24c42", gradientMap });
    const creamMat = new THREE.MeshToonMaterial({ color: "#efe6d4", gradientMap });
    const redMatrices: THREE.Matrix4[] = [];
    const creamMatrices: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const basis = new THREE.Matrix4();

    for (let i = fromIdx; i < toIdx; i += 3) {
      const s = samples[i % n];
      const leftAxis = new THREE.Vector3().crossVectors(s.up, s.tangent).normalize();
      basis.makeBasis(leftAxis, s.up, s.tangent);

      for (const side of [-1, 1]) {
        const pos = s.position
          .clone()
          .addScaledVector(s.right, side * (s.widthHalf + 0.3))
          .addScaledVector(s.up, 0.06);
        m.copy(basis).setPosition(pos);
        if ((Math.floor(i / 3) + (side > 0 ? 1 : 0)) % 2 === 0) {
          redMatrices.push(m.clone());
        } else {
          creamMatrices.push(m.clone());
        }
      }
    }

    const redInst = new THREE.InstancedMesh(curbGeo, redMat, redMatrices.length);
    const creamInst = new THREE.InstancedMesh(curbGeo, creamMat, creamMatrices.length);
    redMatrices.forEach((mat, idx) => redInst.setMatrixAt(idx, mat));
    creamMatrices.forEach((mat, idx) => creamInst.setMatrixAt(idx, mat));
    redInst.castShadow = false;
    creamInst.castShadow = false;
    redInst.receiveShadow = true;
    creamInst.receiveShadow = true;
    group.add(redInst, creamInst);
  };
  addCurbs(0, loopStartIdx - 3);
  addCurbs(loopEndIdx + 3, n);

  // Dashed center line markers along non-loop road
  const dashGeo = new THREE.BoxGeometry(0.24, 0.04, 1.6);
  const dashMat = new THREE.MeshToonMaterial({ color: "#ede2cc", gradientMap });
  const dashMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < n; i += 6) {
    if (i >= loopStartIdx - 2 && i <= loopEndIdx + 2) continue;
    const s = samples[i];
    const leftAxis = new THREE.Vector3().crossVectors(s.up, s.tangent).normalize();
    const m = new THREE.Matrix4().makeBasis(leftAxis, s.up, s.tangent);
    const pos = s.position.clone().addScaledVector(s.up, 0.065);
    m.setPosition(pos);
    dashMatrices.push(m);
  }
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashMatrices.length);
  dashInst.castShadow = false;
  dashInst.receiveShadow = true;
  dashMatrices.forEach((mat, idx) => dashInst.setMatrixAt(idx, mat));
  group.add(dashInst);

  // 3. Giant 50-ft Toy Stunt Loop: wooden-striped grip deck + raised orange-ochre guard rails + support trusses
  const loopDeckGeo = buildRibbonStripGeometry(
    samples,
    loopStartIdx,
    loopEndIdx,
    1.0,
    1.0,
    0.05,
    0.32
  );
  const loopDeckMesh = new THREE.Mesh(
    loopDeckGeo,
    new THREE.MeshToonMaterial({
      color: "#d9823b",
      gradientMap,
      vertexColors: true,
      side: THREE.DoubleSide,
    })
  );
  loopDeckMesh.castShadow = true;
  loopDeckMesh.receiveShadow = true;
  group.add(loopDeckMesh);

  // Prominent wooden grip ribs every step around the loop so "wooden stripes" are super readable!
  const ribGeo = new THREE.BoxGeometry(7.05, 0.14, 0.55);
  const ribMat = new THREE.MeshToonMaterial({ color: "#f1dfc2", gradientMap });
  const ribMatrices: THREE.Matrix4[] = [];
  for (let i = loopStartIdx; i <= loopEndIdx; i += 2) {
    const s = samples[i % n];
    const leftAxis = new THREE.Vector3().crossVectors(s.up, s.tangent).normalize();
    const m = new THREE.Matrix4().makeBasis(leftAxis, s.up, s.tangent);
    const pos = s.position.clone().addScaledVector(s.up, 0.085);
    m.setPosition(pos);
    ribMatrices.push(m);
  }
  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribMatrices.length);
  ribInst.castShadow = true;
  ribInst.receiveShadow = true;
  ribMatrices.forEach((mat, idx) => ribInst.setMatrixAt(idx, mat));
  group.add(ribInst);

  // Raised side rails along the stunt loop
  for (const side of [-1, 1]) {
    const railGeo = buildRibbonStripGeometry(
      samples,
      loopStartIdx,
      loopEndIdx,
      side < 0 ? 1.04 : -0.92,
      side < 0 ? -0.92 : 1.04,
      0.55,
      0.58
    );
    const railMesh = new THREE.Mesh(
      railGeo,
      new THREE.MeshToonMaterial({ color: "#c94e3f", gradientMap, side: THREE.DoubleSide })
    );
    railMesh.castShadow = true;
    group.add(railMesh);
  }

  // Steel A-frame support pillars holding up the 50-ft loop
  const pillarPositions: [number, number, number][] = [
    [LOOP_ENTRY_X + 4.4, 11.5, LOOP_Z - LOOP_RADIUS - 0.6],
    [LOOP_EXIT_X - 4.4, 11.5, LOOP_Z - LOOP_RADIUS - 0.6],
    [LOOP_ENTRY_X + 4.4, 11.5, LOOP_Z + LOOP_RADIUS + 0.6],
    [LOOP_EXIT_X - 4.4, 11.5, LOOP_Z + LOOP_RADIUS + 0.6],
  ];
  for (const [px, ph, pz] of pillarPositions) {
    const post = makeToonMesh(
      new THREE.CylinderGeometry(0.45, 0.6, ph * 1.4, 8),
      "#6f7787",
      gradientMap,
      { addEdges: true }
    );
    post.position.set(px, ph * 0.7, pz);
    group.add(post);
  }
  // Crossbeam under loop apex sides
  for (const zSide of [LOOP_Z - LOOP_RADIUS - 0.6, LOOP_Z + LOOP_RADIUS + 0.6]) {
    const beam = makeToonMesh(
      new THREE.BoxGeometry(18.2, 0.75, 0.75),
      "#d9823b",
      gradientMap,
      { addEdges: true }
    );
    beam.position.set((LOOP_ENTRY_X + LOOP_EXIT_X) * 0.5, 11.5, zSide);
    group.add(beam);
  }

  // 4. Timber Ramp wedge at u = 0.415 (rampLaunch)
  const rampSample = curve.sampleInternal(0.415);
  const rampGroup = new THREE.Group();
  const rampLeft = new THREE.Vector3().crossVectors(rampSample.up, rampSample.tangent).normalize();
  const rampBasis = new THREE.Matrix4().makeBasis(rampLeft, rampSample.up, rampSample.tangent);
  rampGroup.position.copy(rampSample.position);
  rampGroup.quaternion.setFromRotationMatrix(rampBasis);

  // Wedge geometry built from tilted timber deck + side planks
  const rampDeck = makeToonMesh(
    new THREE.BoxGeometry(6.8, 0.3, 6.2),
    "#c98445",
    gradientMap,
    { addEdges: true }
  );
  rampDeck.position.set(0, 0.68, 0);
  rampDeck.rotation.x = -0.22; // tilts upward along +Z (forward tangent)
  rampGroup.add(rampDeck);

  const rampStripe = makeToonMesh(
    new THREE.BoxGeometry(6.2, 0.06, 0.8),
    "#f2dfbe",
    gradientMap
  );
  rampStripe.position.set(0, 1.32, 2.2);
  rampStripe.rotation.x = -0.22;
  rampGroup.add(rampStripe);
  group.add(rampGroup);

  // 5. Checkered Start/Finish Line paint strip on the home straight at finishLine (u = 0.955) & startGrid (u = 0.0)
  const finishSample = curve.sampleInternal(0.955);
  const checkerGroup = new THREE.Group();
  checkerGroup.position.copy(finishSample.position).add(new THREE.Vector3(0, 0.075, 0));
  const sqGeo = new THREE.PlaneGeometry(1.16, 1.16);
  sqGeo.rotateX(-Math.PI / 2);
  const blackMat = new THREE.MeshToonMaterial({ color: "#2d2836", gradientMap });
  const whiteMat = new THREE.MeshToonMaterial({ color: "#f2ece1", gradientMap });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      const sq = new THREE.Mesh(sqGeo, (row + col) % 2 === 0 ? blackMat : whiteMat);
      sq.position.set((col - 4.5) * 1.16, 0, (row - 0.5) * 1.16);
      sq.receiveShadow = true;
      checkerGroup.add(sq);
    }
  }
  group.add(checkerGroup);

  return group;
}
