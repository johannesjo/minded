import type { MoonPhase } from "./lunarPhase";

/**
 * The night side of the moon disc, as a CSS background layer for
 * `.moon-face::after` (Sun.scss, via `--moon-shadow`).
 *
 * The lit part of the moon is bounded by its limb on one side and the
 * terminator - a half-ellipse whose width is |cos| of the phase angle - on the
 * other. So the shadow is "everything on the dark side of that half-ellipse",
 * which one SVG path draws for every phase: a crescent's terminator bulges
 * into the lit half, a gibbous one away from it. It is laid down twice, the way
 * the real terminator looks: an edge that is there, and a wide, faint one over
 * the lit side, where the sun only grazes the ground. (One wide blur alone is a
 * moon out of focus, and it bent the edge into an S where it met the poles.)
 *
 * The shadow is not black. It is the earthshine - sunlight bounced off Earth
 * onto the moon's night side - a dim cool wash that leaves the dark limb and
 * its maria faintly readable. That keeps the companion a recognisable,
 * tappable moon even at new moon, where a true-to-life sky would show nothing
 * at all. The halo follows the phase too (moonHaloLeanFor), in place only: the
 * moon still never warms - docs/sun-halo.md.
 *
 * Seen from the southern hemisphere the moon is flipped left-right: it waxes
 * from the left there.
 */

/**
 * The earthshine: the dark side's colour and how much of the face it veils.
 * Just above the night sky's own blue - the sky lies in front of the moon too.
 * Lighter than that it reads as a coin, darker than the sky as a hole. So it is
 * lighter in the blue hour, as the sky is, and where the moon rests in the
 * glow of the horizon (.moon-face::before, Sun.scss).
 */
const EARTHSHINE_RGB = [0x14, 0x27, 0x4b];
const EARTHSHINE_TWILIGHT_RGB = [0x3c, 0x4e, 0x80];
const EARTHSHINE_OPACITY = 0.94;
/** The edge's softness and the grazing light's, a gaussian's σ in % of the disc. */
const EDGE_BLUR = 1.5;
const GRAZING_BLUR = 8;
/** How much of the light is gone by the time it only grazes the ground. */
const GRAZING_OPACITY = 0.55;
/**
 * The maria by earthlight, [cx, cy, rx, ry]: the face's own (Sun.scss), with half
 * the earthshine of the rest. They are what makes the dark side a moon;
 * what the veil lets through of the lit ones is too little to see.
 */
const DARK_MARIA = [
  [21, 46, 13, 21],
  [37, 28, 15, 12],
  [59, 31, 10, 9],
  [68, 44, 11, 10],
  [40, 66, 17, 8],
  [76, 58, 7, 8],
  [80, 25, 5, 4],
];
const DARK_MARIA_OPACITY = 0.45;
const DARK_MARIA_BLUR = 5;
/**
 * How far past the lit limb the light may reach before the blur, at most. The
 * lit side's clear area is a lune that hugs the limb and is no wider than the
 * crescent itself, so it pinches shut at both poles and vanishes at new moon.
 */
const LIMB_MARGIN = 20;
/** Above this lit fraction the shadow is a hairline: draw a plain full moon. */
const FULL_MOON_ILLUMINATION = 0.99;

/**
 * How far the moon leans, in degrees. Its lit side always faces the sun, and
 * the sun of a night sky is below the horizon - so the light sits low on the
 * disc, tipped toward the ground on whichever side it falls. Drawn bolt upright,
 * a half moon stops reading as a moon and becomes a contrast icon.
 */
const TILT_DEGREES = 22;

/** The glow's furthest lean and tuck (moonHaloLeanFor), px on an 80px disc. */
const HALO_LEAN = 15;
const HALO_TUCK = 13;
/** The lit sliver over which both come in, and the tuck there is without one. */
const HALO_SLIVER = 0.05;
const NEW_MOON_TUCK = 0.15;

const round = (v: number): number => Math.round(v * 10) / 10;

const blur = (id: string, deviation: number): string =>
  `<filter id='${id}' x='-50%25' y='-50%25' width='200%25' height='200%25'` +
  // In sRGB: blurred in linear light, a blue this dark came out purple.
  " color-interpolation-filters='sRGB'>" +
  `<feGaussianBlur stdDeviation='${deviation}'/></filter>`;

/**
 * How far the moon's glow leans toward its lit side, in px on a full-size disc:
 * the light comes from there, and the dark limb casts none. The less of it is
 * lit, the further the glow also draws in behind the disc (`tuck`), so a crescent
 * shines along its edge instead of wearing a ring. Nothing at full moon. At new
 * moon it doesn't lean at all: the even glow is what there is to find.
 */
export const moonHaloLeanFor = (
  phase: MoonPhase,
  isSouthernHemisphere = false,
): { x: number; y: number; tuck: number } => {
  const lit = phase.illumination;
  // In over the first sliver, and gone again once the moon is full.
  const sliver = Math.min(1, lit / HALO_SLIVER);
  const lean = HALO_LEAN * sliver * Math.max(0, 1 - lit) ** 0.6;
  const tilt = (TILT_DEGREES * Math.PI) / 180;
  const side = phase.isWaxing === isSouthernHemisphere ? -1 : 1;
  return {
    x: round(side * lean * Math.cos(tilt)),
    y: round(lean * Math.sin(tilt)),
    tuck: round(
      HALO_TUCK *
        (NEW_MOON_TUCK + (1 - NEW_MOON_TUCK) * sliver) *
        Math.max(0, 1 - lit),
    ),
  };
};

/** A CSS background value for the moon's night side, or `none` at full. */
export const moonShadowLayerFor = (
  phase: MoonPhase,
  isSouthernHemisphere = false,
  /** SkyMoment.twilight: how light the sky around it still is. */
  twilight = 0,
): string => {
  if (phase.illumination >= FULL_MOON_ILLUMINATION) return "none";
  // Drawn lit-on-the-right (waxing, as seen from the north), shadow on the
  // left of the terminator; mirrored for the other three cases.
  const c = Math.cos(2 * Math.PI * phase.cycle); // 1 new … -1 full
  const rx = round(50 * Math.abs(c));
  // From the disc's bottom pole back up to its top: sweep 0 bulges right
  // (crescent - the shadow takes more than half), 1 bulges left (gibbous).
  const sweep = c > 0 ? 0 : 1;
  const mirror = phase.isWaxing === isSouthernHemisphere;
  // Everything is shadow except the lit lune: out from the top pole past the
  // limb, then back up the terminator. The blur takes in what lies just past
  // the limb, so that margin must shrink with the crescent - a clear band out
  // there of fixed width lit the rim of a new moon's lit-side half and left a
  // hard step against the dark half at each pole.
  const litWidth = 50 * (1 - c);
  const rLimb = round(50 + Math.min(LIMB_MARGIN, 2 * litWidth));
  const path =
    `M-20,-20 H120 V120 H-20 Z ` +
    `M50,0 A${rLimb},50 0 0 1 50,100 A${rx},50 0 0 ${sweep} 50,0 Z`;
  const earthshine = EARTHSHINE_RGB.map(
    (night, i) => night + (EARTHSHINE_TWILIGHT_RGB[i] - night) * twilight,
  );
  const fill = earthshine.map(Math.round).join(",");
  // The sky's light lies over them and the rest alike, so they pale in it.
  const mare = earthshine
    .map((v, i) => Math.round(v - EARTHSHINE_RGB[i] / 2))
    .join(",");
  const transform = `transform='${mirror ? "matrix(-1 0 0 1 100 0) " : ""}rotate(${TILT_DEGREES} 50 50)'`;
  const night = `d='${path}' fill-rule='evenodd' ${transform}`;
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>" +
    blur("e", EDGE_BLUR) +
    blur("g", GRAZING_BLUR) +
    blur("m", DARK_MARIA_BLUR) +
    `<g fill='rgb(${fill})'>` +
    `<path opacity='${GRAZING_OPACITY}' filter='url(%23g)' ${night}/>` +
    `<path opacity='${EARTHSHINE_OPACITY}' filter='url(%23e)' ${night}/></g>` +
    `<mask id='n'><path fill='white' filter='url(%23e)' ${night}/></mask>` +
    `<g mask='url(%23n)'><g fill='rgb(${mare})' opacity='${DARK_MARIA_OPACITY}' filter='url(%23m)'>` +
    DARK_MARIA.map(
      ([cx, cy, rx, ry]) =>
        `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}'/>`,
    ).join("") +
    "</g></g></svg>";
  return `url("data:image/svg+xml;utf8,${svg}")`;
};
