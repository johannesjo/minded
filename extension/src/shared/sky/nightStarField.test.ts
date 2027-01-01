import { readFileSync } from "fs";
import { resolve } from "path";
import { constellationAt } from "./constellations";
import {
  DARKEST,
  FIRST_STARS,
  nightStarsLayerAt,
  placeFigure,
  starFieldFor,
  starVisibilityAt,
  WORDS_BRIGHTNESS,
} from "./nightStarField";

/** One evening for each figure the year holds. */
const ORION = constellationAt(new Date(2027, 0, 15, 22));
const FIGURES = [
  ...[0, 4, 7, 9].map((month) =>
    constellationAt(new Date(2027, month, 15, 22)),
  ),
  ...[0, 5].map((month) =>
    constellationAt(new Date(2027, month, 15, 22), true),
  ),
];

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const SCREENS = [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  PHONE,
  { width: 412, height: 915 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  DESKTOP,
  { width: 1920, height: 1080 },
];

/** Every star drawn in a layer, as "x y" → its opacity. */
const starsIn = (layer: string): Map<string, number> => {
  const stars = new Map<string, number>();
  for (const [, opacity, dots] of layer.matchAll(
    /<path stroke='[^']+' stroke-width='[\d.]+' opacity='([\d.]+)' d='([^']+)'/g,
  )) {
    for (const [, x, y] of dots.matchAll(/M([\d.]+) ([\d.]+)h/g))
      stars.set(`${x} ${y}`, Number(opacity));
  }
  for (const [, x, y, opacity] of layer.matchAll(
    /cx='([\d.]+)' cy='([\d.]+)' r='[\d.]+' fill='url\(%23g\d\)' opacity='([\d.]+)'/g,
  ))
    stars.set(`${x} ${y}`, Number(opacity));
  return stars;
};

describe("the stars", () => {
  it("stand still: every sky that shows a star shows it in the same place", () => {
    const resting = starsIn(nightStarsLayerAt(1, ORION, PHONE));
    const dusk = starsIn(nightStarsLayerAt(FIRST_STARS, ORION, PHONE));
    const darkest = starsIn(nightStarsLayerAt(DARKEST, ORION, PHONE));
    expect(dusk.size).toBeGreaterThan(20);
    expect(resting.size).toBeGreaterThan(dusk.size * 2);
    expect(darkest.size).toBeGreaterThan(resting.size * 1.25);
    for (const at of dusk.keys()) expect(resting.has(at)).toBe(true);
    for (const at of resting.keys()) expect(darkest.has(at)).toBe(true);
  });

  it("have no motion of their own", () => {
    const styles = readFileSync(
      resolve(
        process.cwd(),
        "src/shared/components/interaction/backgroundTransition/Stars.scss",
      ),
      "utf8",
    );
    expect(styles).not.toMatch(/animation|@keyframes|transform/);
    expect(nightStarsLayerAt(DARKEST, ORION, PHONE)).not.toMatch(/<animate/);
  });

  it.each(SCREENS)(
    "are many faint ones and a few that glow, on $width x $height",
    (size) => {
      const stars = starFieldFor(size, ORION).filter(({ rank }) => rank <= 1);
      const glowing = stars.filter(({ brightness }) => brightness > 3.2);
      expect(glowing.length).toBeGreaterThanOrEqual(3);
      expect(glowing.length / stars.length).toBeLessThan(0.08);
      const faint = stars.filter(({ brightness }) => brightness < 1.5);
      expect(faint.length / stars.length).toBeGreaterThan(0.75);
    },
  );

  it.each(SCREENS)(
    "keep quiet around the words, so none reads as punctuation ($width x $height)",
    (size) => {
      const amongWords = starFieldFor(size, ORION).filter(
        ({ x, y }) =>
          Math.abs(x - size.width / 2) < 90 &&
          Math.abs(y / size.height - 0.4) < 0.12,
      );
      expect(amongWords.length).toBeGreaterThan(0);
      for (const { brightness } of amongWords)
        expect(brightness).toBeLessThanOrEqual(WORDS_BRIGHTNESS);
    },
  );

  it.each(SCREENS)(
    "are led by the constellation, whole and clear of the words ($width x $height)",
    (size) => {
      for (const constellation of FIGURES) {
        const field = starFieldFor(size, constellation);
        const figure = placeFigure(constellation, size);
        const byBrightness = [...field].sort(
          (a, b) => b.brightness - a.brightness,
        );
        for (const lead of byBrightness.slice(0, 3))
          expect(figure).toContainEqual(lead);
        for (const star of figure) {
          expect(field).toContainEqual(star);
          expect(star.x).toBeGreaterThan(12);
          expect(star.x).toBeLessThan(size.width - 12);
          expect(star.y).toBeGreaterThan(size.height * 0.035);
          const isOverWords =
            Math.abs(star.x - size.width / 2) < 200 &&
            star.y > size.height * 0.25;
          expect(isOverWords).toBe(false);
        }
      }
    },
  );

  it("leave the horizon to the moon", () => {
    for (const { y } of starFieldFor(DESKTOP, ORION))
      expect(y).toBeLessThanOrEqual(DESKTOP.height * 0.75);
  });

  it("come out brightest first, and more of them as the twilight deepens", () => {
    expect(nightStarsLayerAt(0, ORION, PHONE)).toBe("none");
    const field = starFieldFor(PHONE, ORION);
    for (let i = 1; i < field.length; i++)
      expect(field[i].rank).toBeGreaterThan(field[i - 1].rank);
    let before = 0;
    for (let depth = 0.05; depth <= 1; depth += 0.05) {
      const count = starsIn(nightStarsLayerAt(depth, ORION, PHONE)).size;
      expect(count).toBeGreaterThanOrEqual(before);
      before = count;
    }
    const first = starsIn(nightStarsLayerAt(0.1, ORION, PHONE)).size;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(before * 0.2);
  });

  it("fade in over a stretch of twilight, never a pop", () => {
    expect(starVisibilityAt(0, 0)).toBe(0);
    expect(starVisibilityAt(0, 0.1)).toBeCloseTo(0.5);
    expect(starVisibilityAt(0, 0.2)).toBeCloseTo(1);
    expect(starVisibilityAt(1, 0.8)).toBe(0);
    expect(starVisibilityAt(1, 0.9)).toBeCloseTo(0.5);
    expect(starVisibilityAt(1, 1)).toBeCloseTo(1);
  });

  it("stay a few kilobytes of style", () => {
    expect(nightStarsLayerAt(1, ORION, PHONE).length).toBeLessThan(20_000);
    expect(
      nightStarsLayerAt(DARKEST, ORION, { width: 1920, height: 1080 }).length,
    ).toBeLessThan(90_000);
  });

  // The layer is drawn for the whole screen from its top edge, so this is what
  // makes it life-size, lines the surfaces up, and holds it still over a keyboard.
  it.each([
    "styles/componentsShared/coloured-wrapper.scss",
    "shared/components/interaction/backgroundTransition/BackgroundTransition.scss",
    "shared/components/interaction/backgroundTransition/Stars.scss",
    "shared/components/interaction/grounding/GroundingOverlay.module.scss",
    "android/interaction/indexInteractionAndroid.scss",
  ])("are laid the same way in %s", (file) => {
    const css = readFileSync(resolve(process.cwd(), "src", file), "utf8");
    const count = (re: RegExp) => css.match(re)?.length ?? 0;
    expect(count(/background-size: cover;/g)).toBeGreaterThan(0);
    expect(count(/background-position: top;/g)).toBe(
      count(/background-size: cover;/g),
    );
  });
});
