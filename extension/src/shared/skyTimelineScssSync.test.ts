import { readFileSync } from "fs";
import { resolve } from "path";
import { compileString } from "sass";

import {
  ambientSkyAccentsAt,
  ambientSkyColorsAt,
  ambientSkyGradient,
  ambientSkyLayeredBackground,
  hexToRgbChannels,
} from "./skyTimeline";

/**
 * Compiles the real stylesheet and asserts the light theme's composed
 * --background-gradient (and the --day-*-rgb defaults) against skyTimeline's
 * mirrors. The unit tests in skyTimeline.test.ts pin the TS side only - this
 * is the other half, so a geometry/alpha tweak in _variables.scss can't
 * silently diverge from ambientSkyLayeredBackground (the styleguide preview)
 * or the accent keyframes.
 */

const SRC_DIR = resolve(__dirname, "..");

const compiledVariables = (): string =>
  compileString('@import "styles/variables";', {
    loadPaths: [SRC_DIR],
    quietDeps: true,
    silenceDeprecations: ["import"],
  }).css.replace(/\s+/g, " ");

// Normalize away formatting-only differences between sass output and the TS
// builder string (line breaks inside gradient parens become spaces).
const normalize = (css: string): string =>
  css.replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();

// Values are read up to the first `;`, which is fine for every var these
// tests ask for but would truncate one holding a data: URI (--night-stars,
// --day-veil): the gradients only ever reference those through var().
const varValues = (css: string, name: string): string[] => {
  const found = [...css.matchAll(new RegExp(`${name}:\\s*([^;]+);`, "g"))].map(
    (m) => m[1].trim(),
  );
  if (!found.length) throw new Error(`could not find ${name} in compiled CSS`);
  return found;
};

const firstVarValue = (css: string, name: string): string =>
  varValues(css, name)[0];

// The dark block redeclares after the light one, so its value is the second.
const darkVarValue = (css: string, name: string): string => {
  const values = varValues(css, name);
  if (values.length < 2) throw new Error(`${name} is not overridden in dark`);
  return values[1];
};

const channels = (hex: string): number[] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe("the SCSS day sky mirrors skyTimeline (compiled _variables.scss ↔ TS)", () => {
  const css = compiledVariables();
  const morningColors = ambientSkyColorsAt(9);
  const morningAccents = ambientSkyAccentsAt(9);

  it("defaults the accent rgb vars to the 9:00 morning keyframe", () => {
    // First occurrences are the light theme's (the dark block never redefines
    // these vars).
    expect(firstVarValue(css, "--day-zenith-rgb")).toBe(
      hexToRgbChannels(morningAccents.zenith),
    );
    expect(firstVarValue(css, "--day-horizon-glow-rgb")).toBe(
      hexToRgbChannels(morningAccents.horizonGlow),
    );
  });

  it("composes the light --background-gradient exactly as ambientSkyLayeredBackground does", () => {
    // First occurrence is the light theme's (declared before the
    // .minded-6622-dark override).
    const scssComposite = firstVarValue(css, "--background-gradient")
      // Resolve the var() references the stylesheet uses to the same literal
      // values the TS builder inlines, then the strings must match verbatim.
      .replace(
        /var\(--day-horizon-glow-rgb\)/g,
        hexToRgbChannels(morningAccents.horizonGlow),
      )
      .replace(
        /var\(--day-zenith-rgb\)/g,
        hexToRgbChannels(morningAccents.zenith),
      )
      .replace("var(--day-sky-base)", firstVarValue(css, "--day-sky-base"));

    expect(normalize(scssComposite)).toBe(
      normalize(ambientSkyLayeredBackground(morningColors, morningAccents)),
    );
  });

  it.each([
    "android/main/index.html",
    "ios/main/index.html",
    "pages/newtab/index.html",
    "pages/options/index.html",
    "pages/styleguide/dashboard.html",
    "shared/components/interaction/backgroundTransition/BackgroundTransition.scss",
  ])("loads %s onto the same eased morning sky", (file) => {
    const source = readFileSync(resolve(SRC_DIR, file), "utf8");
    expect(normalize(source)).toContain(ambientSkyGradient(morningColors));
  });

  it("bakes the native skies with the same anchors and easing", () => {
    const ts = readFileSync(resolve(SRC_DIR, "shared/skyTimeline.ts"), "utf8");
    const py = readFileSync(
      resolve(SRC_DIR, "../../android/tools/gen_loading_sky.py"),
      "utf8",
    );
    for (const name of [
      "AMBIENT_ANCHORS",
      "EASED_STOPS",
      "EASE_WINDOW",
      "EASE_TAPS",
    ]) {
      const value = ts.match(new RegExp(`const ${name} = ([^;]+);`))?.[1];
      expect(value).toBeDefined();
      expect(py).toContain(`\n${name} = ${value}\n`);
    }
  });
});

/**
 * The night sky's warm horizon is the sunset's afterglow, and it belongs to
 * the first hours of night only (nightAfterglowAt). Held all night it reads as
 * a permanent brown smudge under a cool sky. These pin the structure that
 * makes that true, so the warmth can't creep back into the resting sky.
 */
describe("the night sky's warmth is a fading layer, not a fixed colour", () => {
  const css = compiledVariables();

  it("defaults --night-afterglow to 0, so a sky with no JS behind it is deep night", () => {
    // The loading <style> blocks and the baked PNGs copy this gradient without
    // anything to set the var; deep night is the honest fallback for them.
    expect(firstVarValue(css, "--night-afterglow")).toBe("0");
  });

  it("fades every layer over the dark sky with the twilight, the warm ones as its afterglow", () => {
    const gradient = darkVarValue(css, "--background-gradient");
    const layers = [
      ...gradient.matchAll(/rgba\((\d+), \d+, (\d+), ([^)]+\))\)/g),
    ];
    expect(layers).toHaveLength(gradient.match(/rgba\(/g)!.length);
    const faded = layers.map(([, r, b, alpha]) => {
      const isWarm = Number(r) > Number(b);
      expect(alpha).toMatch(
        isWarm
          ? /^calc\([\d.]+ \* var\(--night-afterglow\)$/
          : /^calc\([\d.]+ \* var\(--night-twilight\)$/,
      );
      return isWarm;
    });
    expect(new Set(faded).size).toBe(2);
    expect(firstVarValue(css, "--night-twilight")).toBe("0");
  });

  it("has the same sky without its stars, for the pages to read", () => {
    const plain = (value: string) => value.replace(/\s+/g, " ");
    const sky = plain(darkVarValue(css, "--background-gradient"));
    expect(sky).toContain("var(--night-stars), ");
    expect(plain(firstVarValue(css, "--night-sky-starless"))).toBe(
      sky.replace("var(--night-stars), ", ""),
    );
  });

  it("paints the same blue hour before the app has loaded", () => {
    const blueHour = [
      ...darkVarValue(css, "--background-gradient").matchAll(
        /rgba\((\d+, \d+, \d+), calc\(([\d.]+) \* var\(--night-twilight\)\)\) (\d+)%/g,
      ),
    ].map(([, rgb, alpha, at]) => ({ rgb, alpha, at: Number(at) }));
    expect(blueHour).toHaveLength(4);
    const read = (path: string) =>
      readFileSync(resolve(process.cwd(), path), "utf8");
    for (const page of [
      "src/pages/newtab/index.html",
      "src/pages/options/index.html",
      "src/android/main/index.html",
      "src/ios/main/index.html",
    ]) {
      const html = read(page);
      for (const { rgb, alpha, at } of blueHour)
        expect(html).toContain(
          `rgba(${rgb}, calc(${alpha} * var(--night-twilight, 0))) ${at}%`,
        );
    }
    const generator = read("../android/tools/gen_loading_sky.py");
    for (const { rgb, alpha, at } of blueHour)
      expect(generator).toContain(
        `(${(at / 100).toFixed(2)}, (${rgb}), ${alpha}),`,
      );
  });

  it("keeps every stop of the base night gradient cool", () => {
    // The horizon stop is the one that held the old warmth, but the guard
    // covers the whole base gradient: re-warming any stop would put the smudge
    // back just as effectively, and past the rgba() check above.
    const stops = [
      firstVarValue(css, "--c-gradient-3"),
      ...(darkVarValue(css, "--background-gradient").match(/#[0-9a-f]{6}/gi) ??
        []),
    ];

    expect(stops.length).toBeGreaterThan(1);
    for (const stop of stops) {
      const [r, , b] = channels(stop);
      expect({ stop, isCool: b > r }).toEqual({ stop, isCool: true });
    }
  });
});

/**
 * The skies interpolate in OKLab through one slot, `var(--sky-interpolation,)`,
 * which only an engine that supports gradient colour spaces fills in. These pin
 * both halves: every sky gradient goes through the slot (so none silently stays
 * sRGB, or hard-codes `in oklab` and drops out entirely on an older WebView),
 * and the slot is only ever filled behind the @supports guard.
 */
describe("the skies interpolate in OKLab, with an exact sRGB fallback", () => {
  const css = compiledVariables();
  const SLOT = "var(--sky-interpolation,)";
  const GUARD =
    "@supports (background-image: linear-gradient(in oklab, red, blue))";

  const expectEveryGradientSlotted = (value: string) => {
    const gradients = value.match(/-gradient\(/g) ?? [];
    expect(gradients.length).toBeGreaterThan(0);
    expect(value.split(SLOT).length - 1).toBe(gradients.length);
    expect(value).not.toMatch(/in oklab/);
  };

  it("fills the slot only behind the gradient colour-space @supports guard", () => {
    const declarations = css.match(/--sky-interpolation:/g) ?? [];
    expect(declarations).toHaveLength(1);
    expect(css).toContain(
      `${GUARD} { #minded-6622 { --sky-interpolation: in oklab; } }`,
    );
  });

  it.each([
    ["light", firstVarValue],
    ["dark", darkVarValue],
  ] as const)("routes every %s sky gradient through the slot", (_, read) => {
    expectEveryGradientSlotted(read(css, "--background-gradient"));
    expectEveryGradientSlotted(read(css, "--background-sunset-gradient"));
  });

  it.each([
    "pages/newtab/index.html",
    "android/main/index.html",
    "pages/styleguide/dashboard.html",
  ])("gives the %s loading sky the same guarded slot", (page) => {
    const style = readFileSync(resolve(SRC_DIR, page), "utf8").match(
      /<style>([\s\S]*?)<\/style>/,
    )![1];
    expect(style.replace(/\s+/g, " ")).toContain(
      `${GUARD} { html { --sky-interpolation: in oklab; } }`,
    );
    const backgrounds = style.match(/background:[^;]+;/g) ?? [];
    expect(backgrounds).toHaveLength(2);
    backgrounds.forEach(expectEveryGradientSlotted);
  });
});
