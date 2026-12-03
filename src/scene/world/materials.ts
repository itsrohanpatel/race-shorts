import * as THREE from "three";

const INK_COLOR = 0x1f1626;

/**
 * Creates a default 3-step nearest-filtered cel-shading gradient map
 * matching lighting.ts so shadows never crush to black.
 */
export function createDefaultToonGradientMap(): THREE.DataTexture {
  const steps = new Uint8Array([112, 188, 255]);
  const tex = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ensures albedos stay in a warm, muted cartoon range with no crushed blacks.
 */
export function normalizeToonColor(
  srcColor: THREE.Color | undefined,
  materialName = ""
): THREE.Color {
  const c = srcColor ? srcColor.clone() : new THREE.Color(0xd8cfc2);
  const nameLower = materialName.toLowerCase();

  // Shift Kenney default teal/bright grass into muted warm olive-ochre
  if (nameLower.includes("grass")) {
    c.set("#8f945e");
    return c;
  }
  if (nameLower.includes("road") || nameLower.includes("asphalt")) {
    c.set("#4a4654");
    return c;
  }
  if (nameLower.includes("tire") || nameLower.includes("black")) {
    c.set("#2f2a38");
    return c;
  }

  // Lift near-black colors so there are zero crushed blacks
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.l < 0.17) {
    hsl.l = 0.17 + hsl.l * 0.3;
  }
  // Slightly mute hyper-saturated greens so green never dominates
  if (hsl.h > 0.22 && hsl.h < 0.48 && hsl.s > 0.35) {
    hsl.s *= 0.62;
    hsl.h = THREE.MathUtils.lerp(hsl.h, 0.22, 0.25);
  }
  c.setHSL(hsl.h, Math.min(hsl.s, 0.85), Math.min(hsl.l, 0.92));
  return c;
}

export interface ToonConversionOptions {
  gradientMap: THREE.DataTexture;
  addCreaseLines?: boolean;
  creaseThresholdDeg?: number;
  addSilhouetteHull?: boolean;
  hullScale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tintOverride?: THREE.ColorRepresentation;
}

/**
 * Converts all meshes in an Object3D hierarchy from PBR/Standard materials
 * to stylized MeshToonMaterial with crisp dark-plum crease lines and no crushed blacks.
 */
export function applyToonStyle(
  root: THREE.Object3D,
  options: ToonConversionOptions
): void {
  const {
    gradientMap,
    addCreaseLines = true,
    creaseThresholdDeg = 35,
    addSilhouetteHull = false,
    hullScale = 1.028,
    castShadow = true,
    receiveShadow = true,
    tintOverride,
  } = options;

  const lineMat = new THREE.LineBasicMaterial({
    color: INK_COLOR,
    transparent: true,
    opacity: 0.72,
  });

  const hullMat = new THREE.MeshBasicMaterial({
    color: INK_COLOR,
    side: THREE.BackSide,
  });

  const meshesToProcess: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshesToProcess.push(obj as THREE.Mesh);
    }
  });

  for (const mesh of meshesToProcess) {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;

    const convertSingle = (orig: THREE.Material): THREE.Material => {
      const std = orig as THREE.MeshStandardMaterial;
      const matName = orig.name || mesh.name || "";

      if (matName.toLowerCase().includes("glass")) {
        return new THREE.MeshToonMaterial({
          name: matName,
          color: new THREE.Color("#9ec4db"),
          gradientMap,
          transparent: true,
          opacity: 0.78,
        });
      }

      const map = std.map ?? null;
      if (map) {
        map.colorSpace = THREE.SRGBColorSpace;
        map.needsUpdate = true;
      }

      const baseColor = tintOverride
        ? new THREE.Color(tintOverride)
        : map
          ? new THREE.Color("#f6f2eb")
          : normalizeToonColor(std.color, matName);

      return new THREE.MeshToonMaterial({
        name: matName,
        color: baseColor,
        map,
        gradientMap,
        side: orig.side,
        transparent: orig.transparent,
        opacity: orig.opacity,
      });
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convertSingle);
    } else if (mesh.material) {
      mesh.material = convertSingle(mesh.material);
    }

    if (addCreaseLines && mesh.geometry) {
      const edges = new THREE.EdgesGeometry(mesh.geometry, creaseThresholdDeg);
      if (edges.attributes.position && edges.attributes.position.count > 0) {
        const lines = new THREE.LineSegments(edges, lineMat);
        lines.name = `${mesh.name}_inkEdges`;
        lines.renderOrder = 1;
        mesh.add(lines);
      } else {
        edges.dispose();
      }
    }

    if (addSilhouetteHull && mesh.geometry) {
      const hull = new THREE.Mesh(mesh.geometry, hullMat);
      hull.name = `${mesh.name}_hull`;
      hull.scale.setScalar(hullScale);
      hull.castShadow = false;
      hull.receiveShadow = false;
      mesh.add(hull);
    }
  }
}

/**
 * Helper to create a clean toon material with muted albedo & optional ink edges.
 */
export function makeToonMesh(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  gradientMap: THREE.DataTexture,
  opts?: {
    addEdges?: boolean;
    creaseDeg?: number;
    side?: THREE.Side;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
    transparent?: boolean;
    opacity?: number;
  }
): THREE.Mesh {
  const mat = new THREE.MeshToonMaterial({
    color: normalizeToonColor(new THREE.Color(color)),
    gradientMap,
    side: opts?.side ?? THREE.FrontSide,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });

  const mesh = new THREE.Mesh(geometry, mat);
  mesh.castShadow = opts?.castShadow ?? true;
  mesh.receiveShadow = opts?.receiveShadow ?? true;

  if (opts?.addEdges) {
    const edges = new THREE.EdgesGeometry(geometry, opts.creaseDeg ?? 35);
    const lines = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: INK_COLOR,
        transparent: true,
        opacity: 0.72,
      })
    );
    mesh.add(lines);
  }
  return mesh;
}
