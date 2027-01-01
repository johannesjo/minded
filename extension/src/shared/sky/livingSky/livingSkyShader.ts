/**
 * The living day sky, painted per pixel: the palette's own gradient, a few high
 * wisps, and a sea of clouds the sun rests in and lights.
 *
 * Everything soft here follows `uSun`. The bands of the air bend around it, the
 * banks' tops catch its light, and the side facing it is brighter - so moving
 * the sun moves the light across the clouds. `uPower` is how much of the sun is
 * there at all: 0 once it has been flung away, and the clouds fall into shade.
 *
 * Nothing depends on time. The clouds only differ by `uSeed` (one per day), so
 * a resting sun means a sky that is finished and needs no further frames.
 */

/** Samples of the palette gradient handed to the shader, evenly spaced. */
export const SKY_SAMPLES = 16;

export const LIVING_SKY_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const LIVING_SKY_FRAGMENT = `
precision highp float;
uniform vec2 uRes;      // drawing buffer, px
uniform vec2 uSun;      // disc centre, in heights from the top left
uniform float uPower;   // how much of the sun is there, 0..1
uniform float uSeed;    // this day's clouds
uniform vec3 uSky[${SKY_SAMPLES}]; // the palette, top to horizon (linear light)
uniform vec3 uLight;    // what the sun lights the clouds to
uniform vec3 uShade;    // the side it does not reach

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = TURN * p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
// Round heads with creases between them, the way cumulus heaps up: noise folded
// at its middle. The fold is eased, so a crease is soft too.
float heaps(vec2 p) {
  float a = 0.60, s = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = noise(p) * 2.0 - 1.0;
    s += a * sqrt(n * n + 0.004);
    p = TURN * p * 2.07 + 9.7;
    a *= 0.44;
  }
  return s;
}
vec3 skyAt(float h) {
  float x = clamp(h, 0.0, 1.0) * ${(SKY_SAMPLES - 1).toFixed(1)};
  vec3 c = uSky[0];
  for (int i = 1; i < ${SKY_SAMPLES}; i++) c = mix(c, uSky[i], clamp(x - float(i - 1), 0.0, 1.0));
  return c;
}
// Never white: everything stays a step below the sun's own face, and most of all
// right beside it. By brightness rather than per channel, so the colours keep their hue.
vec3 below(vec3 c, float most) {
  float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return c * (1.0 - max(bright - most, 0.0) * 0.65 / max(bright, 0.001));
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes.y;
  float aspect = uRes.x / uRes.y;
  float d = length(uv - uSun);

  // The air: its bands bend around the light instead of lying in stripes.
  float bend = 0.2 * (fbm((uv + uSeed) * vec2(1.1, 1.7)) - 0.5);
  vec3 col = skyAt(uv.y + bend + exp(-d * 2.6) * 0.12 * uPower);
  col = mix(col, uLight, (exp(-d * 3.2) * 0.34 + exp(-d * d * 240.0) * 0.2) * uPower);

  col = below(col, 0.83);

  // High thin cloud, combed by the wind. Kept to the top: the words below it
  // stand in open sky.
  if (uv.y < 0.4) {
    vec2 w = vec2(uv.x * 0.96 + uv.y * 0.28, uv.y * 0.96 - uv.x * 0.28) + uSeed * 1.7;
    w.y += (fbm(w * vec2(1.3, 0.9) + 3.0) - 0.5) * 0.24;
    float comb = fbm(w * vec2(1.9, 15.0)) * 0.62 + fbm(w * vec2(4.2, 44.0)) * 0.38;
    float wisp = smoothstep(0.34, 0.80, comb) * smoothstep(0.40, 0.72, fbm(w * vec2(1.5, 3.4) + 8.0));
    wisp *= smoothstep(-0.05, 0.10, uv.y) * (1.0 - smoothstep(0.14, 0.40, uv.y));
    col = mix(col, uLight, wisp * 0.66);
  }

  // The sea of clouds, bank by bank, far to near.
  vec3 horizon = skyAt(1.0);
  vec3 air = mix(skyAt(0.62), horizon, 0.55);
  vec2 toSun = (uSun - uv) / (d + 0.12);
  float most = 0.89 - 0.09 * (1.0 - smoothstep(0.03, 0.2, d)) * uPower;
  for (int i = 0; i < 5; i++) {
    float f = float(i) / 4.0;
    float k = float(i);
    float size = mix(7.2, 2.3, pow(f, 0.7));
    float tall = mix(0.052, 0.185, f);
    float foot = mix(0.838, 1.075, f);
    float x = uv.x - aspect * 0.5;
    float swell = (noise(vec2(x * size * 0.34 + k * 5.3 + uSeed * 2.0, k * 3.7)) - 0.42) * tall * 2.1;
    float rise = (foot - swell - uv.y) / tall; // 0 at the foot line, 1 a full head above
    if (rise > 1.3) continue;

    // Wider than tall, and flatter the farther away.
    vec2 p = vec2(x, uv.y * mix(1.9, 1.35, f)) * size + vec2(k * 7.3 + uSeed * 3.0, k * 4.1);
    float here = heaps(p);
    float body = here * 1.55 - 0.32 - rise;
    float mask = smoothstep(0.0, mix(0.20, 0.30, f), body);
    if (mask <= 0.0) continue;

    // Which way a head faces: toward the sun it is lit, away from it shaded.
    float reach = exp(-d * mix(2.4, 1.9, f)) * uPower;
    float facing = here - heaps(p + vec2(toSun.x, toSun.y - 0.6) * 0.2);
    float deep = smoothstep(0.1, 1.7, body);
    float lit = 0.50 + facing * mix(1.9, 2.5, reach) - deep * mix(0.50, 0.30, reach) + 0.20 * reach;

    vec3 c = mix(mix(uShade, horizon, mix(0.40, 0.14, f) + 0.20 * reach), uLight, clamp(lit, 0.0, 1.0) * 0.94);
    // Its thin edge lets the light through.
    c = mix(c, uLight, (1.0 - smoothstep(0.0, 0.5, body)) * (0.2 + 0.5 * reach));
    c = mix(c, air, (1.0 - f) * 0.42); // the air between us and the far ones
    // Mist pools at the foot of each bank, so the next one stands clear of it.
    c = mix(c, mix(air, uLight, 0.3 * reach), smoothstep(0.9, 2.3, body) * 0.45);
    col = mix(col, below(c, most), mask * mix(0.75, 1.0, f));
  }

  col = mix(12.92 * col, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  col += (hash(gl_FragCoord.xy) - 0.5) / 170.0;
  gl_FragColor = vec4(col, 1.0);
}`;
