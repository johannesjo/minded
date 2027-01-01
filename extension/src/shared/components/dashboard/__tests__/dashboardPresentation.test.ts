import { readFileSync } from "fs";
import { resolve } from "path";

const component = readFileSync(
  resolve(__dirname, "../DashboardGroups.tsx"),
  "utf8",
);
const styles = readFileSync(
  resolve(__dirname, "../DashboardGroups.module.scss"),
  "utf8",
);
const normalizedComponent = component.replace(/\s+/g, " ");

describe("collapsed dashboard presentation", () => {
  it("places passive energy and emotion greetings directly on the sky", () => {
    expect(component).toMatch(
      /PASSIVE_HERO_TYPES[\s\S]*DashboardGroupType\.EnergyLvl[\s\S]*DashboardGroupType\.EmotionLabeling/,
    );
    expect(component).toContain('["cardDashboard"]: !isSkyGreeting');
    expect(component).toContain("[styles.skyGreeting]: isSkyGreeting");
  });

  it("rests the user's reflections on the sky, with the fill only on hover or press", () => {
    // Look-back grid and single-card greeting alike: no resting card fill
    // (the single card has none on hover or press either - see below).
    expect(component).toContain("[styles.onSky]: !isSkyGreeting");
    const onSkyBlock = styles.match(/&\.onSky\s*\{([\s\S]*?)\n {2}\}/)?.[1];
    expect(onSkyBlock).toMatch(
      /^\s*background:\s*transparent;\s*box-shadow:\s*none;/,
    );
    // The cue stays at the quiet resting tone rather than the bright hover
    // step: under the pointer, and on press for touch (which has no hover).
    expect(onSkyBlock).toMatch(
      /&\.interactive:active\s*\{\s*background:\s*var\(--dashboard-card-bg\);/,
    );
    expect(onSkyBlock).toMatch(
      /@media \(hover: hover\)\s*\{\s*&\.interactive:hover\s*\{\s*background:\s*var\(--dashboard-card-bg\);/,
    );
  });

  it("keeps the single-card greeting on bare sky even under the pointer or a press", () => {
    // The greeting is the arrival view, not a tile: no fill in any state, in
    // day mode (where the fill reads as a white card) as much as at night.
    // Declared after `.onSky` so it wins the equal-specificity hover/press.
    expect(styles.indexOf("&.singleCard.interactive {")).toBeGreaterThan(
      styles.indexOf("&.onSky {"),
    );
    const rules = styles.slice(styles.indexOf("&.onSky {"));
    const singleBlock = rules.match(
      /&\.singleCard\.interactive\s*\{([\s\S]*?)\n {2}\}/,
    )?.[1];
    expect(singleBlock).toMatch(/&:active\s*\{\s*background:\s*transparent;/);
    expect(singleBlock).toMatch(
      /@media \(hover: hover\)\s*\{\s*&:hover\s*\{\s*background:\s*transparent;/,
    );
  });

  it("keeps the daily-questions offer on its card", () => {
    const banner = component.slice(
      component.indexOf("const renderDailyQuestionsBanner"),
      component.indexOf("const renderEmptySky"),
    );
    expect(banner).toContain('["cardDashboard"]: true');
    expect(banner).not.toContain("onSky");
  });

  it("greets with a card only when that card may greet right now - otherwise an empty sky", () => {
    // No filler card exists any more, so the hero slot can hold something that
    // must not greet (a stale recap). The view checks before showing it.
    expect(normalizedComponent).toContain(
      "return hero && isGreetingEligible(hero, new Date()) ? hero : undefined;",
    );
  });

  it("still offers 'look back' when nothing greets but cards exist", () => {
    expect(normalizedComponent).toContain("when={getHeldBackCount() > 0}");
    // A card already on its way into the greeting slot counts as being in it,
    // so the button can't flash in and out during a hand-off. The words hold no
    // card, so when they stand in for a greeting every card is held back.
    expect(normalizedComponent).toContain(
      "(getHeroGroup() || getPendingGreeting()?.hero ? 1 : 0)",
    );
  });

  describe("the empty sky (nothing of the user's to show yet)", () => {
    // What replaced the borrowed quote card: the space says what it is for and
    // where the way in is, rather than being filled with someone else's words.
    it("says what the space is for and names the sun as the way in", () => {
      // Present tense - it describes the room, it doesn't predict the user.
      expect(normalizedComponent).toContain(
        "This is where your reflections gather.",
      );
      // The companion word, not a hardcoded "sun": the disc below is the moon
      // after dark, and copy that names it must follow - reactively, since
      // these words can outlive the day/night threshold on screen.
      expect(normalizedComponent).toContain(
        "Tap the {getCompanionWord()} below whenever you’d like a pause.",
      );
      expect(component).toContain("createCompanionWord()");
    });

    it("speaks those words in the serif voice, directly on the sky - no card chrome", () => {
      expect(normalizedComponent).toContain("[styles.emptySky]: true,");
      expect(normalizedComponent).not.toMatch(
        /cardDashboard[^}]*emptySky|emptySky[^}]*cardDashboard/,
      );
      // The voice sits on the lines themselves, not the wrapper: the size
      // classes' inherited `text-wrap: pretty` would otherwise beat
      // displayVoice's `balance` on the elements actually holding the text.
      // Nested so it wins on specificity rather than on stylesheet order.
      expect(styles).toMatch(
        /\.emptySky \.emptySkyLine\s*\{[\s\S]*@include displayVoice;/,
      );
      expect(normalizedComponent).toContain(
        "class={`txtSlightlyBigger ${styles.emptySkyLine}`}",
      );
      expect(normalizedComponent).toContain(
        "class={`txtSmaller ${styles.emptySkyLine} ${styles.emptySkyWayIn}`}",
      );
    });

    it("eases in like the greeting it stands in for, never appearing outright", () => {
      expect(styles).toMatch(
        /\.emptySky\s*\{[\s\S]*@include standardPageTransitionIn\(\);/,
      );
    });

    // The greeting slot's one in-view change: the user answers their first
    // question through a native intervention and comes back, so the words have
    // to give way while being looked at. They fade first - an unmount the
    // instant the next state is set would cut them dead beside a card playing
    // its own 900ms entrance.
    it("fades out before handing the slot over - never a cut, on any path", () => {
      expect(styles).toMatch(
        /\.emptySky\s*\{[\s\S]*transition:\s*opacity var\(--dur-soft\)/,
      );
      expect(styles).toMatch(
        /&\.isBeingRemoved\s*\{[\s\S]*animation: none !important;[\s\S]*opacity: 0 !important;/,
      );
      expect(normalizedComponent).toContain(
        "[styles.isBeingRemoved]: getIsEmptySkyBeingRemoved(),",
      );
      // One decision path for every destination (a card, other words, or
      // nothing), so no branch can settle without the fade the others get.
      expect(normalizedComponent).toContain(
        "if (!areWordsVisible || next.mode === getEmptySkyMode()) { cancelHandOff(); settleGreeting(next); return; }",
      );
      expect(normalizedComponent).toMatch(
        /emptySkyHandOff = setTimeout\([\s\S]*emptySkyFadeMs\(\)\)/,
      );
    });

    // Regression: a hand-off left armed lands 480ms late and installs a
    // greeting built from data that has since changed - and because a shown
    // hero stops refresh from reconsidering, that phantom card stays for good
    // while the real cards sit behind a "look back" it has just hidden.
    it("drops a hand-off still waiting behind a fade when a newer decision arrives", () => {
      expect(normalizedComponent).toContain(
        "const cancelHandOff = () => { window.clearTimeout(emptySkyHandOff); setPendingGreeting(undefined); setIsEmptySkyBeingRemoved(false); };",
      );
      // ...but a fade already heading for this same state keeps its clock,
      // instead of being restarted by every refresh that arrives mid-fade.
      expect(normalizedComponent).toContain(
        "if (getPendingGreeting()?.mode === next.mode) { setPendingGreeting(next); return; }",
      );
    });

    it("swaps instantly under reduced motion instead of waiting out a fade nobody sees", () => {
      expect(normalizedComponent).toMatch(
        /emptySkyFadeMs = \(\): number => window\.matchMedia\?\.\("\(prefers-reduced-motion: reduce\)"\)\.matches \? 0 : EMPTY_SKY_FADE_MS/,
      );
    });

    it("says only the way in when cards exist but none of them may greet", () => {
      // Claiming the room is empty to someone who has entries would be untrue,
      // so the first line is gated on the genuinely-empty mode.
      expect(normalizedComponent).toContain(
        '{ mode: groups.length ? "wayIn" : "full", hero: undefined }',
      );
      expect(normalizedComponent).toContain(
        '<Show when={getEmptySkyMode() === "full"}>',
      );
      // Standing alone it is no longer a quieter second line.
      expect(styles).toMatch(
        /\.emptySkyWayIn\s*\{[\s\S]*&:only-child\s*\{[\s\S]*opacity: 1;/,
      );
    });

    it("holds the words back until the first data read, so they can't flash", () => {
      // A controlled signal, not a live derivation: an empty group list before
      // the first read means "not loaded yet", not "nothing to show".
      expect(normalizedComponent).toContain(
        '<Show when={getEmptySkyMode() !== "none"}>',
      );
      expect(normalizedComponent).toContain(
        'const [getEmptySkyMode, setEmptySkyMode] = createSignal<EmptySkyMode>("none");',
      );
    });

    it("gives the /lookBack grid the same words rather than a blank page", () => {
      expect(normalizedComponent).toContain(
        'when={getDashboardGroups().length || getEmptySkyMode() === "none"}',
      );
      expect(normalizedComponent).toContain(
        "fallback={<div class={styles.collapsed}>{renderEmptySky()}</div>}",
      );
    });
  });

  it("keeps a sole energy or emotion greeting navigable", () => {
    expect(normalizedComponent).toContain(
      "const isInteractive = createDashboardCardInteractivity({",
    );
    expect(normalizedComponent).toContain(
      "getGroupCount: () => getDashboardGroups().length,",
    );
  });

  it("keeps a distinct, uncarded hero-greeting layout", () => {
    expect(styles).toContain(".skyGreeting");
  });

  it("leads the daily card with a practice the message alone carries - no confirm button", () => {
    // The questions ask you to type, and a day with no spare minute just
    // dismisses them. The card's first offer is therefore the ten-second door:
    // one present-moment practice, done where you stand. The message IS the
    // whole practice - nothing is stored or counted either way, so a "done"
    // button only added chrome and asked the user to report to the app.
    expect(normalizedComponent).toContain("{getQuickPauseOffer().cue}");
    expect(normalizedComponent).not.toContain("takeQuickPause");
    expect(normalizedComponent).not.toContain("cardDailyQuestionsDone");
    // No boxed button anywhere on the card: the one remaining action is
    // `plain`, so the spoken line stays the loudest thing on the card.
    expect(normalizedComponent).not.toMatch(/<Btn voice/);
  });

  it("names the moment the card belongs to, in the serif voice", () => {
    // Without this line the card is a random cue with an unexplained "a few
    // questions" beneath it; with it both read as doors into the same moment.
    // It must follow the same locked mode signal as everything else on the
    // card, never a fresh clock read.
    expect(normalizedComponent).toMatch(
      /<div class=\{`txtSmaller \$\{styles\.cardDailyQuestionsMoment\}`\}>\s*\{getDailyQuestionsBannerMode\(\) === "Morning"\s*\?\s*"to begin your day"\s*:\s*"to close your day"\}/,
    );
    expect(styles).toMatch(
      /\.cardDailyQuestionsMoment\s*\{[^}]*@include displayVoice;/,
    );
  });

  it("keeps the questions one quiet tap away, with nothing to decline", () => {
    // The one alternative is `plain` (unboxed) - the card carries no boxed
    // button at all, so the practice above stays the focus and this reads as a
    // footnote beneath it.
    expect(normalizedComponent).toMatch(
      /<Btn plain onClick=\{\(\) => navigate\("\/dailyQuestions"\)\}>\s*a few questions\s*<\/Btn>/,
    );
    // Exactly one door off this card: the card asks for nothing, so there is
    // nothing to decline, and an exit made a standing invitation read as a task
    // to clear. It goes quiet on its own at the window boundary instead.
    // Counted rather than matched on a label, so re-adding an exit under any
    // wording ("later", "skip") still fails.
    const banner = normalizedComponent.slice(
      normalizedComponent.indexOf("const renderDailyQuestionsBanner"),
      normalizedComponent.indexOf("const renderEmptySky"),
    );
    expect(banner.match(/<Btn/g)).toHaveLength(1);
    // And nothing on the card may quietly spend the window's invitation - the
    // guard that survives any relabelling or renaming of a re-added exit.
    expect(normalizedComponent).not.toContain("setDailyQuestionsDoneForToday");
  });

  it("finishes every quick pause on the card - no offer navigates away", () => {
    // The pool holds only printed one-tap practices; the guided breath's
    // doorway (/quickBreath) was cut because it broke the card's promise of
    // completing where you stand. If an off-card offer returns, it needs a
    // deliberate decision, not a leftover branch.
    expect(normalizedComponent).not.toContain("/quickBreath");
  });

  it("derives the quick pause from the same clock read as the card's mode", () => {
    // Reading the clock a second time at render is how the card once showed
    // morning wording at night; the line must describe the same moment.
    expect(normalizedComponent).toContain(
      "setQuickPauseOffer(getQuickPause(now, mode, getSkyCueNow));",
    );
  });

  it("speaks the card's invitation in the serif voice on the prompt, not a button", () => {
    // The prompt is the app speaking gently, so it carries the Newsreader voice
    // (layered onto the size class), matching the "Stay a while?" grounding card.
    expect(normalizedComponent).toMatch(
      /<div class=\{`txtSlightlyBigger \$\{styles\.cardDailyQuestionsPrompt\}`\}>/,
    );
    expect(styles).toMatch(
      /\.cardDailyQuestionsPrompt\s*\{[\s\S]*@include displayVoice;/,
    );
  });

  it("keeps the quiet paths on one wrappable row instead of a stack of boxes", () => {
    // Unboxed and a size smaller, the pair fits side by side on even the
    // narrowest phones; `wrap` is the safety net if a translation ever grows
    // past that, so nothing can clip.
    expect(styles).toMatch(
      /\.cardDailyQuestionsBtns\s*\{[^}]*display: flex;[^}]*flex-wrap: wrap;[^}]*justify-content: center;/,
    );
    expect(styles).toMatch(
      /\.cardDailyQuestionsBtns\s*\{[\s\S]*?font-size: var\(--fz-s\);/,
    );
  });

  it("names the history route 'look back' without an expansion chevron", () => {
    expect(normalizedComponent).toMatch(
      /<Btn plain class=\{styles\.revealBtn\} onClick=\{revealAll\}>\s*look back\s*<\/Btn>/,
    );
    expect(component).not.toContain("revealChevron");
    expect(styles).not.toContain(".revealChevron");
  });

  it("centres short look-back collections while long histories keep scrolling from the top", () => {
    expect(component).toContain(
      "[styles.shortCollection]: getDashboardGroups().length <= 4",
    );
    expect(styles).toMatch(
      /&\.shortCollection\s*\{[\s\S]*align-content:\s*safe center;/,
    );
    expect(styles).toMatch(
      /&\.shortCollection\s*\{[\s\S]*display:\s*flex;[\s\S]*justify-content:\s*center;/,
    );
    expect(styles).toMatch(
      /@media \(min-width: \$bpDashboardPhone2Col\)[\s\S]*flex-basis:\s*calc\(50% - 8px\);/,
    );
    expect(styles).toMatch(
      /@media \(min-width: \$bpDashboardMoreThan2Col\)[\s\S]*flex-basis:\s*calc\(33\.333% - 16px\);/,
    );
  });

  it("centres incomplete rows in longer look-back collections", () => {
    expect(styles).toMatch(
      /\.box:last-child:nth-child\(odd\)\s*\{[\s\S]*grid-column:\s*2\s*\/\s*span 2;/,
    );
    expect(styles).toMatch(
      /\.box:nth-last-child\(1\):nth-child\(3n \+ 1\)\s*\{[\s\S]*grid-column:\s*3\s*\/\s*span 2;/,
    );
    expect(styles).toMatch(
      /\.box:nth-last-child\(2\):nth-child\(3n \+ 1\)\s*\{[\s\S]*grid-column:\s*2\s*\/\s*span 2;/,
    );
    expect(styles).toMatch(
      /\.box:nth-last-child\(1\):nth-child\(3n \+ 2\)\s*\{[\s\S]*grid-column:\s*4\s*\/\s*span 2;/,
    );
  });
});
