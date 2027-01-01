import { JSX } from "solid-js";
import styles from "./Reveal.module.scss";

/**
 * Something that belongs to a switch: it opens and closes softly with it, so
 * the page below glides instead of jumping.
 */
export const Reveal = (props: {
  isOpen: boolean;
  children: JSX.Element;
}): JSX.Element => (
  <div class={styles.Reveal} classList={{ [styles.isOpen]: props.isOpen }}>
    <div>{props.children}</div>
  </div>
);
