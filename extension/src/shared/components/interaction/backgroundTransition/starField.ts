/**
 * The twinkling sky a down-drag brings out (Stars.tsx), as data.
 *
 * One fixed field, not a fresh scatter per mount: the drag's sky and the
 * grounding stage's sky are two layers handing over to each other, and rolled
 * separately every star jumped as one faded into the next. Seeded, they are the
 * same stars, and it is one sky.
 *
 * Three things keep it a sky rather than confetti:
 * - Brightness falls off steeply, so a handful of stars lead and the rest are
 *   faint. (All equally bright, the eye finds no place to rest.)
 * - None stand near the horizon, where the glow and the moon are. The resting
 *   field (--night-stars) ends there too.
 * - Around the words they go quiet: small and faint, so a star never reads as
 *   punctuation, matching what the resting field does.
 */

export type FieldPoint = {
  id: number;
  /** Position, % of the viewport. */
  x: number;
  y: number;
  /** Diameter, px. */
  size: number;
  /** Dim and bright ends of the twinkle (opacity). */
  minOpacity: number;
  maxOpacity: number;
  /** Seconds. */
  duration: number;
  delay: number;
  /** Day motes only: how far one wanders over a cycle, px. */
  driftX?: number;
  driftY?: number;
};

type Viewport = { width: number; height: number };

/** Stars end here (% from the top), thinning out over the last stretch. */
export const HORIZON_Y = 78;

/** Half-axes of the quiet around the words, px from the viewport's centre. */
const WORDS_RX = 230;
const WORDS_RY = 210;
/** How much of a star's light is left in the middle of the words. */
export const WORDS_LIGHT = 0.3;
const WORDS_MAX_SIZE = 1.2;

const MAX_STARS = 230;
const MIN_STARS = 90;
/** One star per this many px², so a phone isn't as crowded as a desktop is. */
const AREA_PER_STAR = 3200;
const MOTES = 70;

/** mulberry32: small, seedable, plenty for scattering stars. */
const createRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Scatter by best candidate: of a few random spots take the one furthest from
 * the stars already placed. Loose enough to stay natural, without the clumps
 * pure chance makes. Any first n of the list are evenly spread too, so a small
 * screen just takes fewer.
 */
const scatter = (count: number, maxY: number, random: () => number) => {
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    let best = { x: 0, y: 0 };
    let bestDistance = -1;
    for (let c = 0; c < 4; c++) {
      const p = { x: random() * 100, y: random() * maxY };
      const distance = points.reduce(
        (min, q) => Math.min(min, (p.x - q.x) ** 2 + (p.y - q.y) ** 2),
        Infinity,
      );
      if (distance > bestDistance) {
        best = p;
        bestDistance = distance;
      }
    }
    points.push(best);
  }
  return points;
};

const scatterNight = (): FieldPoint[] => {
  const random = createRandom(7);
  return scatter(MAX_STARS, HORIZON_Y, random).map(({ x, y }, id) => {
    // A few lead, most are faint; and they thin toward the horizon.
    const lead = random() ** 4;
    const altitude = Math.min(1, (HORIZON_Y - y) / 20);
    const maxOpacity = (0.4 + 0.6 * lead) * (0.35 + 0.65 * altitude);
    return {
      id,
      x,
      y,
      size: 1 + 1.8 * lead,
      // A soft shimmer that never blinks fully off.
      minOpacity: maxOpacity * (0.4 + random() * 0.4),
      maxOpacity,
      duration: 3 + random() * 3,
      delay: random() * 6,
    };
  });
};

// Day: far fewer and larger than the stars - specks of light hanging in the
// air, not a starfield recoloured. Long cycles and negative delays start every
// mote mid-wander, so the field fades in already alive, never in lockstep.
const scatterDay = (): FieldPoint[] => {
  const random = createRandom(11);
  return scatter(MOTES, 100, random).map(({ x, y }, id) => {
    const duration = 10 + random() * 12;
    return {
      id,
      x,
      y,
      size: 2 + random() * 3,
      // Deeper dips than the stars': a mote drifting out of the light nearly
      // disappears, which is what makes the glints read as light.
      minOpacity: 0.15 + random() * 0.4,
      maxOpacity: 1,
      duration,
      delay: -random() * duration,
      // A slow, slightly rising wander - dust in warm air.
      driftX: random() * 24 - 12,
      driftY: -(random() * 12 + 4),
    };
  });
};

// Scattered on first use: the content script loads this module on every page,
// and almost none of them ever bring the sky out.
let night: FieldPoint[] | undefined;
let day: FieldPoint[] | undefined;

/** 0 in the middle of the words → 1 clear of them. */
const clearOfWords = (point: FieldPoint, { width, height }: Viewport) => {
  const dx = ((point.x / 100 - 0.5) * width) / WORDS_RX;
  const dy = ((point.y / 100 - 0.5) * height) / WORDS_RY;
  // Full quiet out to 70% of the ellipse, then feathered to its edge.
  const t = Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 0.7) / 0.5));
  return t * t * (3 - 2 * t);
};

export const starFieldFor = (
  variant: "night" | "day",
  viewport: Viewport,
): FieldPoint[] => {
  const count = Math.round((viewport.width * viewport.height) / AREA_PER_STAR);
  const field =
    variant === "day"
      ? (day ??= scatterDay())
      : (night ??= scatterNight()).slice(
          0,
          Math.min(MAX_STARS, Math.max(MIN_STARS, count)),
        );
  return field.map((point) => {
    const clear = clearOfWords(point, viewport);
    const light = WORDS_LIGHT + (1 - WORDS_LIGHT) * clear;
    const quietSize = Math.min(point.size, WORDS_MAX_SIZE);
    return {
      ...point,
      size:
        variant === "day"
          ? point.size
          : quietSize + (point.size - quietSize) * clear,
      minOpacity: point.minOpacity * light,
      maxOpacity: point.maxOpacity * light,
    };
  });
};
