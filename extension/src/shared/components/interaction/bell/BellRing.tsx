import { createSignal, type JSX, onMount, Show } from "solid-js";
import { getSunRect } from "@src/shared/components/interaction/sun/sunOnScreen";
import { BELL_RING_MS } from "./bell.const";

/**
 * The strike, seen: one ring of the sun's own light leaves its rim and travels
 * outward, thinning as it fades with the tone - what the mindfulness bell does
 * over other apps (BellSun.kt). Only ever outward, and only once: a light that
 * swelled and drew back in would be a breath, which the sun never carries
 * unguided.
 *
 * It starts where the sun is at the strike and keeps to that place, as a wave
 * does; the sun itself stays still, and free to be dragged. Mount it at the
 * strike.
 */
export const BellRing = (): JSX.Element => {
  let holder: HTMLDivElement | undefined;
  const [getSun, setSun] = createSignal<{ x: number; y: number; d: number }>();

  onMount(() => {
    const sun = getSunRect(
      holder?.closest("#minded-6622-interaction-wrapper-box"),
    );
    if (!holder || !sun) return;
    const from = holder.getBoundingClientRect();
    setSun({
      x: sun.left + sun.width / 2 - from.left,
      y: sun.top + sun.height / 2 - from.top,
      d: sun.width,
    });
  });

  return (
    <div ref={holder} class="bell-ring-holder" aria-hidden="true">
      <Show when={getSun()} keyed>
        {(sun) => (
          <div
            class="bell-ring"
            style={{
              left: `${sun.x}px`,
              top: `${sun.y}px`,
              "--sun-d": `${sun.d}px`,
              "animation-duration": `${BELL_RING_MS}ms`,
            }}
          />
        )}
      </Show>
    </div>
  );
};
