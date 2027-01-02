import { readFileSync } from "fs";
import { resolve } from "path";
import { DEFAULT_SYNC_DATA } from "@src/dataInterface/syncData.const";
import type { SyncData, UserCfg } from "@src/dataInterface/syncData";

const readSource = (relativePath: string): string =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("settings composition", () => {
  it("renders both settings pages with defaults when hydration rejects", async () => {
    const { resolveSettingsSnapshot } = jest.requireActual<{
      resolveSettingsSnapshot: (
        readSyncData: () => Promise<SyncData>,
        platform: "web" | "android" | "ios",
      ) => Promise<{
        cfg: UserCfg;
        alternatives: unknown[];
        customQuestions: unknown[];
        interventionPause: unknown;
      }>;
    }>("@src/shared/components/settings/settingsHydration");

    await expect(
      resolveSettingsSnapshot(
        () => Promise.reject(new Error("storage unavailable")),
        "web",
      ),
    ).resolves.toEqual({
      cfg: DEFAULT_SYNC_DATA.cfg,
      alternatives: [],
      customQuestions: [],
      interventionPause: null,
    });

    const settingsPages = [
      readSource("src/pages/options/Options.tsx"),
      readSource(
        "src/android/components/settingsAndroid/SettingsAndroidRoute.tsx",
      ),
    ];

    for (const page of settingsPages) {
      expect(page).toMatch(
        /setSettings\(\s*await resolveSettingsSnapshot\(\s*getSyncData,\s*"(?:web|android)",?\s*\)\s*\)/,
      );
    }
  });

  it("hydrates shared settings once at each page boundary", () => {
    const webSettings = readSource("src/pages/options/Options.tsx");
    const androidSettings = readSource(
      "src/android/components/settingsAndroid/SettingsAndroidRoute.tsx",
    );

    expect(webSettings).toContain("getSyncData");
    expect(webSettings).toContain("initialSoundEnabled");
    expect(webSettings).toContain("initialGrace");
    expect(webSettings).toContain("initialSchedule");
    expect(webSettings).toContain("initialAlternatives");
    expect(webSettings).toContain("initialCustomQuestions");
    expect(webSettings).toContain("initialPause");

    expect(androidSettings).toContain("getSyncData");
    expect(androidSettings).toContain("initialSoundEnabled");
    expect(androidSettings).toContain("initialGrace");
    expect(androidSettings).toContain("initialSchedule");
    expect(androidSettings).toContain("initialAlternatives");
    expect(androidSettings).toContain("initialCustomQuestions");
    expect(androidSettings).toContain("initialPause");
    expect(androidSettings).toContain("initial.cfg");

    // One read per page: every section is fed from the same snapshot, so no
    // section may reach for storage again on its own.
    for (const page of [webSettings, androidSettings]) {
      expect(page.match(/getSyncData/g)).toHaveLength(2);
    }
  });

  it("uses sentence-case section headings", () => {
    const soundSettings = readSource(
      "src/shared/components/settings/SoundSettings.tsx",
    );
    const graceSettings = readSource(
      "src/shared/components/settings/SessionGraceSettings.tsx",
    );
    const focusSettings = readSource(
      "src/shared/components/settings/FocusSchedule.tsx",
    );
    const windDownSettings = readSource(
      "src/shared/components/settings/SleepWindDownSettings.tsx",
    );
    const alternativesSettings = readSource(
      "src/shared/components/settings/AlternativesSettings.tsx",
    );
    const customQuestionsSettings = readSource(
      "src/shared/components/settings/CustomQuestionsSettings.tsx",
    );

    expect(soundSettings).toContain("Completion sound");
    expect(graceSettings).toContain("Grace period");
    expect(focusSettings).toContain("Active hours");
    expect(windDownSettings).toContain("Sleep wind-down");
    // Both platform wordings - the heading echoes the question the user was
    // actually asked, rather than the code's word ("alternatives").
    expect(alternativesSettings).toContain("What to open instead");
    expect(alternativesSettings).toContain("Where to go instead");
    expect(customQuestionsSettings).toContain("Your own questions");
  });

  it("mounts the standalone page inside its own scroll host", () => {
    const page = readSource("src/pages/options/OptionsPage.tsx");
    const pageStyles = readSource("src/pages/options/Options.module.scss");

    // The coloured wrapper is fixed + overflow:hidden, and unlike the newtab
    // shell this page has no RouteCmp contentWrapper to scroll for it. Without
    // a scrollable host here, sections below the fold are clipped and
    // unreachable.
    expect(page).toContain("<main class={styles.scrollHost}>");
    expect(pageStyles).toMatch(
      /\.scrollHost\s*\{[\s\S]*height:\s*100%[\s\S]*overflow-y:\s*auto/,
    );
  });

  it("uses a quiet single-column composition for Web settings", () => {
    const pageStyles = readSource("src/pages/options/Options.module.scss");
    const websiteComponent = readSource(
      "src/pages/newtab/components/onboardingWeb/WebsiteList.tsx",
    );
    const websiteStyles = readSource(
      "src/pages/newtab/components/onboardingWeb/WebsiteList.module.scss",
    );

    expect(pageStyles).toMatch(/\.sections\s*\{[\s\S]*gap:\s*0/);

    expect(websiteComponent).toContain(
      "[styles.settingsLayout]: props.showSaveButton === false",
    );
    expect(websiteStyles).toMatch(
      /\.WebsiteListItems\s*\{[\s\S]*display:\s*grid[\s\S]*grid-template-columns/,
    );
    expect(websiteStyles).toMatch(
      /\.settingsLayout\s*\{[\s\S]*\.WebsiteListItems\s*\{[\s\S]*display:\s*flex[\s\S]*flex-direction:\s*column/,
    );
    // Rows are kept apart by spacing alone: no hairline is ruled above or below
    // every website, and none between the sections either.
    const settingsLayoutStyles = websiteStyles.slice(
      websiteStyles.indexOf(".settingsLayout"),
      websiteStyles.indexOf(".isError"),
    );
    expect(settingsLayoutStyles).toMatch(
      /\.WebsiteListItems\s*\{[^}]*gap:\s*var\(--space-xs\)/,
    );
    expect(settingsLayoutStyles).not.toMatch(/border(-top|-bottom)?\s*:\s*1px/);
    expect(pageStyles).not.toMatch(/border(-top|-bottom)?\s*:\s*1px/);
  });

  it("lays the settings out alike in the extension and on Android", () => {
    const settingStyles = readSource(
      "src/shared/components/settings/Setting.module.scss",
    );
    expect(settingStyles).toMatch(/\.page\s*\{[^}]*max-width:\s*680px/);
    expect(settingStyles).toMatch(/\.page\s*\{[^}]*text-align:\s*left/);
    expect(settingStyles).toMatch(
      /\.header\s*\{[^}]*justify-content:\s*space-between/,
    );

    for (const page of [
      "src/pages/options/Options.tsx",
      "src/android/components/settingsAndroid/SettingsAndroidRoute.tsx",
      "src/android/components/settingsAndroid/SettingsAppsAndroidRoute.tsx",
    ]) {
      expect(readSource(page)).toContain("${settingStyles.page}");
    }
  });

  it("lets a long page enter without sliding past", () => {
    // Scaled about its own middle, a list of a hundred apps moved 35px.
    expect(readSource("src/styles/mixins/_ani.scss")).toMatch(
      /@mixin standardPageTransitionIn\(\)\s*\{[\s\S]*transform-origin:\s*50% min\(50%, 50vh\)/,
    );
  });

  it("names every switch after its setting, with no On or Off beside it", () => {
    for (const name of [
      "FocusSchedule",
      "LittleSunGlintSettings",
      "MindfulnessBellSettings",
      "SessionGraceSettings",
      "SleepWindDownSettings",
      "SoundSettings",
    ]) {
      const source = readSource(`src/shared/components/settings/${name}.tsx`);
      const heading = source.match(/<h3 class="h3">([^<]+)<\/h3>/)?.[1];
      expect(heading).toBeTruthy();
      expect(source).toContain(`ariaLabel="${heading}"`);
      expect(source).not.toMatch(/"On"|"Off"/);
    }
  });
});
