import * as THREE from "three";
import { AssetLibrary } from "./assets";
import { makeToonMesh } from "./materials";
import { RaceTrackCurve } from "./track";

export interface CountdownLightNodes {
  redBulbs: THREE.Mesh[];
  greenBulbs: THREE.Mesh[];
}

export interface CrowdSpectator {
  figure: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  baseY: number;
  phase: number;
}

export interface HazardHandles {
  banana: THREE.Group;
  bananaHome: THREE.Vector3;
  cones: {
    u: number;
    mesh: THREE.Group;
    home: THREE.Vector3;
    vx: number;
    vy: number;
    vz: number;
    spin: number;
  }[];
  debris: {
    mesh: THREE.Group;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
  }[];
  loopApexPos: THREE.Vector3;
  crowd: CrowdSpectator[];
  flags: { mesh: THREE.Group; baseRotY: number; phase: number }[];
  radarDish: THREE.Group | null;
  bgTraffic: { mesh: THREE.Group; phaseOffset: number; speed: number; radius: number }[];
  countdown: CountdownLightNodes;
}

export async function buildWorldSetpieces(
  assets: AssetLibrary,
  curve: RaceTrackCurve,
  gradientMap: THREE.DataTexture
): Promise<{ group: THREE.Group; handles: HazardHandles }> {
  const group = new THREE.Group();
  group.name = "WorldSetpieces";

  const [
    pitsGarage,
    pitsOffice,
    grandStandCovered,
    grandStand,
    overheadLights,
    gateFinish,
    barrierRed,
    barrierWhite,
    lightPostLarge,
    treeLarge,
    treeSmall,
    flagCheckers,
    flagGreen,
    flagRed,
    bannerRed,
    bannerGreen,
    billboard,
    billboardLow,
    tent,
    tentLong,
    pylon,
    radarEquipment,
    cameraProp,
    bananaBase,
    coneBase,
    deliveryTruck,
    ambulanceTruck,
    debrisBumper,
    debrisDoor,
    debrisDoorWindow,
    debrisTire,
    debrisSpoilerA,
    debrisSpoilerB,
    debrisBolt,
    debrisNut,
    debrisPlateA,
    debrisDrivetrain,
  ] = await Promise.all([
    assets.loadProp("models/racing-kit/Models/GLTF format/pitsGarage.glb", { targetHeight: 4.4 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/pitsOffice.glb", { targetHeight: 6.2 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/grandStandCovered.glb", { targetHeight: 6.4 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/grandStand.glb", { targetHeight: 5.0 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/overheadLights.glb", { targetWidth: 13.4 }),
    assets.loadProp("models/toy-car-kit/Models/GLB format/gate-finish.glb", { targetWidth: 13.6 }),
    // racing-kit barriers are 0.25x0.131x0.123 with long axis along X -> scale by targetHeight 0.78 & rotateY 90deg
    assets.loadProp("models/racing-kit/Models/GLTF format/barrierRed.glb", {
      targetHeight: 0.78,
      rotateY: Math.PI / 2,
    }),
    assets.loadProp("models/racing-kit/Models/GLTF format/barrierWhite.glb", {
      targetHeight: 0.78,
      rotateY: Math.PI / 2,
    }),
    assets.loadProp("models/racing-kit/Models/GLTF format/lightPostLarge.glb", { targetHeight: 6.5 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/treeLarge.glb", { targetHeight: 6.4 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/treeSmall.glb", { targetHeight: 4.2 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/flagCheckers.glb", { targetHeight: 4.4 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/flagGreen.glb", { targetHeight: 4.0 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/flagRed.glb", { targetHeight: 4.0 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/bannerTowerRed.glb", { targetHeight: 7.5 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/bannerTowerGreen.glb", { targetHeight: 7.5 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/billboard.glb", { targetHeight: 4.8 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/billboardLow.glb", { targetHeight: 2.8 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/tent.glb", { targetHeight: 3.4 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/tentLong.glb", { targetHeight: 3.6 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/pylon.glb", { targetHeight: 0.9 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/radarEquipment.glb", { targetHeight: 2.8 }),
    assets.loadProp("models/racing-kit/Models/GLTF format/camera_exclusive.glb", { targetHeight: 2.6 }),
    assets.loadProp("models/toy-car-kit/Models/GLB format/item-banana.glb", {
      targetWidth: 0.62,
      toon: { addSilhouetteHull: true, hullScale: 1.04 },
    }),
    assets.loadProp("models/car-kit/Models/GLB format/cone.glb", {
      targetHeight: 0.95,
      toon: { addSilhouetteHull: true, hullScale: 1.04 },
    }),
    assets.loadProp("models/car-kit/Models/GLB format/delivery.glb", { targetLength: 4.2 }),
    assets.loadProp("models/car-kit/Models/GLB format/ambulance.glb", { targetLength: 4.2 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-bumper.glb", { targetWidth: 1.55 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-door.glb", { targetWidth: 1.35 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-door-window.glb", { targetWidth: 1.3 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-tire.glb", { targetWidth: 0.95 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-spoiler-a.glb", { targetWidth: 1.5 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-spoiler-b.glb", { targetWidth: 1.4 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-bolt.glb", { targetWidth: 0.65 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-nut.glb", { targetWidth: 0.65 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-plate-a.glb", { targetWidth: 1.25 }),
    assets.loadProp("models/car-kit/Models/GLB format/debris-drivetrain.glb", { targetWidth: 1.3 }),
  ]);

  // 1. Pit Garages, Pit Control Office & Paddock Tents (right of start straight, x = +13.5..+20)
  for (let i = 0; i < 4; i++) {
    const g = pitsGarage.clone(true);
    g.position.set(13.5, 0, 8 + i * 6.2);
    g.rotation.y = -Math.PI / 2;
    group.add(g);
  }
  const office = pitsOffice.clone(true);
  office.position.set(13.8, 0, 1.5);
  office.rotation.y = -Math.PI / 2;
  group.add(office);

  const radarDish = radarEquipment.clone(true);
  radarDish.position.set(13.8, 6.1, 1.5);
  group.add(radarDish);

  // Pit paddock tents behind/beside pit row for richer depth
  const pTent1 = tentLong.clone(true);
  pTent1.position.set(19.5, 0, 14);
  pTent1.rotation.y = -Math.PI / 2;
  group.add(pTent1);

  const pTent2 = tent.clone(true);
  pTent2.position.set(15.2, 0, -6.5);
  pTent2.rotation.y = -Math.PI / 2;
  group.add(pTent2);

  // 2. Grandstands along left of home straight (x = -13.5, z = -12..+28) + stylized outlined crowd figures
  const crowd: CrowdSpectator[] = [];
  const crowdPalette = ["#e2725b", "#e8b44c", "#6ea8c9", "#5c9e82", "#9b72aa", "#d46a6a"];
  const capPalette = ["#c44e44", "#2c6ea8", "#e09f3e", "#3d8b6b", "#594a73"];
  const headGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const headOutlineGeo = new THREE.SphereGeometry(0.315, 12, 10);
  const torsoGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.56, 8);
  const capGeo = new THREE.CylinderGeometry(0.29, 0.30, 0.14, 10);
  const visorGeo = new THREE.BoxGeometry(0.24, 0.05, 0.28);
  const eyeGeo = new THREE.SphereGeometry(0.042, 6, 6);
  const armGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.42, 6);
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x241726, side: THREE.BackSide });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x241726 });

  const standConfigs = [
    { proto: grandStandCovered, z: -12, rows: 3 },
    { proto: grandStandCovered, z: -2, rows: 3 },
    { proto: grandStandCovered, z: 8, rows: 3 },
    { proto: grandStand, z: 18, rows: 3 },
    { proto: grandStand, z: 28, rows: 3 },
  ];

  standConfigs.forEach((sc, sIdx) => {
    const stand = sc.proto.clone(true);
    stand.position.set(-13.5, 0, sc.z);
    stand.rotation.y = Math.PI / 2;
    group.add(stand);

    for (let row = 0; row < sc.rows; row++) {
      for (let col = -3; col <= 3; col++) {
        if ((row + col + sIdx) % 3 === 0) continue;
        const idx = row * 7 + Math.abs(col) + sIdx;
        const shirtColor = crowdPalette[idx % crowdPalette.length];
        const capColor = capPalette[(idx + 2) % capPalette.length];

        const fig = new THREE.Group();
        const torso = makeToonMesh(torsoGeo, shirtColor, gradientMap, {
          addEdges: true,
          castShadow: false,
        });
        fig.add(torso);

        // Bean-shaped cream head + plum outline + dot eyes facing +X (toward track)
        const head = makeToonMesh(headGeo, "#f6f0e4", gradientMap, { castShadow: false });
        head.scale.set(0.95, 0.93, 1.05);
        head.position.y = 0.50;
        const headOutline = new THREE.Mesh(headOutlineGeo, inkMat);
        headOutline.scale.set(0.95, 0.93, 1.05);
        headOutline.position.y = 0.50;
        fig.add(head, headOutline);

        const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
        eyeL.position.set(0.24, 0.52, -0.09);
        const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
        eyeR.position.set(0.24, 0.52, 0.09);
        fig.add(eyeL, eyeR);

        // Racing cap on ~65% of spectators
        if (idx % 3 !== 0) {
          const cap = makeToonMesh(capGeo, capColor, gradientMap, {
            addEdges: true,
            castShadow: false,
          });
          cap.position.set(0, 0.69, 0);
          const visor = makeToonMesh(visorGeo, capColor, gradientMap, {
            addEdges: true,
            castShadow: false,
          });
          visor.position.set(0.22, 0.64, 0);
          fig.add(cap, visor);
        }

        // Waving arms
        const leftArm = makeToonMesh(armGeo, "#241726", gradientMap, { castShadow: false });
        leftArm.position.set(0.05, 0.22, -0.32);
        leftArm.rotation.x = -0.6;
        const rightArm = makeToonMesh(armGeo, "#241726", gradientMap, { castShadow: false });
        rightArm.position.set(0.05, 0.22, 0.32);
        rightArm.rotation.x = 0.6;
        fig.add(leftArm, rightArm);

        const x = -12.1 - row * 1.15;
        const y = 1.48 + row * 0.95;
        const z = sc.z + col * 1.1;
        fig.position.set(x, y, z);
        group.add(fig);

        crowd.push({
          figure: fig,
          leftArm,
          rightArm,
          baseY: y,
          phase: sIdx * 1.3 + row * 0.7 + col * 0.5,
        });
      }
    }
  });

  // 3. Overhead Start Lights spanning grid at z = +6.5
  const lightsGantry = overheadLights.clone(true);
  lightsGantry.position.set(0, 0, 6.5);
  group.add(lightsGantry);

  const redBulbs: THREE.Mesh[] = [];
  const greenBulbs: THREE.Mesh[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.32, 12, 10);
  for (let i = 0; i < 3; i++) {
    const bx = (i - 1) * 1.45;
    const redMat = new THREE.MeshStandardMaterial({
      color: "#4d1b1b",
      emissive: "#ff2a2a",
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    const rMesh = new THREE.Mesh(bulbGeo, redMat);
    rMesh.position.set(bx, 5.15, 6.2);
    group.add(rMesh);
    redBulbs.push(rMesh);

    const greenMat = new THREE.MeshStandardMaterial({
      color: "#1a4224",
      emissive: "#2ef064",
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    const gMesh = new THREE.Mesh(bulbGeo, greenMat);
    gMesh.position.set(bx, 4.45, 6.2);
    group.add(gMesh);
    greenBulbs.push(gMesh);
  }

  // 4. Checkered Finish Gate at finishLine (u = 0.955, z ≈ -16)
  const finishSample = curve.sampleInternal(0.955);
  const finishGate = gateFinish.clone(true);
  finishGate.position.copy(finishSample.position);
  finishGate.position.y -= 0.05;
  group.add(finishGate);

  // 5. Banner Towers, Flags, Billboards, Paddock Tents, Tire Stacks, Camera Towers
  const flags: HazardHandles["flags"] = [];
  const addFlag = (proto: THREE.Group, x: number, y: number, z: number, rotY: number, phase: number) => {
    const f = proto.clone(true);
    f.position.set(x, y, z);
    f.rotation.y = rotY;
    group.add(f);
    flags.push({ mesh: f, baseRotY: rotY, phase });
  };
  addFlag(flagCheckers, -7.8, 0, -16, 0.2, 0.0);
  addFlag(flagCheckers, 7.8, 0, -16, -0.2, 1.4);
  addFlag(flagGreen, -7.8, 0, 6.5, 0.3, 0.7);
  addFlag(flagRed, 7.8, 0, 6.5, -0.3, 2.1);
  addFlag(flagCheckers, 44.5, 0, -2.0, 0.5, 1.0);
  addFlag(flagGreen, 62.5, 0, -2.0, -0.4, 2.4);

  const bRed = bannerRed.clone(true);
  bRed.position.set(-10.5, 0, 38);
  bRed.rotation.y = 0.6;
  group.add(bRed);

  const bGreen = bannerGreen.clone(true);
  bGreen.position.set(44, 0, 66);
  bGreen.rotation.y = -2.2;
  group.add(bGreen);

  const cam1 = cameraProp.clone(true);
  cam1.position.set(38, 0, 38);
  cam1.rotation.y = 0.7;
  group.add(cam1);

  const cam2 = cameraProp.clone(true);
  cam2.position.set(36, 0, -18);
  cam2.rotation.y = 1.6;
  group.add(cam2);

  // Billboards & low sponsors along outer corners
  const bb1 = billboard.clone(true);
  bb1.position.set(22, 0, 72);
  bb1.rotation.y = Math.PI;
  group.add(bb1);

  const bb2 = billboard.clone(true);
  bb2.position.set(18, 0, -74);
  group.add(bb2);

  const bLow1 = billboardLow.clone(true);
  bLow1.position.set(66, 0, 48);
  bLow1.rotation.y = -2.4;
  group.add(bLow1);

  const bLow2 = billboardLow.clone(true);
  bLow2.position.set(58, 0, -48);
  bLow2.rotation.y = -0.8;
  group.add(bLow2);

  // Trackside paddock tents & pylons at Turn 1 & Chicane outer runoff
  const outTent1 = tent.clone(true);
  outTent1.position.set(48, 0, 68);
  outTent1.rotation.y = -2.7;
  group.add(outTent1);

  const outTent2 = tentLong.clone(true);
  outTent2.position.set(-18, 0, -34);
  outTent2.rotation.y = 1.1;
  group.add(outTent2);

  // Stylized red & cream tire stacks on corner apexes/runoffs
  const tireStackGeo = new THREE.TorusGeometry(0.42, 0.19, 8, 14);
  tireStackGeo.rotateX(Math.PI / 2);
  const addTireStack = (x: number, z: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const tire = makeToonMesh(
        tireStackGeo,
        k % 2 === 0 ? "#c44e44" : "#efe6d4",
        gradientMap,
        { addEdges: false }
      );
      tire.position.set(x, 0.19 + k * 0.36, z);
      group.add(tire);
    }
  };
  const tireSpots: [number, number, number][] = [
    [-8.5, 44, 3],
    [16, 70, 3],
    [34, 68, 2],
    [68, 36, 3],
    [69, 18, 2],
    [45, -59, 3],
    [10, -71, 3],
    [-9, -36, 2],
  ];
  for (const [tx, tz, c] of tireSpots) {
    addTireStack(tx, tz, c);
  }

  // Pylon markers near pit entry & ramp approach
  for (const [px, pz] of [[8.5, 32], [8.5, 36], [53, 12], [64, 12]] as const) {
    const p = pylon.clone(true);
    p.position.set(px, 0, pz);
    group.add(p);
  }

  // 6. Waist-high Trackside Barriers & Light Posts along outer perimeter (start after pit exit u=0.14)
  for (let i = 0; i < 720; i += 8) {
    const u = i / 720;
    if (u > 0.45 && u < 0.74) continue;
    const s = curve.sampleInternal(u);
    const leftAxis = new THREE.Vector3().crossVectors(s.up, s.tangent).normalize();
    const rotMat = new THREE.Matrix4().makeBasis(leftAxis, s.up, s.tangent);
    const q = new THREE.Quaternion().setFromRotationMatrix(rotMat);

    if ((u >= 0.14 && u < 0.44) || (u > 0.74 && u < 0.93)) {
      const b = ((i / 8) % 2 === 0 ? barrierRed : barrierWhite).clone(true);
      b.position.copy(s.position).addScaledVector(s.right, -(s.widthHalf + 1.55));
      b.quaternion.copy(q);
      group.add(b);
    }
  }

  for (let i = 0; i < 720; i += 45) {
    const u = i / 720;
    if (u > 0.46 && u < 0.74) continue;
    const s = curve.sampleInternal(u);
    const lp = lightPostLarge.clone(true);
    lp.position.copy(s.position).addScaledVector(s.right, -(s.widthHalf + 3.4));
    lp.lookAt(s.position.x, lp.position.y, s.position.z);
    group.add(lp);
  }

  // 7. Trees around the outer perimeter & distant parklands
  const treeCoords: [number, number, boolean][] = [
    [-26, -34, true], [-30, -14, false], [-28, 12, true], [-25, 42, false],
    [-12, 68, true], [10, 78, true], [34, 76, false], [64, 62, true],
    [76, 36, false], [78, 10, true], [78, -22, true], [70, -52, false],
    [48, -74, true], [18, -80, true], [-14, -68, false], [-26, -52, true],
    [24, 18, false], [26, -24, true],
  ];
  for (const [tx, tz, isLarge] of treeCoords) {
    const t = (isLarge ? treeLarge : treeSmall).clone(true);
    t.position.set(tx, -0.25, tz);
    t.rotation.y = (tx * 0.37 + tz * 0.19) % (Math.PI * 2);
    group.add(t);
  }

  // 8. Story Hazards: Banana Peel & 4 Orange Cones grounded cleanly on the asphalt
  const bananaSample = curve.sampleInternal(0.285);
  const bananaHome = bananaSample.position
    .clone()
    .addScaledVector(bananaSample.right, 0.45)
    .addScaledVector(bananaSample.up, 0.055);
  const banana = bananaBase.clone(true);
  banana.position.copy(bananaHome);
  group.add(banana);

  const cones: HazardHandles["cones"] = [];
  const coneOffsets: [number, number, number, number][] = [
    [0.312, -0.8, -4.8, 6.2],
    [0.316, 0.6, 5.2, 7.6],
    [0.320, 1.8, -3.6, 5.8],
    [0.324, 0.2, 6.0, 6.8],
  ];
  for (const [cu, clat, vx, vy] of coneOffsets) {
    const cs = curve.sampleInternal(cu);
    const home = cs.position
      .clone()
      .addScaledVector(cs.right, clat)
      .addScaledVector(cs.up, 0.055);
    const cone = coneBase.clone(true);
    cone.position.copy(home);
    group.add(cone);
    cones.push({
      u: cu,
      mesh: cone,
      home,
      vx,
      vy,
      vz: (clat - 0.5) * 3.5,
      spin: vx * 1.4,
    });
  }

  // 9. Loop Apex Debris Pool (14 varied parts raining bumpers, doors, tires, spoilers, bolts in Beat 6)
  const apexSample = curve.sampleInternal(0.6);
  const loopApexPos = apexSample.position.clone();
  const debrisProtos = [
    debrisBumper,
    debrisDoor,
    debrisTire,
    debrisSpoilerA,
    debrisBolt,
    debrisPlateA,
    debrisDoorWindow,
    debrisSpoilerB,
    debrisNut,
    debrisDrivetrain,
  ];
  const debris: HazardHandles["debris"] = [];
  for (let i = 0; i < 14; i++) {
    const mesh = debrisProtos[i % debrisProtos.length].clone(true);
    mesh.visible = false;
    group.add(mesh);
    const angle = (i / 14) * Math.PI * 2 + 0.3;
    const speed = 2.6 + (i % 4) * 1.15;
    debris.push({
      mesh,
      vx: Math.cos(angle) * speed,
      vy: 1.8 + (i % 3) * 1.7,
      vz: Math.sin(angle) * speed,
      rx: 2.8 + (i % 5) * 0.9,
      ry: -3.2 + (i % 4) * 1.1,
      rz: 2.1 + (i % 3) * 1.3,
    });
  }

  // 10. Autonomous Background Traffic along outer perimeter service loop
  const bgTraffic: HazardHandles["bgTraffic"] = [];
  const bgConfigs = [
    { proto: deliveryTruck, phase: 0.0, speed: 0.022, radius: 88 },
    { proto: ambulanceTruck, phase: 0.38, speed: 0.026, radius: 92 },
    { proto: deliveryTruck, phase: 0.72, speed: 0.019, radius: 88 },
  ];
  for (const cfg of bgConfigs) {
    const m = cfg.proto.clone(true);
    group.add(m);
    bgTraffic.push({
      mesh: m,
      phaseOffset: cfg.phase,
      speed: cfg.speed,
      radius: cfg.radius,
    });
  }

  return {
    group,
    handles: {
      banana,
      bananaHome,
      cones,
      debris,
      loopApexPos,
      crowd,
      flags,
      radarDish,
      bgTraffic,
      countdown: { redBulbs, greenBulbs },
    },
  };
}
