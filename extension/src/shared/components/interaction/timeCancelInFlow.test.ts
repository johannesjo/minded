import { compileString } from "sass";
import { readFileSync } from "fs";
import { resolve } from "path";

// Regression guard for the choice buttons being silently un-tappable.
//
// The time selection's "cancel" used to be a full-width band pinned to the
// bottom. It floated over - and stole taps from - the lower options whenever
// the window was low (landscape, short browser windows, Android nav-bar
// insets). The way back is now the small arrow in the corner, as on every page,
// and the sun's own slot lies between it and the options.

const SRC_DIR = resolve(__dirname, "../../../");

const compileInteractionCss = (): string =>
  compileString(
    [
      "@import 'styles/mixins/allTypo';",
      "@import 'shared/components/interaction/InteractionCommon';",
      "@import 'shared/components/interaction/timeSelection/TimeSelection';",
    ].join("\n"),
    {
      loadPaths: [SRC_DIR],
      quietDeps: true,
      silenceDeprecations: ["import", "mixed-decls"],
    },
  ).css;

describe("time choice layout", () => {
  const css = compileInteractionCss();
  const norm = css.replace(/\s+/g, " ");
  const interactionSource = readFileSync(
    resolve(SRC_DIR, "shared/components/interaction/InteractionCommon.tsx"),
    "utf8",
  );

  it("keeps the way back a corner arrow, never a band across the options", () => {
    const arrow = norm.match(
      /(?:^|[}\s])\.back-button-wrapper \{([^}]*)\}/,
    )?.[1];
    expect(arrow).toMatch(/position: fixed/);
    expect(arrow).toMatch(/bottom:/);
    expect(arrow).toMatch(/left:/);
    expect(arrow).not.toMatch(/right:|inset:|width:/);
  });

  it("holds the sun's own place free beneath the choices", () => {
    // `.sun-container`'s gap, and the disc at its three sizes: the sun that was
    // just tapped stays where it is.
    expect(norm).toMatch(/\.sun-container \{[^}]*margin-top: 40px/);
    expect(norm).toMatch(
      /\.resting-sun-spacer \{[^}]*flex: none;[^}]*height: 120px;[^}]*margin-top: 40px/,
    );
    expect(norm).toMatch(/1023px\) \{ \.resting-sun-spacer \{ height: 100px/);
    expect(norm).toMatch(/599px\) \{ \.resting-sun-spacer \{ height: 80px/);
  });

  it("lays the durations in two rows where the window is low", () => {
    expect(norm).toMatch(
      /@media \(max-height: 450px\) \{ \.time-selection-words \.time-options-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/,
    );
  });

  it("remeasures the resting sun after native safe-area changes", () => {
    const handler = interactionSource.match(
      /const (\w+) = \(\) => measureRestingSunAnchor\(\);/,
    )?.[1];
    expect(handler).toBeDefined();
    expect(interactionSource).toContain(
      `window.addEventListener("androidSafeAreaChanged", ${handler});`,
    );
    expect(interactionSource).toContain(
      `window.removeEventListener("androidSafeAreaChanged", ${handler});`,
    );
  });
});
