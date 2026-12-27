/** The sphere's own light: slow coloured currents inside a glass ball, and a surface that moves with sound. */

const NOISE = /* glsl */ `
vec3 grad(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(dot(grad(i), f), dot(grad(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
        mix(dot(grad(i + vec3(0,1,0)), f - vec3(0,1,0)), dot(grad(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
    mix(mix(dot(grad(i + vec3(0,0,1)), f - vec3(0,0,1)), dot(grad(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
        mix(dot(grad(i + vec3(0,1,1)), f - vec3(0,1,1)), dot(grad(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z);
}
`;

export const ballVertex = /* glsl */ `
uniform float uFlow, uSwell, uFine;
varying vec3 vNormal2, vView, vAt;
${NOISE}
/* Broad swells always, and finer ripples the more uFine asks for. */
vec3 moved(vec3 n) {
  float broad = noise(n * 1.15 + vec3(0.0, uFlow, uFlow * 0.6));
  float fine = noise(n * 2.5 - vec3(uFlow * 1.7, 0.0, uFlow));
  return n * (1.0 + uSwell * mix(broad, fine, uFine));
}
void main() {
  vec3 n = normalize(position);
  vec3 side = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0, 1, 0)) : vec3(1, 0, 0));
  vec3 up = cross(n, side);
  vec3 p = moved(n), a = moved(normalize(n + side * 0.02)), b = moved(normalize(n + up * 0.02));
  vec3 bent = normalize(cross(a - p, b - p));
  if (dot(bent, n) < 0.0) bent = -bent;
  vec4 eye = modelViewMatrix * vec4(p, 1.0);
  vNormal2 = normalize(normalMatrix * bent);
  vView = normalize(-eye.xyz);
  vAt = p;
  gl_Position = projectionMatrix * eye;
}
`;

export const ballFragment = /* glsl */ `
uniform float uFlow, uTwist, uGrey, uLight;
uniform vec3 uA, uB, uC, uDeep;
varying vec3 vNormal2, vView, vAt;
${NOISE}
void main() {
  vec3 n = normalize(vNormal2), v = normalize(vView);
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float edge = pow(1.0 - facing, 2.4);

  /* Three looks into the ball, each deeper, so the currents drift past one another. */
  vec3 colour = uDeep;
  float glow = 0.0;
  for (int i = 0; i < 3; i++) {
    float deep = float(i) * 0.33;
    vec3 p = vAt * (1.0 - deep * 0.45) - vec3(0.0, 0.0, deep);
    float turn = uTwist * (1.2 - length(p.xy)) + uFlow * 0.35;
    p.xy = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p.xy;
    float one = noise(p * 0.95 + vec3(uFlow * 0.5, -uFlow * 0.3, deep * 3.0));
    float two = noise(p * 1.15 + one * 1.5 + vec3(-uFlow * 0.4, uFlow * 0.45, 7.0));
    vec3 c = mix(uA, uB, smoothstep(-0.28, 0.28, one));
    c = mix(c, uC, smoothstep(0.02, 0.38, two));
    float here = smoothstep(-0.42, 0.5, one + two * 0.8 + 0.12);
    colour = mix(colour, c, here * (0.92 - deep * 0.5));
    glow += pow(max(0.0, 1.0 - abs(two - 0.04) * 3.6), 2.5) * (1.0 - deep);
  }
  colour += mix(uB, vec3(1.0), 0.55) * glow * 0.2;
  colour *= 0.6 + 0.48 * facing + uLight * 0.25;

  /* The glass: a bright rim, and the evening sky caught at the upper left. */
  colour += mix(uC, vec3(1.0), 0.45) * edge * (0.65 + uLight * 0.6);
  vec3 sky = normalize(vec3(-0.45, 0.65, 0.6));
  colour += vec3(1.0, 0.95, 0.9) * (pow(max(dot(reflect(-sky, n), v), 0.0), 38.0) * 0.55);

  colour = mix(colour, vec3(dot(colour, vec3(0.3, 0.59, 0.11))) * 0.75, uGrey);
  gl_FragColor = vec4(colour, smoothstep(0.0, 0.16, facing));
  #include <colorspace_fragment>
}
`;

/* A clear shell around the ball. It mirrors the picture taken in the middle of the hall, and its rim
   darkens a little, or it would be lost before a white wall. */
export const glassVertex = /* glsl */ `
varying vec3 vN, vP;
void main() {
  vec4 eye = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vP = eye.xyz;
  gl_Position = projectionMatrix * eye;
}
`;
export const glassFragment = /* glsl */ `
uniform sampler2D around;
uniform float uTurn;
varying vec3 vN, vP;
vec3 room(vec3 r) {
  r = (vec4(r, 0.0) * viewMatrix).xyz;
  r.xz = mat2(cos(uTurn), -sin(uTurn), sin(uTurn), cos(uTurn)) * r.xz;
  vec2 at = vec2(atan(r.z, r.x) / 6.2831853 + 0.5, asin(clamp(r.y, -1.0, 1.0)) / 3.1415927 + 0.5);
  return 1.0 - exp(-textureLod(around, at, 0.0).rgb * 5.0);
}
void main() {
  vec3 n = normalize(vN), v = normalize(vP);
  float facing = clamp(-dot(n, v), 0.0, 1.0);
  float mirror = 0.045 + 0.955 * pow(1.0 - facing, 5.0);
  float rim = smoothstep(0.42, 0.04, facing);
  vec3 near = room(reflect(v, n));
  /* the far side of the shell is a hollow mirror: the same room, small and upside down */
  vec3 far = room(reflect(v, normalize(vec3(-n.xy, n.z))));
  vec3 colour = near * mirror * 0.9 + far * 0.02 * (1.0 - rim);
  colour += vec3(1.0) * pow(max(dot(n, normalize(vec3(-0.5, 0.62, 0.6))), 0.0), 90.0) * 0.55;
  gl_FragColor = vec4(colour, clamp(mirror * 0.75 + rim * 0.3 + 0.03, 0.0, 0.92) * smoothstep(0.0, 0.07, facing));
  gl_FragColor.rgb *= smoothstep(0.0, 0.07, facing);
  #include <colorspace_fragment>
}
`;

export const haloVertex = /* glsl */ `
varying vec2 vSpot;
void main() {
  vSpot = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/* Light around the ball, and while it speaks, waves going out from it. */
export const haloFragment = /* glsl */ `
uniform float uFlow, uGlow, uWaves, uRadius, uGrey, uRipple;
uniform vec3 uA, uB, uC;
varying vec2 vSpot;
void main() {
  float d = length(vSpot);
  float out1 = max(0.0, d - uRadius);
  float round = atan(vSpot.y, vSpot.x);
  vec3 colour = mix(mix(uA, uB, 0.5 + 0.5 * sin(round + uFlow * 0.8)), uC, 0.5 + 0.5 * sin(round * 2.0 - uFlow * 0.6));
  float glow = exp(-out1 * 5.0) * uGlow * 0.6;
  float waves = pow(0.5 + 0.5 * sin(out1 * 26.0 - uRipple), 6.0) * exp(-out1 * 3.4) * uWaves;
  float fade = 1.0 - smoothstep(1.35, 1.75, d);
  colour = mix(colour, vec3(dot(colour, vec3(0.3, 0.59, 0.11))), uGrey);
  gl_FragColor = vec4(colour, (glow + waves * 0.7) * fade);
  #include <colorspace_fragment>
}
`;
