import { createSignal, For, JSX, onMount } from "solid-js";
import {
  getSyncData,
  updateUserCfg,
} from "@src/dataInterface/commonSyncDataInterface";
import { SessionGraceCfg } from "@src/dataInterface/syncData";
import Btn from "@src/shared/components/ui/Btn";
import { companionWord } from "@src/shared/addWrapperClasses";
import { DEFAULT_GRACE_MINUTES } from "@src/util/sessionGrace";
import { getPauseTiming, getReadyCopy } from "./readyCopy";
// @ts-ignore
import styles from "./PauseTimingChoice.module.scss";

/**
 * Setup's last word on the chosen apps: what will happen there, and whether the
 * pause comes at opening or after a while. It is the grace period from the
 * settings, asked here because someone who expects the pause and meets only the
 * little sun takes the app for broken.
 */
export const PauseTimingChoice = (): JSX.Element => {
  const [getTiming, setTiming] = createSignal<SessionGraceCfg>({
    enabled: true,
    minutes: DEFAULT_GRACE_MINUTES,
  });

  onMount(async () => {
    const syncData = await getSyncData();
    setTiming(getPauseTiming(syncData.cfg.sessionGrace));
  });

  const choose = async (enabled: boolean) => {
    const sessionGrace = { ...getTiming(), enabled };
    setTiming(sessionGrace);
    await updateUserCfg({ sessionGrace });
  };

  const getMinutes = (enabled: boolean) => (enabled ? getTiming().minutes : 0);

  return (
    <>
      {/* Both texts share one grid cell: they cross-fade, and the taller one
          holds the height, so the sun above never loses its measured rest. */}
      <div class={styles.copy}>
        <For each={[false, true]}>
          {(enabled) => (
            <p
              classList={{ [styles.isShown]: getTiming().enabled === enabled }}
              aria-hidden={getTiming().enabled === enabled ? undefined : "true"}
            >
              {getReadyCopy(companionWord(), getMinutes(enabled))}
            </p>
          )}
        </For>
      </div>
      <div class={styles.choices} role="group" aria-label="When to pause">
        <For each={[false, true]}>
          {(enabled) => (
            <Btn
              variant="toggle"
              plain
              selected={getTiming().enabled === enabled}
              aria-pressed={getTiming().enabled === enabled}
              onClick={() => choose(enabled)}
            >
              {enabled ? `after ${getTiming().minutes} min` : "right away"}
            </Btn>
          )}
        </For>
      </div>
    </>
  );
};
