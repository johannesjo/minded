import { createMemo, For, type JSX, Show } from "solid-js";
import type { Given } from "./givenToSun";

/**
 * What was just said goes into the sun: the words sink to it and dissolve in
 * its light, and the light answers once. It is the whole of the thanks - nothing
 * is counted, and nothing said about it.
 */
export const GivenToSun = (props: {
  given: Given | undefined;
  /** The sun was taken hold of or is leaving: nothing is there to arrive at. */
  isSunAway: boolean;
}): JSX.Element => (
  <Show when={props.given} keyed>
    {(given) => {
      // For good: a sun let go of again is not where the words were bound.
      const isLost = createMemo<boolean>(
        (wasLost) => wasLost || props.isSunAway,
        false,
      );
      return (
        <div
          class="given-to-sun"
          classList={{ "is-lost": isLost() }}
          aria-hidden="true"
        >
          <div class="given-light" style={given.light} />
          <For each={given.pieces}>
            {(piece) => (
              <div
                class="given-piece"
                classList={{ "is-dot": piece.text === undefined }}
                style={piece.style}
              >
                {piece.text}
              </div>
            )}
          </For>
        </div>
      );
    }}
  </Show>
);
