import { onCleanup, onMount, type JSX } from "solid-js";
import { showLivingSkyOn } from "./livingSkyEngine";

/**
 * The lit day sky (livingSkyEngine.ts), lying over its parent's own gradient. The
 * parent must be a positioned stacking context.
 */
export const LivingSky = (props: {
  /** Let the parent's own ground show instead (a sit with the eyes closed). */
  isHidden?: boolean;
}): JSX.Element => {
  let canvasEl!: HTMLCanvasElement;
  onMount(() => onCleanup(showLivingSkyOn(canvasEl)));
  return (
    <canvas
      ref={canvasEl}
      class="living-sky"
      classList={{ "is-hidden": props.isHidden }}
      aria-hidden="true"
    />
  );
};

export default LivingSky;
