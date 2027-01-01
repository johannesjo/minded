import { createSignal, JSX, onMount } from "solid-js";
import {
  getSyncData,
  updateUserCfg,
} from "@src/dataInterface/commonSyncDataInterface";
import { SessionGraceCfg } from "@src/dataInterface/syncData";
import { DEFAULT_GRACE_MINUTES } from "@src/util/sessionGrace";
import { Toggle } from "@src/shared/components/ui/Toggle";
import { MinutesChoice } from "./MinutesChoice";
import styles from "./SessionGraceSettings.module.scss";

const GRACE_MINUTES_OPTIONS = [1, 5, 10, 15, 30];

export const SessionGraceSettings = (
  props: { initialGrace?: SessionGraceCfg } = {},
): JSX.Element => {
  const hasInitialValue = "initialGrace" in props;
  const [getGrace, setGrace] = createSignal<SessionGraceCfg | undefined>(
    props.initialGrace,
  );

  onMount(async () => {
    if (hasInitialValue) return;

    const syncData = await getSyncData();
    setGrace(syncData.cfg.sessionGrace);
  });

  const isEnabled = () => getGrace()?.enabled === true;

  const minutes = () => getGrace()?.minutes ?? DEFAULT_GRACE_MINUTES;

  const save = async (next: SessionGraceCfg) => {
    setGrace(next);
    await updateUserCfg({ sessionGrace: next });
  };

  const toggleEnabled = async () => {
    await save({ enabled: !isEnabled(), minutes: minutes() });
  };

  const setMinutes = async (newMinutes: number) => {
    await save({ enabled: true, minutes: newMinutes });
  };

  return (
    <div class={styles.SessionGraceSettings}>
      <div class={styles.header}>
        <h3 class="h3" style={{ margin: 0 }}>
          Grace period
        </h3>
        <Toggle
          checked={isEnabled()}
          onChange={toggleEnabled}
          label={isEnabled() ? "On" : "Off"}
        />
      </div>

      <p class={styles.description}>
        {isEnabled()
          ? "Each visit starts with just the little sun. Stay longer and the pause comes, at the next natural break."
          : "The pause meets every visit right away."}
      </p>

      <MinutesChoice
        label="Minutes per visit"
        isShown={isEnabled()}
        options={GRACE_MINUTES_OPTIONS}
        value={minutes()}
        onChoose={(value) => void setMinutes(value)}
      />
    </div>
  );
};
