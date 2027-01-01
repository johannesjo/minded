/**
 * The stars: one fixed field, and the darkness that brings it out.
 *
 * Every surface that shows stars shows *these*, in the same places - the
 * resting night sky (the `--night-stars` layer of --background-gradient), the
 * sky a pulled-down moon reveals, the "stay a while" stage (Stars.tsx) - so the
 * surfaces can hand over to one another and no star ever moves. They don't
 * twinkle either: on a dot a pixel wide, any pulse reads as jitter.
 *
 * What makes them stars rather than confetti is how real ones are spread:
 *
 * - **A figure.** The few that lead are real: the constellation of the season
 *   (constellations.ts), in the open sky above the words.
 * - **Brightness.** A few lead, the rest are pinpricks. The sky holds about
 *   three times as many stars with every magnitude you go fainter, which is the
 *   power law in `brightnessOf`. The brightest are still tiny; it is a soft glow
 *   around them that makes them bright, not a bigger disc.
 * - **Place.** Scattered by chance, clumps and gaps included - an even spacing is
 *   what gives a drawn sky away. The faint ones gather a little along a band, as
 *   they do along the Milky Way, and all of them thin out toward the horizon,
 *   where the air is thick and the moon rests.
 * - **Order.** They don't arrive as a whole sky at once: the brightest show
 *   first after sunset, and the faint ones only once the twilight has drained
 *   (starDepth, solarSky.ts). Dim the moon by pulling it down, and fainter ones
 *   still come out between them (DARKEST).
 *
 * Around the words the field goes quiet, so a star never reads as punctuation
 * ("see if·you").
 *
 * It is drawn in CSS px for the whole screen, from its top edge: the surfaces
 * size it `cover` at `top`, which then means life-size, and a keyboard sliding
 * in below leaves the stars where they are.
 */

import { Constellation, starsOf } from "./constellations";

/** The moon pulled all the way down: half as many stars again. */
export const DARKEST = 1.6;
/** Dusk: only the first few are out. */
export const FIRST_STARS = 0.3;

type Size = { width: number; height: number };

type FieldStar = {
  x: number;
  y: number;
  /** 0.6 = the faintest star of a resting night; the brightest are 8 and up. */
  brightness: number;
  /** When it comes out: its place in the order, 1 = last of a resting night. */
  rank: number;
  tint: string;
};

/**
 * One star of a resting night per this many px² of open sky, on a phone. A large
 * screen's pixels are coarser and lose the finest ones, so it gets by on fewer.
 */
const AREA_PER_STAR = 235;
const PHONE_AREA = 300_000;
/** Larger screens stretch the field instead of growing it without end. */
const MAX_AREA = 1920 * 1080;
/** The stars end here (of the height), thinning out from THINNING on. */
const HORIZON = 0.74;
const THINNING = 0.42;
/** The quiet around the words: its centre and half-axes (width in px). */
const WORDS_AT = 0.4;
const WORDS_RX = 230;
const WORDS_RY = 0.27;
/** No star in the middle of the words is brighter than this. */
export const WORDS_BRIGHTNESS = 1.1;

/** Most are cool white; those bright enough to show one have a colour. */
const STAR_TINT = "%23e6edff";
const TINTS = [STAR_TINT, "%23cfdeff", "%23ffffff", "%23fff1dc", "%23ffdcb8"];
const TINTED_FROM = 1.5;
/** A star's colour by its B−V: blue, white, pale gold, orange. */
const TINT_UPTO = [
  [-0.1, TINTS[1]],
  [0.4, TINTS[2]],
  [0.9, TINTS[3]],
  [9, TINTS[4]],
] as const;
/** From this bright on a star glows. */
const GLOW_FROM = 3.2;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** mulberry32: small, seedable, plenty for scattering stars. */
const createRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** The star counts' power law, read backwards: how bright the rank-th star is. */
const brightnessOf = (rank: number): number => (3.6 * rank) ** -0.4;
const rankOf = (brightness: number): number => brightness ** -2.5 / 3.6;
/**
 * … and the same law for a catalogue's magnitudes, on which the faintest star of
 * a resting night comes out at 5.7: what an eye can just see under a dark sky.
 */
const brightnessOfMagnitude = (m: number): number => 8.5 * 10 ** (-0.2 * m);
/**
 * The scattered stars stop short of the constellation's: it leads, and none so
 * bright stands next to it that it would read as part of the figure.
 */
const SCATTERED_FROM = 2;
const SCATTERED_SHARE = 0.25;
const BESIDE_FIGURE = 1.3;
const FIGURE_BERTH = 30;

/** The Milky Way: it climbs from the horizon to the upper right. */
const BAND_WIDTH = 0.16;
const bandX = (y: number): number => 0.86 - 0.5 * y;

/** How likely a spot is to hold a faint star: most along a slanting band. */
const bandAt = (x: number, y: number): number => {
  const across = (x - bandX(y)) / BAND_WIDTH;
  return 0.42 + 0.58 * Math.exp(-across * across);
};

/** 0 among the words → 1 clear of them. */
const clearOfWords = (dx: number, dy: number): number =>
  // Full quiet out to 70% of the ellipse, then feathered to its edge.
  smooth(clamp01((Math.hypot(dx / WORDS_RX, dy / WORDS_RY) - 0.7) / 0.5));

/** Where a constellation stands: in the open sky above the words. */
const FIGURE_AT = { x: 0.5, y: 0.135 };
/** With sky to spare on either side: larger, and beside them. */
const WIDE_FROM = 1200;
const FIGURE_AT_WIDE = { x: 0.78, y: 0.24, scale: 1.35 };
/** The height its scale is meant for. */
const FIGURE_HEIGHT = 844;

/** Its stars in degrees from its middle, lit by the field's own law. */
export const figureStars = (constellation: Constellation) =>
  starsOf(constellation).map(({ x, y, magnitude, bv }) => ({
    x,
    y,
    brightness: brightnessOfMagnitude(magnitude - constellation.lift),
    tint: TINT_UPTO.find(([upTo]) => bv <= upTo)![1],
  }));

export const placeFigure = (
  constellation: Constellation,
  { width, height }: Size,
): FieldStar[] => {
  const isWide = width >= WIDE_FROM;
  const at = isWide ? FIGURE_AT_WIDE : FIGURE_AT;
  const scale =
    (constellation.scale * (isWide ? FIGURE_AT_WIDE.scale : 1) * height) /
    FIGURE_HEIGHT;
  return figureStars(constellation).map(({ x, y, brightness, tint }) => ({
    x: Math.round(at.x * width + x * scale),
    y: Math.round(at.y * height + y * scale),
    brightness,
    rank: rankOf(brightness),
    tint,
  }));
};

const scatter = (
  { width, height }: Size,
  constellation: Constellation,
): FieldStar[] => {
  const figure = placeFigure(constellation, { width, height });
  const berth = (FIGURE_BERTH * height) / FIGURE_HEIGHT;
  const random = createRandom(29);
  const area = width * height;
  const perStar = AREA_PER_STAR * Math.max(1, area / PHONE_AREA) ** 0.25;
  const perRest = (area * HORIZON) / perStar;
  const stars = [...figure];
  for (let i = 0; i < Math.round(perRest * DARKEST); i++) {
    const rank = (i + figure.length + 0.5) / perRest;
    const law = brightnessOf(rank);
    const own =
      Math.min(law, SCATTERED_FROM) +
      SCATTERED_SHARE * Math.max(0, law - SCATTERED_FROM);
    let x = 0;
    let y = 0;
    let clear = 0;
    let isPlaced = false;
    while (!isPlaced) {
      x = random();
      y = random() * HORIZON;
      clear = clearOfWords((x - 0.5) * width, y - WORDS_AT);
      const thin = smooth(clamp01((HORIZON - y) / (HORIZON - THINNING)));
      // The few that lead belong to no band, and stand in open sky.
      const isLeading = law > GLOW_FROM;
      const spot = isLeading
        ? clear * (y < 0.05 ? 0 : 1)
        : bandAt(x, y) * (0.65 + 0.35 * clear);
      const isBeside =
        own > BESIDE_FIGURE &&
        figure.some(
          (s) => Math.hypot(s.x - x * width, s.y - y * height) < berth,
        );
      isPlaced = !isBeside && random() < thin * spot;
    }
    const quiet = Math.min(own, WORDS_BRIGHTNESS);
    const brightness = quiet + (own - quiet) * clear;
    stars.push({
      x: Math.round(x * width),
      y: Math.round(y * height),
      brightness,
      rank,
      tint:
        brightness < TINTED_FROM
          ? STAR_TINT
          : TINTS[Math.floor(random() * TINTS.length)],
    });
  }
  return stars.sort((a, b) => a.rank - b.rank);
};

/** The size the field is drawn at: this screen's, in CSS px. */
const screenSize = (): Size => {
  const { width, height } =
    typeof screen === "undefined" ? { width: 0, height: 0 } : screen;
  if (!width || !height) return { width: 1440, height: 900 };
  const shrink = Math.min(1, Math.sqrt(MAX_AREA / (width * height)));
  return {
    width: Math.round(width * shrink),
    height: Math.round(height * shrink),
  };
};

let lastField: { key: string; stars: FieldStar[] } | null = null;
export const starFieldFor = (
  size: Size,
  constellation: Constellation,
): FieldStar[] => {
  const key = `${size.width}x${size.height} ${constellation.name} ${constellation.turn}`;
  if (lastField?.key !== key)
    lastField = { key, stars: scatter(size, constellation) };
  return lastField.stars;
};

/** How much of the twilight one star takes to come fully in. */
const STAR_FADE_SPAN = 0.2;

/** 0..1: how far this star has come out at the given depth of darkness. */
export const starVisibilityAt = (rank: number, depth: number): number =>
  clamp01((depth - rank * (1 - STAR_FADE_SPAN)) / STAR_FADE_SPAN);

const round2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * The stars at a depth of darkness, as a CSS `url(...)` - or `none` before the
 * first one is out. 0 = daylight, 1 = true night, DARKEST = no moon in it.
 *
 * All stars that look alike are one path of dots, so a few hundred of them stay
 * a few kilobytes. Opacities go in steps of 0.02: far below what shows, and the
 * per-minute tick leaves the style alone until something has really changed.
 */
export const nightStarsLayerAt = (
  depth: number,
  constellation: Constellation,
  size: Size = screenSize(),
): string => {
  const alike = new Map<string, string>();
  let bright = "";
  for (const star of starFieldFor(size, constellation)) {
    const visible = starVisibilityAt(star.rank, depth);
    if (visible <= 0) continue;
    const b = star.brightness;
    if (b >= GLOW_FROM) {
      // A point of light has no edge: all of it is the one falloff below.
      const r = round2(Math.min(9, 2.4 + 0.75 * b));
      bright += `<circle cx='${star.x}' cy='${star.y}' r='${r}' fill='url(%23g${TINTS.indexOf(star.tint)})' opacity='${round2(Math.min(1, 0.45 + 0.1 * b) * visible)}'/>`;
      continue;
    }
    const opacity = Math.round(Math.min(1, 0.4 * b ** 1.3) * visible * 50) / 50;
    if (opacity <= 0) continue;
    const width = Math.round(Math.min(1.6, 0.7 + 0.35 * (b - 0.65)) * 10) / 10;
    const look = `stroke='${star.tint}' stroke-width='${width}' opacity='${opacity}'`;
    alike.set(look, `${alike.get(look) ?? ""}M${star.x} ${star.y}h0`);
  }
  if (!alike.size && !bright) return "none";
  const faint = [...alike]
    .map(([look, dots]) => `<path ${look} d='${dots}'/>`)
    .join("");
  const glows = TINTS.map(
    (tint, i) =>
      `<radialGradient id='g${i}'>` +
      [
        [0, 1],
        [0.1, 0.95],
        [0.18, 0.45],
        [0.3, 0.16],
        [0.55, 0.05],
        [1, 0],
      ]
        .map(
          ([at, light]) =>
            `<stop offset='${at}' stop-color='${tint}' stop-opacity='${light}'/>`,
        )
        .join("") +
      `</radialGradient>`,
  ).join("");
  const { width, height } = size;
  return (
    `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>` +
    `<defs>${glows}</defs><g fill='none' stroke-linecap='round'>${faint}</g>${bright}</svg>")`
  );
};
