import * as THREE from "three";

import data from "../data/exterior.json";

/** Where the sun stands, in page coordinates. Matches SUN_AZ / SUN_EL in tools/library-model/exterior.py. */
export const TO_SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 14), THREE.MathUtils.degToRad(180 - 121));

export type Room = {
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** where the picture was taken */
  eye: THREE.Vector3;
  /** a camera's white balance and exposure, for the room as a whole; needs no bake */
  balance: THREE.Vector3;
};

type Look = {
  color?: THREE.ColorRepresentation | [number, number, number];
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughness: number;
  metalness?: number;
  /** a light map, or "vertex" when the light sits on the corners */
  light: THREE.Texture | "vertex";
  /** how strongly the normal map catches the sun */
  relief?: number;
  /** slow colour drift that hides the tiling, 0..1 */
  drift?: number;
  /** the brightest light the bake kept, when it isn't the exterior's */
  max?: number;
  /** indoors: the walls the environment picture was taken between, so reflections stay in place as the reader walks */
  room?: Room;
  /** false: mirrors nothing, for rooms seen only from outside, where the one picture to mirror is the sky */
  mirrors?: boolean;
};

/** A reflected ray, followed to the wall it hits and looked up from where the picture was taken. */
const ROOM_REFLECTION = /* glsl */ `
  vec3 at = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
  vec3 ray = (vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz;
  vec3 walls = max((roomMin - at) / ray, (roomMax - at) / ray);
  vec3 seen = at + ray * max(0., min(min(walls.x, walls.y), walls.z)) - roomEye;
  vec3 mirrored = textureLod(envMap, envMapRotation * seen, roughnessToMip(material.roughness)).rgb * envMapIntensity;`;

/* All lighting is computed in Blender and stored without surface colour, so the
   page only multiplies it by sharp tiling textures. The standard material still
   does reflections; its own sky light is dropped because the bake has it. */
export function bakedMaterial({ color, map, normalMap, roughness, metalness = 0, light, relief = 0, drift = 0, max, room, mirrors = true }: Look) {
  const vertex = light === "vertex";
  const brightest = max ?? (vertex ? data.vertexMax : data.lightMax);
  const m = new THREE.MeshStandardMaterial({ map: map ?? null, normalMap: normalMap ?? null, roughness, metalness, vertexColors: vertex });
  if (normalMap) m.normalScale.set(1, -1); // glTF turns the texture upside down
  // Tints can pass 1 to lift a dark photograph, which a hex colour can't say.
  if (Array.isArray(color)) m.color.setRGB(...color);
  else if (color !== undefined) m.color.set(color);
  if (!vertex) {
    m.lightMap = light;
    m.lightMapIntensity = Math.PI * brightest;
  }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.toSun = { value: TO_SUN };
    if (room) Object.assign(shader.uniforms, { roomMin: { value: room.min }, roomMax: { value: room.max }, roomEye: { value: room.eye }, balance: { value: room.balance } });
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 toSun;
        ${room ? "uniform vec3 roomMin, roomMax, roomEye, balance;" : ""}
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float slow(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace("#include <color_fragment>", drift ? `diffuseColor.rgb *= 1. + ${drift.toFixed(2)} * (slow(vMapUv * .31) * .6 + slow(vMapUv * 1.3 + 7.) * .4 - .5);` : "")
      .replace(
        "#include <lights_fragment_maps>",
        `${vertex ? `irradiance += vColor.rgb * vColor.rgb * ${(Math.PI * brightest).toFixed(4)};` : "irradiance += texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;"}
        ${relief ? `irradiance *= clamp(1. + ${relief.toFixed(2)} * dot(normal - nonPerturbedNormal, (viewMatrix * vec4(toSun, 0.)).xyz), .35, 1.7);` : ""}
        ${room ? "irradiance *= balance;" : ""}
        #if defined(USE_ENVMAP) && ${mirrors ? 1 : 0}
          ${room ? ROOM_REFLECTION : "vec3 mirrored = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);"}
          // dim corners don't mirror the open sky
          radiance += mirrored * ${room ? "balance * " : ""}clamp(dot(irradiance, vec3(.3)), .06, 1.);
        #endif`,
      );
  };
  m.customProgramCacheKey = () => `baked-${vertex}-${relief}-${drift}-${brightest}-${!!room}-${mirrors}`;
  return m;
}

/** Window glass: clear head-on, a mirror of the evening sky at a slant. */
export function glassMaterial(sky: THREE.Texture) {
  return new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: { sky: { value: sky } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D sky; varying vec3 vP; varying vec3 vN;
      void main(){
        vec3 v = normalize(vP - cameraPosition), n = vN;
        n.xy += .006 * vec2(sin(vP.y * 1.7 + vP.x * .9), cos(vP.x * 1.3 - vP.y * .8));   // no pane is perfectly flat
        n = normalize(n);
        vec3 r = reflect(v, n);
        float f = .05 + .95 * pow(1. - abs(dot(v, n)), 5.); f = clamp(f * 1.25, 0., 1.);
        vec2 uv = vec2(atan(r.x, -r.z) / 6.2831853 + .25, .5 + asin(clamp(r.y, -1., 1.)) / 3.1415927);
        vec3 c = texture2D(sky, vec2(fract(uv.x), max(uv.y, .5))).rgb * 1.5;
        c = mix(vec3(.035, .04, .022), c, smoothstep(.0, .05, r.y + .02 * sin(r.x * 40.)));  // lawn and trees behind the reader
        gl_FragColor = vec4(c * f, clamp(f + .05, 0., 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The panes of a cabinet: almost clear head-on, with the room mirrored in them where the picture `around` shows it. */
export function paneMaterial(around: THREE.Texture, brightest: number, room: Room) {
  return new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      around: { value: around }, light: { value: room.balance.clone().multiplyScalar(brightest) }, color: { value: new THREE.Color(1, 1, 1) },
      roomMin: { value: room.min }, roomMax: { value: room.max }, roomEye: { value: room.eye },
    },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN;
      void main(){ mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); vP = w.xyz; vN = mat3(m) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D around; uniform vec3 light, color, roomMin, roomMax, roomEye; varying vec3 vP; varying vec3 vN;
      void main(){
        vec3 v = normalize(vP - cameraPosition), n = normalize(vN); n *= -sign(dot(v, n));
        vec3 r = reflect(v, n), walls = max((roomMin - vP) / r, (roomMax - vP) / r);
        vec3 d = normalize(vP + r * max(0., min(min(walls.x, walls.y), walls.z)) - roomEye);
        vec3 c = textureLod(around, vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.1415927 + .5), 0.).rgb * light * color;
        float f = min(.07 + .93 * pow(1. - abs(dot(v, n)), 5.), .3);   // held back, so the books show through an open door
        gl_FragColor = vec4(c * f, f + .06);   // the .06 is the glass's own grey, gone once the door is open
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The soft dark a door leaves on the floor under it; it turns with the door. */
export const floorShadow = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main(){
        float across = 1. - abs(vUv.y * 2. - 1.), along = smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x);
        gl_FragColor = vec4(.012, .012, .013, .5 * across * across * along);
      }`,
  });
