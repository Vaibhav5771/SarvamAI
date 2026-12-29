import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";

import data from "../../data/exterior.json";

const BASE = "/library/exterior";
export const MODEL_URL = `${BASE}/model.glb`;
export const CUTS = data.cuts;
export const CUT_URLS = CUTS.map((c) => `${BASE}/${c.name}.webp`);

const FILES = {
  brick: `${BASE}/brick.webp`,
  brickN: `${BASE}/brick-n.webp`,
  stone: `${BASE}/stone.webp`,
  frame: `${BASE}/frame.webp`,
  paving: `${BASE}/paving.webp`,
  pavingN: `${BASE}/paving-n.webp`,
  terrace: `${BASE}/terrace.webp`,
  grass: `${BASE}/grass.webp`,
  lightBuilding: `${BASE}/light-building.webp`,
  lightLawn: `${BASE}/light-lawn.webp`,
  lightPaving: `${BASE}/light-paving.webp`,
  sky: `${BASE}/sky.webp`,
  skyAll: `${BASE}/sky-all.webp`,
};
/** All that is downloaded for the grounds. */
export const EXTERIOR_URLS = [MODEL_URL, ...CUT_URLS, ...Object.values(FILES)];
export type ExteriorTextures = Record<keyof typeof FILES, THREE.Texture>;

function prepare(t: ExteriorTextures) {
  for (const [name, tex] of Object.entries(t)) {
    tex.colorSpace = name.endsWith("N") ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (name.startsWith("light")) {
      tex.channel = 1; // second UV set, laid out by the bake
      tex.flipY = false;
      // The building's map is a sheet of separate patches; smaller copies would bleed them together.
      if (name === "lightBuilding") {
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
      } else tex.anisotropy = 8;
    } else if (!name.startsWith("sky")) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.flipY = false;
      tex.anisotropy = 8;
    }
    tex.needsUpdate = true;
  }
  // Read by direction, not by surface: smaller copies would leave a seam.
  t.skyAll.generateMipmaps = false;
  t.skyAll.minFilter = THREE.LinearFilter;
  t.skyAll.mapping = THREE.EquirectangularReflectionMapping;
}

/* Named, so React sees the same function each time: a new one would send every texture to the GPU again. */
function prepareList(list: unknown) {
  const loaded = list as THREE.Texture[]; // in the order of FILES, before anything is drawn
  prepare(Object.fromEntries(Object.keys(FILES).map((k, i) => [k, loaded[i]])) as ExteriorTextures);
}

export function useExteriorTextures(): ExteriorTextures {
  return useTexture(FILES, prepareList);
}

/** A failed download is remembered as a failure; forget it so the next visit tries again. */
export function forgetAssets() {
  useGLTF.clear(MODEL_URL);
  useTexture.clear(Object.values(FILES));
  useTexture.clear(CUT_URLS);
}
