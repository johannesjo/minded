import { JSX } from "solid-js";
// @ts-ignore
import styles from "./Toggle.module.scss";

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Words beside the switch, when no heading already says what it is. */
  label?: string;
  /** What it switches, for a screen reader, when the words stand elsewhere. */
  ariaLabel?: string;
  disabled?: boolean;
}

export const Toggle = (props: ToggleProps): JSX.Element => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.ariaLabel}
      disabled={props.disabled}
      class={`${styles.Toggle} ${props.disabled ? styles.isDisabled : ""}`}
      onClick={() => !props.disabled && props.onChange(!props.checked)}
    >
      {props.label && <span class={styles.label}>{props.label}</span>}
      <div
        class={`${styles.switch} ${props.checked ? styles.isChecked : ""}`}
      />
    </button>
  );
};
