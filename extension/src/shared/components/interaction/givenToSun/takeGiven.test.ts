import { readFileSync } from "fs";
import { join } from "path";
import { ANIMATION_TIMING } from "@src/shared/components/interaction/interactionAnimation.const";
import { findGivenEls, GIVEN_ARRIVES_MS, scaleInto } from "./takeGiven";

const read = (path: string): string =>
  readFileSync(join(__dirname, path), "utf8");

const LINE = "textarea";
const CHOSEN = ".isSelected";

/** A pause's words, by the selector that finds them. */
const pause = (found: Record<string, object[]>): Element =>
  ({
    querySelectorAll: (selector: string) =>
      found[selector] ??
      (selector.startsWith("button") ? found.tapped : []) ??
      [],
  }) as unknown as Element;

describe("what was said", () => {
  const line = { value: "Play the guitar", visibility: "visible" };
  const tapped = { textContent: "I hear it" };
  const chosen = [{ textContent: "chest" }, { textContent: "stomach" }];

  beforeAll(() => {
    (globalThis as { getComputedStyle?: unknown }).getComputedStyle = (
      el: object,
    ) => el;
  });
  afterAll(() => {
    delete (globalThis as { getComputedStyle?: unknown }).getComputedStyle;
  });

  it("is the line someone wrote, not the button that sent it", () => {
    expect(findGivenEls(pause({ [LINE]: [line], tapped: [tapped] }))).toEqual([
      line,
    ]);
  });

  it("is the tapped word while the line is empty or not shown yet", () => {
    for (const unseen of [
      { value: "  ", visibility: "visible" },
      { value: "I feel ", visibility: "hidden" },
    ]) {
      expect(
        findGivenEls(pause({ [LINE]: [unseen], tapped: [tapped] })),
      ).toEqual([tapped]);
    }
  });

  it("is every word that was chosen", () => {
    expect(findGivenEls(pause({ [CHOSEN]: chosen, tapped: [tapped] }))).toEqual(
      chosen,
    );
  });

  it("is nothing where a pause ends by itself", () => {
    expect(findGivenEls(pause({}))).toEqual([]);
  });
});

describe("its way into the sun", () => {
  const styles = read("GivenToSun.scss");
  const common = read("../InteractionCommon.tsx");
  const seconds = (animation: string): { runs: number; waits: number } => {
    const [, runs, waits] =
      new RegExp(`animation: ${animation} ([\\d.]+)s .*?([\\d.]+)s both`).exec(
        styles,
      ) ?? [];
    return { runs: +runs, waits: +waits };
  };

  it("starts with the answer and is given up once the sun is taken hold of", () => {
    expect(common).toContain("setGiven(takeGiven(interactionContentEl));");
    expect(common).toMatch(
      /<GivenToSun\s+given=\{getGiven\(\)\}\s+isSunAway=\{\s*getIsDragging\(\) \|\|\s*getIsCompletionStarted\(\) \|\|\s*getIsExitingInteraction\(\)/,
    );
  });

  it("keeps to the foot of the pause, as the sun does when it moves", () => {
    expect(styles).toMatch(
      /\.given-to-sun \{\s*position: absolute;\s*left: 50%;\s*bottom: 0;/,
    );
    expect(read("takeGiven.ts")).toContain("const fromY = boxRect.bottom;");
  });

  it("makes a long line small enough to go in, and a dot no speck", () => {
    expect(300 * scaleInto(300, 80)).toBeLessThanOrEqual(80);
    expect(scaleInto(12, 80)).toBe(0.55);
  });

  it("asks for no motion where none is wanted", () => {
    expect(read("takeGiven.ts")).toMatch(
      /takeGiven = [^{]*\{\s*if \(prefersReducedMotion\(\)\) return undefined;/,
    );
  });

  // The light answers as the words reach it, and the hint waits for that.
  it("fills the time until the next words with one thing after the other", () => {
    const sink = seconds("given-sink");
    const light = seconds("given-light");
    const hintAt =
      (ANIMATION_TIMING.fadeOut.standard + ANIMATION_TIMING.delay.afterAnswer) /
      1000;
    const wordsGoneAt = sink.waits + sink.runs * 0.84;
    expect(light.waits).toBeLessThan(wordsGoneAt);
    expect(light.waits).toBeGreaterThan(sink.waits + sink.runs * 0.45);
    expect(hintAt).toBeGreaterThanOrEqual(light.waits + light.runs * 0.28);
  });

  // THE HALO RULE: on our own sky the sun's light is white, the moon's cool. And
  // it only brightens - a light that grew and shrank would be a breath.
  it("answers in the sun's own light, once, without growing", () => {
    expect(styles).toContain("--light-rgb: 255, 255, 255;");
    expect(styles).toMatch(
      /\.minded-6622-dark \.given-light \{\s*--light-rgb: 200, 220, 255;/,
    );
    expect(styles).not.toContain("infinite");
    const light = styles.slice(styles.indexOf("@keyframes given-light"));
    expect(light).not.toMatch(/transform|width|scale/);
  });
});

describe("the daily questions", () => {
  const daily = read("../../dailyQuestions/DailyQuestions.tsx");
  const styles = read("../../dailyQuestions/DailyQuestions.module.scss");

  it("light the next dot as the answer arrives, never before", () => {
    const [, runs, waits] =
      /given-sink ([\d.]+)s .*?([\d.]+)s both/.exec(read("GivenToSun.scss")) ??
      [];
    const goneAt = (+waits + +runs * 0.84) * 1000;
    expect(GIVEN_ARRIVES_MS).toBeGreaterThanOrEqual(goneAt - 50);
    expect(GIVEN_ARRIVES_MS).toBeLessThan(goneAt + 200);
    expect(daily).toContain(
      "window.setTimeout(() => showStep(step), GIVEN_ARRIVES_MS);",
    );
    expect(daily).toContain("window.clearTimeout(stepTimeout);");
  });

  it("take an answer once, and the next question again", () => {
    expect(daily).toContain("interactionWrapperEl.inert = true;");
    expect(daily).toContain("interactionWrapperEl.inert = false;");
  });

  // The light is wider than the room left below the resting sun.
  it("never grow the page", () => {
    expect(styles).toMatch(/\.givenLayer \{[^}]*overflow: hidden;/);
  });
});

describe("the sun it goes to", () => {
  it("is the pause's own or the dashboard's, for the bell's ring too", () => {
    const sun = read("../sun/sunOnScreen.ts");
    expect(sun).toMatch(
      /within\?\.querySelector\("\.minded-sun"\) \?\?\s*document\.querySelector\("\.minded-sun"\)/,
    );
    expect(read("../bell/BellRing.tsx")).toContain("getSunRect(");
  });
});

describe("an answered question", () => {
  it("doesn't come back when the sun is let go of again", () => {
    expect(read("../InteractionCommon.tsx")).toMatch(
      /if \(!getHasAnswered\(\) \|\| getShowSunInstructions\(\)\) \{\s*setInteractionOpacity\(1\);/,
    );
  });
});
