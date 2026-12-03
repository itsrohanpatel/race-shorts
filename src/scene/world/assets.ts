import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { WorldInitOptions } from "../types";
import { applyToonStyle, type ToonConversionOptions } from "./materials";

export interface LoadedVehicleRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadiusM: number;
  upgradeWheels?: THREE.Group[];
  baseWheelMeshes?: THREE.Object3D[];
}

export class AssetLibrary {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<THREE.Group>>();
  private readonly resolveAssetUrl: (relPath: string) => string;
  private readonly gradientMap: THREE.DataTexture;

  constructor(options: WorldInitOptions, gradientMap: THREE.DataTexture) {
    this.resolveAssetUrl = options.resolveAssetUrl;
    this.gradientMap = gradientMap;
  }

  private async loadRaw(relPath: string): Promise<THREE.Group> {
    let pending = this.cache.get(relPath);
    if (!pending) {
      const url = this.resolveAssetUrl(relPath);
      pending = this.loader.loadAsync(url).then((gltf) => gltf.scene);
      this.cache.set(relPath, pending);
    }
    const base = await pending;
    return SkeletonUtils.clone(base) as THREE.Group;
  }

  /**
   * Loads a GLB, converts materials to warm muted MeshToonMaterial,
   * optionally adds crease lines / silhouette hull, and grounds bottom at y=0.
   */
  async loadProp(
    relPath: string,
    opts?: {
      targetHeight?: number;
      targetWidth?: number;
      targetLength?: number;
      rotateY?: number;
      centerXZ?: boolean;
      toon?: Partial<ToonConversionOptions>;
    }
  ): Promise<THREE.Group> {
    const raw = await this.loadRaw(relPath);
    if (opts?.rotateY) {
      raw.rotation.y = opts.rotateY;
    }

    applyToonStyle(raw, {
      gradientMap: this.gradientMap,
      addCreaseLines: opts?.toon?.addCreaseLines ?? true,
      creaseThresholdDeg: opts?.toon?.creaseThresholdDeg ?? 35,
      addSilhouetteHull: opts?.toon?.addSilhouetteHull ?? false,
      hullScale: opts?.toon?.hullScale ?? 1.028,
      castShadow: opts?.toon?.castShadow ?? true,
      receiveShadow: opts?.toon?.receiveShadow ?? true,
      tintOverride: opts?.toon?.tintOverride,
    });

    raw.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let scale = 1;
    if (opts?.targetHeight && size.y > 0.001) {
      scale = opts.targetHeight / size.y;
    } else if (opts?.targetWidth && size.x > 0.001) {
      scale = opts.targetWidth / size.x;
    } else if (opts?.targetLength && size.z > 0.001) {
      scale = opts.targetLength / size.z;
    }

    const wrapper = new THREE.Group();
    raw.scale.multiplyScalar(scale);
    raw.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(raw);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    if (opts?.centerXZ !== false) {
      raw.position.x -= scaledCenter.x;
      raw.position.z -= scaledCenter.z;
    }
    raw.position.y -= scaledBox.min.y;

    wrapper.add(raw);
    return wrapper;
  }

  /**
   * Loads a vehicle GLB, normalizes size, preserves individual wheel pivots
   * for deterministic wheel rotation, and supports optional treaded wheel upgrade.
   */
  async loadVehicle(
    relPath: string,
    opts: {
      targetLength: number;
      rotateY?: number;
      wheelRadiusM: number;
      isHero?: boolean;
      attachTractorTreads?: boolean;
      upgradeWheelPaths?: {
        frontGlbPath?: string;
        backGlbPath?: string;
      };
    }
  ): Promise<LoadedVehicleRig> {
    const raw = await this.loadRaw(relPath);
    const rotY = opts.rotateY ?? (relPath.includes("toy-car-kit") ? Math.PI : 0);
    if (rotY) {
      raw.rotation.y = rotY;
    }

    applyToonStyle(raw, {
      gradientMap: this.gradientMap,
      addCreaseLines: true,
      creaseThresholdDeg: 34,
      addSilhouetteHull: opts.isHero ?? false,
      hullScale: 1.026,
      castShadow: true,
      receiveShadow: true,
    });

    raw.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    box.getSize(size);

    const scale = size.z > 0.001 ? opts.targetLength / size.z : 1;
    raw.scale.multiplyScalar(scale);
    raw.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(raw);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    raw.position.x -= scaledCenter.x;
    raw.position.z -= scaledCenter.z;
    raw.position.y -= scaledBox.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(raw);

    const wheels: THREE.Object3D[] = [];
    raw.traverse((obj) => {
      const n = obj.name.toLowerCase();
      if (
        (n.startsWith("wheel") || n.includes("wheel-")) &&
        !n.includes("inkedges") &&
        !n.includes("hull")
      ) {
        wheels.push(obj);
      }
    });

    const rig: LoadedVehicleRig = {
      root: wrapper,
      wheels,
      wheelRadiusM: opts.wheelRadiusM,
    };

    // Optional oversized chunky grooved tractor treads bolted onto the underdog vehicle
    if (opts.attachTractorTreads) {
      const frontPath =
        opts.upgradeWheelPaths?.frontGlbPath ??
        "models/car-kit/Models/GLB format/wheel-tractor-front.glb";
      const backPath =
        opts.upgradeWheelPaths?.backGlbPath ??
        "models/car-kit/Models/GLB format/wheel-tractor-back.glb";
      const [frontTreadBase, backTreadBase] = await Promise.all([
        this.loadProp(frontPath, {
          targetHeight: 0.66,
          toon: { addSilhouetteHull: true, hullScale: 1.03 },
        }),
        this.loadProp(backPath, {
          targetHeight: 1.05,
          toon: { addSilhouetteHull: true, hullScale: 1.03 },
        }),
      ]);

      const upgradeWheels: THREE.Group[] = [];
      for (const w of wheels) {
        const isFront = w.name.toLowerCase().includes("front");
        const isLeft = w.name.toLowerCase().includes("left");
        const clone = (isFront ? frontTreadBase : backTreadBase).clone(true);
        // Center tread mesh around the axle pivot
        const b = new THREE.Box3().setFromObject(clone);
        const c = new THREE.Vector3();
        b.getCenter(c);
        clone.children.forEach((ch) => {
          ch.position.sub(c);
        });
        if (!isLeft) {
          clone.rotation.y = Math.PI;
        }
        // Push front treads cleanly outward along the axle so they clear the chassis/bumper
        if (isFront) {
          clone.position.x = isLeft ? 0.2 : -0.2;
        } else {
          clone.position.x = isLeft ? 0.08 : -0.08;
        }
        clone.scale.setScalar(0.001);
        clone.visible = false;
        w.add(clone);
        upgradeWheels.push(clone);
      }
      rig.upgradeWheels = upgradeWheels;
    }

    return rig;
  }
}
