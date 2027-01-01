import type { Component } from "solid-js";
import Btn from "@src/shared/components/ui/Btn";
import { Ico } from "@src/shared/components/ui/Ico";

/** The one way back out of a screen on a pause: bottom left, as on every page. */
export const BackArrow: Component<{
  onClick: () => void;
  class?: string;
  isLeaving?: boolean;
}> = (props) => (
  <div
    class={`back-button-wrapper ${props.class ?? ""}`}
    classList={{ "is-leaving": props.isLeaving }}
    inert={props.isLeaving ? true : undefined}
  >
    <Btn
      variant="icon"
      plain
      onClick={() => props.onClick()}
      aria-label="Go back"
    >
      <Ico name="arrowBack" />
    </Btn>
  </div>
);
