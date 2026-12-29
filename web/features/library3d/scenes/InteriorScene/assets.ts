import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";

const BASE = "/library/interior";
export const MODEL_URL = `${BASE}/interior.glb`;

const FILES = {
  floor: `${BASE}/floor.webp`,
  floorN: `${BASE}/floor-n.webp`,
  rug: `${BASE}/rug.webp`,
  light: `${BASE}/light.webp`,
  around: `${BASE}/around.webp`,
  sky: `${BASE}/sky.webp`,
};
export type InteriorTextures = Record<keyof typeof FILES, THREE.Texture>;
const URLS = Object.values(FILES);
/** All that is downloaded for the hall before it can be drawn. */
export const INTERIOR_URLS = [MODEL_URL, ...URLS];

/* Named, so React sees the same function each time: a new one would send every texture to the GPU again. */
function prepareList(list: unknown) {
  const loaded = list as THREE.Texture[]; // in the order of FILES, before anything is drawn
  const t = Object.fromEntries(Object.keys(FILES).map((k, i) => [k, loaded[i]])) as InteriorTextures;
  for (const tex of loaded) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
  }
  t.floorN.colorSpace = THREE.NoColorSpace;
  for (const tex of [t.floor, t.floorN, t.rug]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.flipY = false;
    tex.anisotropy = 8;
  }
  t.light.channel = 1; // second UV set, laid out by the bake
  t.light.flipY = false;
  // A sheet of separate patches; smaller copies would bleed them together. The panoramas would show a seam.
  for (const tex of [t.light, t.around, t.sky]) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  t.around.mapping = t.sky.mapping = THREE.EquirectangularReflectionMapping;
  for (const tex of loaded) tex.needsUpdate = true;
}

export function useInteriorTextures(): InteriorTextures {
  return useTexture(FILES, prepareList);
}

export function useInteriorModel() {
  return useGLTF(MODEL_URL, false, true);
}

/** A failed download is remembered as a failure; forget it so the next visit tries again. */
export function forgetInterior() {
  useGLTF.clear(MODEL_URL);
  useTexture.clear(URLS);
}
