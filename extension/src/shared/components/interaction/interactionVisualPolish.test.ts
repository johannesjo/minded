import { readFileSync } from "fs";
import { resolve } from "path";
import { compile } from "sass";

const readSource = (relativePath: string): string =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

const ruleBody = (scss: string, selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = scss.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`));
  if (!match) throw new Error(`could not find ${selector}`);
  return match[1];
};

describe("interaction visual polish", () => {
  // Each pause once had its own gaps, and the sun stood somewhere else in every
  // one of them.
  it("keeps the sun in one place by giving every pause the same air", () => {
    const mode = (path: string): string =>
      readSource(`src/shared/components/interaction/${path}`);
    expect(
      ruleBody(readSource("src/styles/mixins/util.scss"), "@mixin pauseAir()"),
    ).toMatch(/min-height:\s*min\(320px, 38vh\)/);
    // The pause itself, and the choice that follows it.
    for (const [sheet, words] of [
      [
        "InteractionCommon.scss",
        "\n.interaction-content:not(.sun-instructions-overlay)",
      ],
      ["timeSelection/TimeSelection.scss", "\n.time-selection-words"],
    ]) {
      expect(ruleBody(mode(sheet), words)).toContain("@include pauseAir;");
    }
    for (const own of [
      "urgeSurfing/UrgeSurfing.scss",
      "bell/Bell.scss",
      "notice/Notice.scss",
      "breathPause/BreathInteraction.scss",
    ]) {
      expect(mode(own)).not.toMatch(/min-height:\s*320px|interaction-heading/);
    }
    for (const prompt of [
      "notice/NoticeInteraction.tsx",
      "screenOff/ScreenOffInteraction.tsx",
      "urgeSurfing/UrgeSurfing.tsx",
      "bell/BellInteraction.tsx",
      "fingerRest/FingerRestInteraction.tsx",
      "breathPause/BreathInteraction.tsx",
      "patternInsight/PatternInsightInteraction.tsx",
      "skipCheckIn/SkipCheckInInteraction.tsx",
      "alternatives/ShowAlternative.tsx",
      "alternatives/SetAlternative.tsx",
      "timeSelection/TimeSelection.tsx",
      "redirect/PostSunChoice.tsx",
      "appUsageOrBrowsingBehavior/AppUsageOrBrowsingBehavior.tsx",
    ]) {
      expect(mode(prompt)).toContain("txtBig interaction-heading");
    }
  });

  // It hung in the middle of the sky: the box around the words is transformed,
  // so even `fixed` is measured from it - and only it, without motion.
  it("keeps the way back out of a guided practice at the bottom of the screen", () => {
    const wholeScreen = ruleBody(
      readSource("src/styles/mixins/util.scss"),
      "@mixin pauseWholeScreen()",
    );
    expect(wholeScreen).toContain("inset: calc(50% - 50dvh) calc(50% - 50vw);");
    expect(wholeScreen).toMatch(
      /\.back-button-wrapper \{\s*position: absolute;/,
    );
    for (const [sheet, state] of [
      ["breathPause/BreathInteraction.scss", "is-breathing"],
      ["urgeSurfing/UrgeSurfing.scss", "is-surf"],
    ]) {
      expect(readSource(`src/shared/components/interaction/${sheet}`)).toMatch(
        new RegExp(`&\\.${state} \\{\\s*@include pauseWholeScreen;`),
      );
    }
  });

  // Three choices under two lines pushed the sun down by half of what they
  // needed: now they take it from the sky above.
  it("lets longer words grow upward, away from the sun", () => {
    const air = ruleBody(
      readSource("src/styles/mixins/util.scss"),
      "@mixin pauseAir()",
    );
    expect(air).toMatch(
      /@media \(min-height: 740px\) \{\s*height: min\(320px, 38vh\);\s*justify-content: flex-end;/,
    );
  });

  // THE HALO RULE: these stand on our own sky, where amber is a brown smudge.
  it("answers a resting finger and a struck bell with white light", () => {
    for (const sheet of ["fingerRest/FingerRest.scss", "bell/Bell.scss"]) {
      const styles = readSource(`src/shared/components/interaction/${sheet}`);
      const colours = [...styles.matchAll(/--(?:light|ring)-rgb: ([\d, ]+);/g)];
      expect(styles).not.toMatch(/little-sun/);
      expect(new Set(colours.map(([, rgb]) => rgb))).toEqual(
        new Set(["255, 255, 255", "200, 220, 255"]),
      );
    }
  });

  it("sends the bell's ring out once, from the sun's own rim", () => {
    const styles = readSource(
      "src/shared/components/interaction/bell/Bell.scss",
    );
    const scales = [...styles.matchAll(/transform: scale\(([\d.]+)\)/g)].map(
      ([, scale]) => Number(scale),
    );
    // Four suns across with its front at 86%: the front meets the rim at 0.29.
    const [still, from, to] = scales;
    expect(from * 4 * 0.86).toBeCloseTo(1, 1);
    expect(to).toBeGreaterThan(from);
    expect(still).toBeGreaterThan(from);
    expect(styles).not.toMatch(/infinite|alternate/);
    // The rise meant for words would start it beside the sun instead.
    expect(
      readSource("src/shared/components/interaction/InteractionCommon.scss"),
    ).toMatch(/:not\(\s*\.bell-ring-holder\s*\)/);
  });

  it("lets several answers stand in the sky as plain words", () => {
    for (const path of [
      "screenOff/ScreenOffInteraction.tsx",
      "patternInsight/PatternInsightInteraction.tsx",
      "skipCheckIn/SkipCheckInInteraction.tsx",
      "alternatives/ShowAlternative.tsx",
    ]) {
      const source = readSource(`src/shared/components/interaction/${path}`);
      expect(source).toMatch(/class="interaction-choices/);
      expect(source).not.toMatch(/<Btn(?!\s+plain)[\s>]/);
    }
  });

  // A field that is still hidden takes no focus, and no keyboard opens.
  it("has the answer's field there at once, easing in only its opacity", () => {
    const styles = readSource(
      "src/shared/components/interaction/Question.scss",
    );
    const shown =
      /\.question-input-container \{[\s\S]*?&\.show \{([\s\S]*?)\n {2}\}/.exec(
        styles,
      )?.[1];
    expect(shown).toContain("visibility: visible;");
    expect(shown).toMatch(/transition:[^;]*opacity/);
    expect(shown).not.toMatch(/transition:[^;]*visibility/);
  });

  it("puts the answers side by side where there is width but no height", () => {
    const styles = readSource(
      "src/shared/components/interaction/InteractionCommon.scss",
    );
    const low = styles.slice(
      styles.indexOf("@media (max-height: $bpLow) and (min-width: 600px)"),
    );
    expect(low).toMatch(
      /^@media[\s\S]*?\.interaction-heading,[\s\S]*?max-width: none;[\s\S]*?\.interaction-choices \{[^}]*grid-auto-flow: column;/,
    );
  });

  it("lets quotation marks frame a reason without synthesized italics", () => {
    const styles = readSource(
      "src/shared/components/interaction/InteractionCommon.scss",
    );

    expect(styles).not.toMatch(
      /\.interaction-quote\s*\{[\s\S]*?font-style:\s*italic/,
    );
  });

  it("uses the gentle duration for central interaction opacity changes", () => {
    const styles = readSource(
      "src/shared/components/interaction/InteractionCommon.scss",
    );
    const component = readSource(
      "src/shared/components/interaction/InteractionCommon.tsx",
    );

    expect(
      styles.match(
        /transition:\s*opacity var\(--dur-gentle\) var\(--ease-out\)/g,
      ),
    ).toHaveLength(6);
    expect(styles).not.toContain("--screen-transition-ms");
    expect(styles).not.toMatch(/transition:\s*opacity (?:1s|900ms)/);
    expect(component).not.toContain('"--screen-transition-ms"');
    expect(component).toContain(
      'transition: "opacity var(--dur-gentle) var(--ease-out)",',
    );
    expect(component).toContain("const reduceMotion = prefersReducedMotion();");
    expect(component).toMatch(
      /const SCREEN_TRANSITION_MS = reduceMotion\s*\? 0\s*:\s*ANIMATION_TIMING\.fadeOut\.standard/,
    );
    expect(component).toContain("reduceMotion ? 0 : 400");
    expect(component).toMatch(
      /const runFadeAnimation[\s\S]*?if \(reduceMotion \|\| duration <= 0\) \{[\s\S]*?onComplete\(\);[\s\S]*?return;/,
    );
  });

  it("clears our words before the page beneath shows through", () => {
    const sky = readSource("src/styles/componentsShared/coloured-wrapper.scss");
    const grain = readSource(
      "src/shared/components/interaction/backgroundTransition/BackgroundTransition.scss",
    );
    // Sky and grain leave on one beat, or the tail of the fade shows bands.
    const beat = "transition: opacity var(--dur-gentle) var(--ease-sky-turn);";
    const departing = sky.slice(
      sky.indexOf("&.is-departing {"),
      sky.indexOf("&.is-arriving {"),
    );
    expect(departing).toContain(beat);
    expect(grain.slice(grain.indexOf(".is-departing"))).toContain(beat);
    expect(departing).toMatch(
      /\.post-sun-screen \{\s*transition-duration: var\(--dur-quick\);/,
    );
    // The glide measures the layout, which starts every fade begun so far.
    const component = readSource(
      "src/shared/components/interaction/InteractionCommon.tsx",
    );
    expect(component.indexOf('classList.add("is-departing")')).toBeLessThan(
      component.indexOf('setSunPhase("departing")'),
    );
  });

  it("brings the grain in with the arriving sky, at its own strength", () => {
    const sky = readSource("src/styles/componentsShared/coloured-wrapper.scss");
    expect(sky.slice(sky.indexOf("&.is-arriving {"))).toMatch(
      /&::after,\s*\.background-transition\.background-default,\s*\.background-transition-grain \{\s*animation: minded6622fadeInToRest /,
    );
    expect(readSource("src/styles/misc/_sharedAnis.scss")).toMatch(
      /@keyframes minded6622fadeInToRest \{\s*from \{\s*opacity: 0;\s*\}\s*\}/,
    );
  });

  it("clears the pause's words before the home page's come back", () => {
    const dir = "src/shared/components/dashboard/interactionOverlay/";
    const quick = readSource("src/styles/_variables.scss").match(
      /--dur-quick: (\d+)ms/,
    )?.[1];

    expect(readSource(`${dir}InteractionOverlay.module.scss`)).toMatch(
      /\.isGoingBack[^{]*wrapper-box[^{]*\{\s*opacity: 0;\s*transition: opacity var\(--dur-quick\)/,
    );
    expect(readSource(`${dir}InteractionOverlay.tsx`)).toContain(
      `WORDS_OUT_MS = ${quick};`,
    );
  });

  it("uses the shared entrance fade without important animation overrides", () => {
    const relativePath =
      "src/shared/components/dashboard/interactionOverlay/InteractionOverlay.module.scss";
    const styles = readSource(relativePath);
    const css = compile(resolve(process.cwd(), relativePath), {
      loadPaths: [resolve(process.cwd(), "src")],
      quietDeps: true,
      silenceDeprecations: ["import", "mixed-decls"],
    }).css.replace(/\s+/g, " ");

    expect(styles).toContain("@include standardPageTransitionIn();");
    expect(styles).not.toMatch(/animation(?:-name)?:\s*[^;]*!important/);
    expect(css).toMatch(
      /\.interactionOverlay\s*\{[^}]*animation:\s*minded6622fadeInScale var\(--ease-out\) 320ms/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.interactionOverlay\s*\{\s*animation:\s*none/,
    );
    expect(css).toMatch(
      /\.interactionOverlay\.instant\s*\{\s*animation:\s*none/,
    );
  });
});
