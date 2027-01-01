import { Component, createMemo } from "solid-js";
import {
  DARKEST,
  FIRST_STARS,
  nightStarsLayerAt,
} from "@src/shared/sky/nightStarField";
import { getSkyMomentNow } from "@src/shared/addWrapperClasses";

interface StarsProps {
  /**
   * 0 = none, 1 = all of them. Driven by the sun's drag, so they come out as it
   * is pulled down and recede as it is let go.
   */
  intensity: number;
  /**
   * "night": the resting sky's own stars, and the fainter ones that come out
   * between them without the moon. "day": the first stars of an evening, high up
   * where the pulled-down sky is already dark.
   */
  variant: "night" | "day";
}

/** The stars a pulled-down sun brings out. They stand still (nightStarField.ts). */
const Stars: Component<StarsProps> = (props) => {
  const getLayer = createMemo(() =>
    nightStarsLayerAt(
      props.variant === "day" ? FIRST_STARS : DARKEST,
      getSkyMomentNow().constellation,
    ),
  );

  return (
    <div
      class="stars"
      classList={{ "is-day": props.variant === "day" }}
      style={{ opacity: props.intensity, "background-image": getLayer() }}
    />
  );
};

export default Stars;
