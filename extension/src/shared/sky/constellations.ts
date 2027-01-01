/**
 * The constellation standing in tonight's sky.
 *
 * The moon is tonight's (lunarPhase.ts), so the stars are too: among the
 * scattered ones stands the figure that is really up on an evening of this
 * season, from where the person is. Real stars at their real places, brightness
 * and colour (Yale Bright Star Catalogue) - and nothing else said about it. No
 * lines, no name: whoever knows it finds it, for everyone else it is a sky.
 *
 * It is one figure for the whole night and hardly changes from one to the next,
 * so it stands as still as the rest (nightStarField.ts places it there).
 */

/** Right ascension in hours, declination in degrees, magnitude, colour (B−V). */
type CatalogueStar = [ra: number, dec: number, magnitude: number, bv: number];

export type Constellation = {
  name: string;
  stars: CatalogueStar[];
  /** What stands at the figure's middle: right ascension, declination. */
  middle: [ra: number, dec: number];
  /**
   * Turned clockwise from north-up, as it stands on an evening of its season.
   * (The Plough and Cassiopeia pass overhead, where either way up is true: they
   * stand the way they are known.)
   */
  turn: number;
  /** Magnitudes brighter than it is: a figure of few, even stars needs them. */
  lift: number;
  /** How large it is drawn: px per degree, on a phone. */
  scale: number;
};

const ORION: Constellation = {
  name: "Orion",
  stars: [
    [5.242, -8.2, 0.12, -0.03], // Rigel
    [5.92, 7.41, 0.5, 1.85], // Betelgeuse
    [5.419, 6.35, 1.64, -0.22], // Bellatrix
    [5.604, -1.2, 1.7, -0.19], // the belt
    [5.679, -1.94, 1.85, -0.21],
    [5.533, -0.3, 2.23, -0.22],
    [5.796, -9.67, 2.06, -0.17], // Saiph
    [5.591, -5.91, 2.77, -0.24], // the sword
    [5.588, -5.2, 3.9, 0],
    [5.408, -2.4, 3.36, -0.17],
    [5.586, 9.93, 3.54, -0.18], // the head
    [4.831, 6.96, 3.19, 0.45], // the bow
    [4.853, 5.6, 3.69, -0.17],
    [4.904, 2.44, 3.72, -0.18],
    [4.843, 8.9, 4.36, 0],
  ],
  middle: [5.5, 0],
  turn: 0,
  lift: 0.25,
  scale: 7,
};

const PLOUGH: Constellation = {
  name: "the Plough",
  stars: [
    [11.062, 61.75, 1.79, 1.07], // Dubhe
    [11.031, 56.38, 2.37, -0.02],
    [11.897, 53.69, 2.44, 0],
    [12.257, 57.03, 3.31, 0.08],
    [12.9, 55.96, 1.77, -0.02],
    [13.399, 54.93, 2.27, 0.02], // Mizar and Alcor
    [13.42, 54.99, 4.01, 0.16],
    [13.792, 49.31, 1.86, -0.19],
  ],
  middle: [12.4, 56],
  turn: 0,
  lift: 0.8,
  scale: 8.5,
};

const SWAN_AND_LYRE: Constellation = {
  name: "the Swan and the Lyre",
  stars: [
    [18.616, 38.78, 0.03, 0], // Vega
    [18.982, 32.69, 3.24, -0.05],
    [18.835, 33.36, 3.45, 0],
    [18.746, 37.6, 4.3, 0.19],
    [18.908, 36.9, 4.3, 1.68],
    [20.691, 45.28, 1.25, 0.09], // Deneb
    [20.37, 40.26, 2.2, 0.68],
    [20.77, 33.97, 2.46, 1.03],
    [19.75, 45.13, 2.87, -0.03],
    [19.938, 35.08, 3.89, 1.02],
    [19.512, 27.96, 3.08, 1.13], // Albireo
  ],
  middle: [19.8, 37.5],
  turn: 0,
  lift: 0.6,
  scale: 7,
};

const CASSIOPEIA: Constellation = {
  name: "Cassiopeia",
  stars: [
    [0.153, 59.15, 2.27, 0.34],
    [0.675, 56.54, 2.23, 1.17],
    [0.945, 60.72, 2.47, -0.15],
    [1.43, 60.24, 2.68, 0.13],
    [1.907, 63.67, 3.38, -0.15],
    [0.818, 57.82, 3.44, 0.57],
    [0.55, 62.93, 4.16, 0.14],
  ],
  middle: [1, 60],
  turn: 0,
  lift: 0.9,
  scale: 12,
};

const SOUTHERN_CROSS: Constellation = {
  name: "the Southern Cross",
  stars: [
    [12.443, -63.1, 0.77, -0.24],
    [12.795, -59.69, 1.25, -0.23],
    [12.519, -57.11, 1.63, 1.59],
    [12.252, -58.75, 2.8, -0.23],
    [12.356, -60.4, 3.59, 1.42],
    [14.66, -60.84, -0.27, 0.71], // the pointers
    [14.064, -60.37, 0.61, -0.23],
  ],
  middle: [13.4, -60.5],
  turn: 0,
  lift: 0,
  scale: 11,
};

/** Month by month, what stands well up around ten in the evening. */
const NORTHERN = [
  ...[ORION, ORION, ORION], // January …
  ...[PLOUGH, PLOUGH, PLOUGH],
  ...[SWAN_AND_LYRE, SWAN_AND_LYRE, SWAN_AND_LYRE],
  ...[CASSIOPEIA, CASSIOPEIA, ORION],
];
/** From down there Orion stands on its head. */
const ORION_OVERTURNED: Constellation = { ...ORION, turn: 180 };
const SOUTHERN = NORTHERN.map((_, month) =>
  month >= 10 || month <= 2 ? ORION_OVERTURNED : SOUTHERN_CROSS,
);

const HALF_A_DAY_MS = 12 * 60 * 60_000;

/** One figure from dusk to dawn: the small hours still belong to the evening. */
export const constellationAt = (
  date: Date,
  isSouthernHemisphere = false,
): Constellation => {
  const evening = new Date(date.getTime() - HALF_A_DAY_MS);
  return (isSouthernHemisphere ? SOUTHERN : NORTHERN)[evening.getMonth()];
};

const RAD = Math.PI / 180;

/**
 * Its stars as they stand before the eye, in degrees from the figure's middle:
 * x to the right, y down. Looking up, east is on the left.
 */
export const starsOf = ({
  stars,
  middle: [ra0, dec0],
  turn,
}: Constellation): {
  x: number;
  y: number;
  magnitude: number;
  bv: number;
}[] => {
  const [sin0, cos0] = [Math.sin(dec0 * RAD), Math.cos(dec0 * RAD)];
  const [sinT, cosT] = [Math.sin(turn * RAD), Math.cos(turn * RAD)];
  return stars.map(([ra, dec, magnitude, bv]) => {
    const [sin, cos] = [Math.sin(dec * RAD), Math.cos(dec * RAD)];
    const away = (ra - ra0) * 15 * RAD;
    // Onto a plane that touches the sky at the middle.
    const depth = sin0 * sin + cos0 * cos * Math.cos(away);
    const west = (-cos * Math.sin(away)) / depth / RAD;
    const south = -(cos0 * sin - sin0 * cos * Math.cos(away)) / depth / RAD;
    return {
      x: west * cosT - south * sinT,
      y: west * sinT + south * cosT,
      magnitude,
      bv,
    };
  });
};
