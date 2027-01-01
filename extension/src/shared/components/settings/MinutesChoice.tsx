import { createUniqueId, For, JSX } from "solid-js";
import Btn from "@src/shared/components/ui/Btn";
import { Reveal } from "@src/shared/components/ui/Reveal";
import styles from "./SessionGraceSettings.module.scss";

/** One row of minutes to pick from, there while the setting above it is on. */
export const MinutesChoice = (props: {
  label: string;
  isShown: boolean;
  options: readonly number[];
  value: number;
  onChoose: (minutes: number) => void;
}): JSX.Element => {
  const labelId = createUniqueId();

  return (
    <Reveal isOpen={props.isShown}>
      <div class={styles.choice} role="group" aria-labelledby={labelId}>
        <span class={styles.choiceLabel} id={labelId}>
          {props.label}
        </span>
        <div class={styles.choiceOptions}>
          <For each={props.options}>
            {(minutes) => (
              <Btn
                variant="toggle"
                small
                plain
                selected={props.value === minutes}
                onClick={() => props.onChoose(minutes)}
              >
                {minutes}
              </Btn>
            )}
          </For>
        </div>
      </div>
    </Reveal>
  );
};
