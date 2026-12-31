import { HORIZON_Y, starFieldFor, WORDS_LIGHT } from "./starField";

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

describe("the twinkling sky", () => {
  it("is one sky: every layer that asks gets the same stars", () => {
    expect(starFieldFor("night", PHONE)).toEqual(starFieldFor("night", PHONE));
    // A bigger window shows more of them, in the same places.
    const at = (v: typeof PHONE) =>
      starFieldFor("night", v).map(({ x, y }) => `${x},${y}`);
    expect(at(DESKTOP).slice(0, at(PHONE).length)).toEqual(at(PHONE));
    expect(at(DESKTOP).length).toBeGreaterThan(at(PHONE).length);
  });

  it("stays quiet around the words", () => {
    const middle = starFieldFor("night", PHONE).filter(
      ({ x, y }) => Math.abs(x - 50) < 35 && Math.abs(y - 50) < 12,
    );
    expect(middle.length).toBeGreaterThan(0);
    for (const star of middle) {
      expect(star.maxOpacity).toBeLessThanOrEqual(WORDS_LIGHT);
      expect(star.size).toBeLessThanOrEqual(1.2);
    }
  });

  it("has a few bright stars and many faint ones", () => {
    const light = starFieldFor("night", DESKTOP).map((s) => s.maxOpacity);
    const bright = light.filter((o) => o > 0.7).length;
    expect(bright).toBeGreaterThan(5);
    expect(bright / light.length).toBeLessThan(0.25);
  });

  it("leaves the horizon to the moon", () => {
    for (const { y } of starFieldFor("night", DESKTOP)) {
      expect(y).toBeLessThanOrEqual(HORIZON_Y);
    }
  });
});
