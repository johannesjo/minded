import { SettingsAndroid } from "./SettingsAndroid";
import { companionWord } from "@src/shared/addWrapperClasses";
import settingStyles from "@src/shared/components/settings/Setting.module.scss";
import styles from "./SettingsAndroidRoute.module.scss";

/**
 * The full app picker, one level under settings: the page's "Apps" with every
 * app in it. Every tap saves; the bottom bar's arrow (and Android's hardware
 * back) return to /settings.
 */
export const SettingsAppsAndroidRoute = () => (
  <div
    class={`pageTransitionIn pageWrapper ${settingStyles.page} ${styles.SettingsAndroidRoute}`}
  >
    <h2 class="h2">Apps</h2>
    <p class={settingStyles.description}>
      Where the {companionWord()} meets you.
    </p>
    <SettingsAndroid autoSave={true} />
  </div>
);
