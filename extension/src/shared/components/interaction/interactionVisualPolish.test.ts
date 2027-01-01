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
