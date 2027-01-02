import { createSignal, onMount, Show } from "solid-js";
import { getSyncData } from "@src/dataInterface/commonSyncDataInterface";
import { ChosenAppsSettings } from "./ChosenAppsSettings";
import { AlternativesSettings } from "@src/shared/components/settings/AlternativesSettings";
import { CustomQuestionsSettings } from "@src/shared/components/settings/CustomQuestionsSettings";
import { SessionGraceSettings } from "@src/shared/components/settings/SessionGraceSettings";
import { LittleSunGlintSettings } from "@src/shared/components/settings/LittleSunGlintSettings";
import { InterventionPauseSettings } from "@src/shared/components/settings/InterventionPauseSettings";
import { SoundSettings } from "@src/shared/components/settings/SoundSettings";
import { FocusSchedule } from "@src/shared/components/settings/FocusSchedule";
import { SleepWindDownSettings } from "@src/shared/components/settings/SleepWindDownSettings";
import { MindfulnessBellSettings } from "@src/shared/components/settings/MindfulnessBellSettings";
import { JournalBackupSettings } from "@src/shared/components/settings/JournalBackupSettings";
import {
  resolveSettingsSnapshot,
  type SettingsSnapshot,
} from "@src/shared/components/settings/settingsHydration";
import settingStyles from "@src/shared/components/settings/Setting.module.scss";
import styles from "./SettingsAndroidRoute.module.scss";

export const SettingsAndroidRoute = () => {
  const [settings, setSettings] = createSignal<SettingsSnapshot>();

  onMount(async () => {
    setSettings(await resolveSettingsSnapshot(getSyncData, "android"));
  });

  return (
    <div
      class={`pageTransitionIn pageWrapper ${settingStyles.page} ${styles.SettingsAndroidRoute}`}
    >
      <h2 class="h2">Settings</h2>

      <Show when={settings()} keyed>
        {(initial) => (
          <div class={styles.sections}>
            {/* Only while a week chosen from the skip check-in stands - the
                one place to see it and to end it early. */}
            <Show when={initial.interventionPause} keyed>
              {(pause) => <InterventionPauseSettings initialPause={pause} />}
            </Show>

            <ChosenAppsSettings
              initialBlockedApps={initial.cfg.blockedApps ?? []}
            />

            <AlternativesSettings initialAlternatives={initial.alternatives} />

            <CustomQuestionsSettings
              initialCustomQuestions={initial.customQuestions}
              initialIsOnlyOwnQuestions={initial.cfg.isOnlyOwnQuestions}
            />

            <SoundSettings
              initialSoundEnabled={initial.cfg.soundEnabled ?? true}
            />

            <SessionGraceSettings initialGrace={initial.cfg.sessionGrace} />

            <LittleSunGlintSettings
              initialMinutes={initial.cfg.littleSunGlintMinutes}
            />

            <FocusSchedule initialSchedule={initial.cfg.focusSchedule} />

            <SleepWindDownSettings
              autoSave={true}
              initialCfg={initial.cfg.sleepWindDown}
            />

            <MindfulnessBellSettings
              initialEnabled={initial.cfg.mindfulnessBell ?? false}
              initialPerDay={initial.cfg.mindfulnessBellPerDay}
            />

            <JournalBackupSettings />
          </div>
        )}
      </Show>

      {/* No in-page Back button: the bottom bar's arrow is the one way back,
          same as every other sub-page. */}
    </div>
  );
};
