/**
 * The living time-of-day sky (issue #123).
 *
 * One timeline drives every sky surface. The ambient app background quietly
 * tracks the local hour through pastel keyframes, and the sun-drag reveals
 * (down → sunset/dusk, up → zenith blue) are targets on the *same* timeline -
 * so the gesture reads as leaning away from "now" toward evening or toward
 * the zenith, and releasing springs back to the present, instead of jumping
 * to a fixed postcard sky that may contradict the actual time of day.
 *
 * The hours here are the *palette's* clock. What time it actually is on that
 * clock comes from the real sun (sky/solarSky.ts): the keyframes are pinned to
 * solar elevation, so dusk lands at the real dusk in June and December alike.
 * The fixed 19:00/06:00 boundary below is the fallback when no location can
 * be derived from the time zone - and what the native widgets still use.
 *
 * Night stays owned by the dark theme's background in _variables.scss; the
 * only things shaped there live are the sunset's fading afterglow and the
 * stars coming out (both by twilight depth in solarSky.ts; nightAfterglowAt is
 * the clock fallback) - otherwise this module shapes the light window.
 * Guardrail from the issue: this is slow ambient *state*, not animation -
 * values step per minute (see applySkyForNow), nothing drifts visibly.
 *
 * All values are pure data/functions; DOM application lives in
 * addWrapperClasses.ts.
 */

/** Top-to-horizon anchor colors of a sky; ambientSkyStops eases between them. */
export type SkyColors = [string, string, string, string];

/**
 * The two accent tints of the layered day sky (issue: "day skies should be as
 * beautiful as night"). The night sky earns its depth from layers - a warm
 * horizon glow over a star field over the deep gradient - so the day sky gets
 * the same build: a light bloom pooling at the horizon, a static cirrus veil
 * (the day's stars - see --day-veil in _variables.scss), and a gently deeper
 * zenith dome up top. These are the per-hour tints of the two gradient layers;
 * their fixed alphas and ellipse geometry live in _variables.scss.
 *
 * `horizonGlow` is also the light on the living sky's clouds, and `cloudShade`
 * the side of them the sun doesn't reach (sky/livingSky).
 */
export type SkyAccents = {
  zenith: string;
  horizonGlow: string;
  cloudShade: string;
};

// The fixed-clock day/night boundary: the fallback when the time zone gives no
// location (sky/solarSky.ts clockSkyMoment), the `?skyHour=` preview pin, and
// the boundary the native widgets mirror (widgetClockMirror.test.ts). With a
// location, the real sun decides instead (NIGHT_ELEVATION).
export const NIGHT_START_HOUR = 19;
export const NIGHT_END_HOUR = 6;

/**
 * When the sunset's warm horizon has fully left the night sky.
 *
 * The dark sky's bottom band used to hold a reddish afterglow all night, which
 * reads as "just after sunset" - honest at 19:30, wrong at 3am, where it sat
 * as a permanent brown smudge under an otherwise cool sky. So the warmth is
 * early-night only: full at NIGHT_START_HOUR, gone from here on, and the rest
 * of the night is the cool deep-night gradient.
 */
export const NIGHT_AFTERGLOW_END_HOUR = 21;

/**
 * How much of the sunset is left in the night sky at this hour (1 → 0).
 *
 * Drives `--night-afterglow`, which scales the warm layers of the dark
 * `--background-gradient` (_variables.scss); addWrapperClasses.ts sets it
 * inline per minute. Zero outside the early-night window - including the small
 * hours before dawn, which are night but nowhere near a sunset. The static
 * skies (loading gradients, widget cards) have no JS to set it, so they fall
 * back to the deep-night sky, the same way they omit the stars.
 */
export const nightAfterglowAt = (hour: number): number =>
  hour < NIGHT_START_HOUR || hour >= NIGHT_AFTERGLOW_END_HOUR
    ? 0
    : 1 -
      (hour - NIGHT_START_HOUR) / (NIGHT_AFTERGLOW_END_HOUR - NIGHT_START_HOUR);

/**
 * Ambient pastel keyframes across the light window. These are the *resting*
 * app background, so they must stay light enough for the light theme's dark
 * text at every hour - the saturated skies live in the drag targets below.
 * The 9:00 "morning" keyframe is the classic static sky from _variables.scss
 * (pinned by a test) so the long-standing brand look is the timeline's anchor.
 */
type SkyKeyframe = {
  hour: number;
  label: string;
  colors: SkyColors;
  accents: SkyAccents;
};

export const AMBIENT_SKY_KEYFRAMES: ReadonlyArray<SkyKeyframe> = [
  {
    hour: 6,
    label: "dawn",
    colors: ["#8d9fd4", "#b7bfe4", "#ecccd4", "#fcc6ac"],
    accents: {
      zenith: "#8d9fd4",
      horizonGlow: "#fff0e4",
      cloudShade: "#b39fcb",
    },
  },
  {
    hour: 9,
    label: "morning",
    colors: ["#82b5ec", "#aed0f4", "#dbe2f0", "#fbdccb"],
    accents: {
      zenith: "#82b5ec",
      horizonGlow: "#fffaf2",
      cloudShade: "#a3bfe0",
    },
  },
  {
    hour: 13,
    label: "midday",
    colors: ["#72b0ec", "#98c8f4", "#bfdcf7", "#d9e7f6"],
    accents: {
      zenith: "#72b0ec",
      horizonGlow: "#ffffff",
      cloudShade: "#93bae2",
    },
  },
  {
    hour: 16.5,
    label: "afternoon",
    colors: ["#82ade4", "#b6c8ec", "#eed5da", "#fdcaa2"],
    accents: {
      zenith: "#82ade4",
      horizonGlow: "#fff4e2",
      cloudShade: "#aeb0d2",
    },
  },
  {
    hour: 19,
    label: "dusk",
    colors: ["#7a88c8", "#b7a6d6", "#eeb0b2", "#fdb480"],
    accents: {
      zenith: "#7a88c8",
      horizonGlow: "#ffe2c4",
      cloudShade: "#927ab0",
    },
  },
];

/**
 * Peach and noon blue mix to plain grey, so the palette goes from one to the
 * other by way of lilac. These are only points on that way, not skies of their
 * own: what is baked per keyframe (the widgets' faces, Android's loading sky)
 * knows nothing of them, and is at most a shade off low at the horizon.
 */
const AMBIENT_SKY_CROSSINGS: ReadonlyArray<SkyKeyframe> = [
  {
    hour: 11,
    label: "toward midday",
    colors: ["#7ab3ec", "#a3cbf5", "#cfdef7", "#efe1f0"],
    accents: {
      zenith: "#7ab3ec",
      horizonGlow: "#fffdf9",
      cloudShade: "#9dbbe2",
    },
  },
  {
    hour: 14.25,
    label: "toward afternoon",
    colors: ["#7aaee9", "#a7c6f1", "#d9d9f0", "#efdbe8"],
    accents: {
      zenith: "#7aaee9",
      horizonGlow: "#fffaf1",
      cloudShade: "#a2b5dc",
    },
  },
];

/** Every point the day's palette passes through, in order. */
export const AMBIENT_SKY_TIMELINE: ReadonlyArray<SkyKeyframe> = [
  ...AMBIENT_SKY_KEYFRAMES,
  ...AMBIENT_SKY_CROSSINGS,
].sort((a, b) => a.hour - b.hour);

/**
 * From this hour the drag targets start deepening toward night: the ambient
 * sky is already warming toward dusk, so a fixed sunset target would lose its
 * reveal payoff exactly at golden hour (and a fixed midday blue would read as
 * a time machine). This is the timeline's minimum-contrast floor.
 */
export const DUSK_BLEND_START_HOUR = 17;

// Drag-down reveal (grounding). The classic values mirror the light-mode
// --bg-transition-sunset-* tokens in _variables.scss.
const CLASSIC_SUNSET: SkyColors = ["#4f78bb", "#f49f73", "#ffd36a", "#ef6f63"];
const DEEP_DUSK: SkyColors = ["#2b3f70", "#b0687a", "#e69a55", "#a94f57"];

// Drag-up reveal (zenith). Classic values mirror --bg-transition-bluesky-*.
const CLASSIC_ZENITH: [string, string] = ["#0058c1", "#0a75bc"];
const EVENING_ZENITH: [string, string] = ["#16305f", "#2a4f7d"];

const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const lerpHex = (a: string, b: string, t: number): string => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  let out = "#";
  for (const shift of [16, 8, 0]) {
    const ca = (pa >> shift) & 0xff;
    const cb = (pb >> shift) & 0xff;
    out += Math.round(ca + (cb - ca) * t)
      .toString(16)
      .padStart(2, "0");
  }
  return out;
};

const lerpColors = <T extends string[]>(a: T, b: T, t: number): T =>
  a.map((c, i) => lerpHex(c, b[i], t)) as T;

/**
 * Piecewise-linear lerp along the ambient timeline. Hours outside the light
 * window clamp to its edges: the dark theme owns the real night sky, and the
 * only light-mode caller outside the window is a stale tab whose theme was
 * decided at load - holding the dusk (or dawn) edge is the honest sky for it.
 */
const ambientKeyframeLerp = <T extends string[]>(
  hour: number,
  pick: (kf: SkyKeyframe) => T,
): T => {
  const kfs = AMBIENT_SKY_TIMELINE;
  const h = clamp(hour, kfs[0].hour, kfs[kfs.length - 1].hour);
  for (let i = 1; i < kfs.length; i++) {
    if (h <= kfs[i].hour) {
      const t = (h - kfs[i - 1].hour) / (kfs[i].hour - kfs[i - 1].hour);
      return lerpColors(pick(kfs[i - 1]), pick(kfs[i]), t);
    }
  }
  return pick(kfs[kfs.length - 1]);
};

/** Ambient sky colors at a fractional local hour (see ambientKeyframeLerp). */
export const ambientSkyColorsAt = (hour: number): SkyColors =>
  ambientKeyframeLerp(hour, (kf) => kf.colors);

/** The layered day sky's accent tints at a fractional local hour. */
export const ambientSkyAccentsAt = (hour: number): SkyAccents => {
  const [zenith, horizonGlow, cloudShade] = ambientKeyframeLerp(hour, (kf) => [
    kf.accents.zenith,
    kf.accents.horizonGlow,
    kf.accents.cloudShade,
  ]);
  return { zenith, horizonGlow, cloudShade };
};

/**
 * "#rrggbb" → "r, g, b" for the `--*-rgb` custom-property idiom
 * (_variables.scss wraps these in rgba() at fixed alphas, the same way
 * --horizon-reflection-rgb works for the night companion's glow).
 */
export const hexToRgbChannels = (hex: string): string => {
  const p = parseInt(hex.slice(1), 16);
  return `${(p >> 16) & 0xff}, ${(p >> 8) & 0xff}, ${p & 0xff}`;
};

/** 0 before the dusk blend starts, 1 at the night boundary. */
export const duskBlendAt = (hour: number): number =>
  clamp(
    (hour - DUSK_BLEND_START_HOUR) / (NIGHT_START_HOUR - DUSK_BLEND_START_HOUR),
    0,
    1,
  );

/** Drag-down target colors: classic sunset by day, deepening toward night. */
export const duskTargetColorsAt = (hour: number): SkyColors =>
  lerpColors(CLASSIC_SUNSET, DEEP_DUSK, duskBlendAt(hour));

/** Drag-up target colors: classic zenith blue by day, dimming toward evening. */
export const zenithTargetColorsAt = (hour: number): [string, string] =>
  lerpColors(CLASSIC_ZENITH, EVENING_ZENITH, duskBlendAt(hour));

/**
 * Every sky gradient's interpolation slot: `in oklab` where the engine supports
 * gradient colour spaces, nothing (plain sRGB) where it doesn't - see the
 * --sky-interpolation @supports block in _variables.scss. Inline styles built
 * from these must land inside the app root, which defines the var.
 */
export const SKY_INTERPOLATION = "var(--sky-interpolation,)";

// Where the four anchor colors sit (the first is held from the top to 4%).
const AMBIENT_ANCHORS = [0, 4, 34, 62, 100];
// Where the eased sky is sampled, and the half-width (in % of the height) of
// the window each sample averages over. gen_loading_sky.py bakes the native
// skies with the same three numbers (pinned by skyTimelineScssSync.test.ts).
const EASED_STOPS = [6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 76];
const EASE_WINDOW = 14;
const EASE_TAPS = 6;

/**
 * The ambient sky's color stops, eased.
 *
 * Joining the four anchors with straight ramps turns the color sharply at each
 * one, and the eye sharpens every such turn into a line (Mach bands): the day
 * sky read as stacked blue, green and yellow stripes with a ridge at 18% and
 * another at 54%. So each stop is the average of the straight ramps around it,
 * which rounds the turns off and leaves everything between them, and both ends,
 * where they were.
 */
export const ambientSkyStops = (c: SkyColors): [string, number][] => {
  const at = [c[0], c[0], c[1], c[2], c[3]].map((hex) =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  );
  const straight = (y: number, channel: number): number => {
    const i = Math.max(
      1,
      AMBIENT_ANCHORS.findIndex((anchor) => y <= anchor),
    );
    const [from, to] = [AMBIENT_ANCHORS[i - 1], AMBIENT_ANCHORS[i]];
    const t = clamp((y - from) / (to - from), 0, 1);
    return at[i - 1][channel] + (at[i][channel] - at[i - 1][channel]) * t;
  };
  const eased = EASED_STOPS.map((y): [string, number] => {
    let hex = "#";
    for (const channel of [0, 1, 2]) {
      let sum = 0;
      for (let k = -EASE_TAPS; k <= EASE_TAPS; k++) {
        sum += straight(y + (EASE_WINDOW * k) / EASE_TAPS, channel);
      }
      hex += Math.round(sum / (2 * EASE_TAPS + 1))
        .toString(16)
        .padStart(2, "0");
    }
    return [hex, y];
  });
  return [[c[0], 0], ...eased, [c[3], 100]];
};

/**
 * Gradient builders. Stop positions mirror the composed gradients in
 * _variables.scss (--background-gradient / --background-sunset-gradient) and
 * BackgroundTransition.scss (.background-blue) - keep them in sync so an
 * inline override is pixel-compatible with the stylesheet default.
 */
export const ambientSkyGradient = (c: SkyColors): string =>
  `linear-gradient(to bottom ${SKY_INTERPOLATION}, ${ambientSkyStops(c)
    .map(([color, at]) => `${color} ${at}%`)
    .join(", ")})`;

/**
 * The full layered ambient day sky as a CSS background value - horizon bloom
 * over cirrus veil over zenith dome over the pastel base. Mirrors the light
 * theme's composed --background-gradient in _variables.scss (which builds the
 * same layers from --day-sky-base and the --day-*-rgb vars) - keep geometry and
 * alphas in sync.
 * The veil is referenced as var(--day-veil) so the SVG in _variables.scss
 * stays the only copy; callers must render inside the app root. Used by the
 * styleguide's sky strips so previews show the sky that actually ships.
 */
export const ambientSkyLayeredBackground = (
  colors: SkyColors,
  accents: SkyAccents,
): string => {
  const glow = hexToRgbChannels(accents.horizonGlow);
  const zenith = hexToRgbChannels(accents.zenith);
  return [
    `radial-gradient(ellipse 90% 32% at 50% 108% ${SKY_INTERPOLATION}, rgba(${glow}, 0.65) 0%, rgba(${glow}, 0.3) 48%, transparent 78%)`,
    "var(--day-veil)",
    `radial-gradient(ellipse 130% 52% at 50% -14% ${SKY_INTERPOLATION}, rgba(${zenith}, 0.55) 0%, rgba(${zenith}, 0.38) 30%, rgba(${zenith}, 0.17) 58%, rgba(${zenith}, 0.05) 78%, transparent 96%)`,
    ambientSkyGradient(colors),
  ].join(", ");
};

export const duskTargetGradient = (c: SkyColors): string =>
  `linear-gradient(to bottom ${SKY_INTERPOLATION}, ${c[0]} 0%, ${c[0]} 14%, ${c[1]} 54%, ${c[2]} 78%, ${c[3]} 100%)`;

export const duskTargetGradientAt = (hour: number): string =>
  duskTargetGradient(duskTargetColorsAt(hour));

/** Every hour-keyed value of the light sky, resolved together. */
export type DaySky = {
  colors: SkyColors;
  accents: SkyAccents;
  dusk: SkyColors;
  zenith: [string, string];
};

const daySkyAtHour = (hour: number): DaySky => ({
  colors: ambientSkyColorsAt(hour),
  accents: ambientSkyAccentsAt(hour),
  dusk: duskTargetColorsAt(hour),
  zenith: zenithTargetColorsAt(hour),
});

/**
 * The light sky at a palette hour, optionally crossfaded toward a second one
 * (`blend.weight` 0 → `hour`, 1 → `blend.hour`). The crossfade is only used
 * by a sun that never sets (sky/solarSky.ts): around solar midnight its dusk
 * side eases into its dawn side instead of jumping between them.
 */
export const daySkyAt = (
  hour: number,
  blend?: { hour: number; weight: number } | null,
): DaySky => {
  const a = daySkyAtHour(hour);
  if (!blend || blend.weight <= 0) return a;
  const b = daySkyAtHour(blend.hour);
  const t = clamp(blend.weight, 0, 1);
  const [zenith, horizonGlow, cloudShade] = lerpColors(
    [a.accents.zenith, a.accents.horizonGlow, a.accents.cloudShade],
    [b.accents.zenith, b.accents.horizonGlow, b.accents.cloudShade],
    t,
  );
  return {
    colors: lerpColors(a.colors, b.colors, t),
    accents: { zenith, horizonGlow, cloudShade },
    dusk: lerpColors(a.dusk, b.dusk, t),
    zenith: lerpColors(a.zenith, b.zenith, t),
  };
};

export const zenithTargetGradientAt = (hour: number): string => {
  const [top, bottom] = zenithTargetColorsAt(hour);
  return `linear-gradient(to bottom ${SKY_INTERPOLATION}, ${top}, ${bottom})`;
};

/**
 * Parse the `?skyHour=` dev override (styleguide / dashboard simulation),
 * mirroring the `?theme=` pattern in addWrapperClasses.ts. Accepts a
 * fractional hour ("17.5") or "HH:MM" ("17:30"); null if absent or invalid.
 */
export const parseSkyHourParam = (search: string): number | null => {
  const raw = new URLSearchParams(search).get("skyHour");
  if (!raw) return null;
  let hour: number;
  if (raw.includes(":")) {
    const [h, m] = raw.split(":");
    const mins = Number(m);
    if (h === "" || m === "" || !(mins >= 0 && mins < 60)) return null;
    hour = Number(h) + mins / 60;
  } else {
    hour = Number(raw);
  }
  return Number.isFinite(hour) && hour >= 0 && hour < 24 ? hour : null;
};
