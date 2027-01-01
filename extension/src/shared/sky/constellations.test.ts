import { constellationAt, starsOf } from "./constellations";

const RAD = Math.PI / 180;
/** Ten in the evening (UTC, at Greenwich's longitude) mid-month. */
const evenings = Array.from(
  { length: 12 },
  (_, month) => new Date(Date.UTC(2027, month, 15, 22)),
);

/** How high a spot of the sky stands at a latitude, in degrees. */
const altitudeOf = ([ra, dec]: [number, number], date: Date, lat: number) => {
  const days = date.getTime() / 86_400_000 - 10957.5; // since J2000
  const siderealHours = 18.697374558 + 24.06570982441908 * days;
  const away = (siderealHours - ra) * 15 * RAD;
  return (
    Math.asin(
      Math.sin(dec * RAD) * Math.sin(lat * RAD) +
        Math.cos(dec * RAD) * Math.cos(lat * RAD) * Math.cos(away),
    ) / RAD
  );
};

describe("tonight's constellation", () => {
  it("is one that is really up that evening, north and south", () => {
    for (const date of evenings) {
      const { middle } = constellationAt(date);
      for (const lat of [40, 52])
        expect(altitudeOf(middle, date, lat)).toBeGreaterThan(17);
      const south = constellationAt(date, true);
      // (October is between the two: the Cross is low then, but it is up.)
      expect(altitudeOf(south.middle, date, -34)).toBeGreaterThan(7);
    }
  });

  it("changes with the season, never within a night", () => {
    const names = (isSouth: boolean) =>
      new Set(evenings.map((date) => constellationAt(date, isSouth).name));
    expect([...names(false)]).toEqual([
      "Orion",
      "the Plough",
      "the Swan and the Lyre",
      "Cassiopeia",
    ]);
    expect([...names(true)]).toEqual(["Orion", "the Southern Cross"]);
    for (let month = 0; month < 12; month++) {
      const evening = constellationAt(new Date(2027, month, 1, 19));
      const smallHours = constellationAt(new Date(2027, month, 2, 6));
      expect(smallHours).toBe(evening);
      const lastEvening = constellationAt(new Date(2027, month + 1, 0, 23));
      const nextMorning = constellationAt(new Date(2027, month + 1, 1, 5));
      expect(nextMorning).toBe(lastEvening);
    }
  });

  it("is drawn the way it stands in the sky", () => {
    const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.hypot(a.x - b.x, a.y - b.y);
    const [rigel, betelgeuse, bellatrix, alnilam, alnitak, mintaka] = starsOf(
      constellationAt(new Date(2027, 0, 15, 22)),
    );
    expect(apart(rigel, betelgeuse)).toBeCloseTo(18.6, 0);
    // The belt: three in a row, evenly spaced, Betelgeuse up and to the left.
    expect(apart(alnitak, alnilam) / apart(alnilam, mintaka)).toBeCloseTo(1, 1);
    expect(apart(alnitak, mintaka)).toBeCloseTo(
      apart(alnitak, alnilam) + apart(alnilam, mintaka),
      1,
    );
    expect(betelgeuse.x).toBeLessThan(bellatrix.x);
    expect(betelgeuse.y).toBeLessThan(alnilam.y);
    expect(rigel.y).toBeGreaterThan(alnilam.y);
    // In the south it stands on its head.
    const [rigelSouth, betelgeuseSouth] = starsOf(
      constellationAt(new Date(2027, 0, 15, 22), true),
    );
    expect(rigelSouth.y).toBeLessThan(betelgeuseSouth.y);
    expect(apart(rigelSouth, betelgeuseSouth)).toBeCloseTo(18.6, 0);

    const [dubhe, merak] = starsOf(constellationAt(new Date(2027, 4, 15, 22)));
    expect(apart(dubhe, merak)).toBeCloseTo(5.4, 0);
  });
});
