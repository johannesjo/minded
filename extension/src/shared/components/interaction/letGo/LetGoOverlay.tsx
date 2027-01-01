import { Component, createSignal, onCleanup, onMount } from "solid-js";
import styles from "./LetGoOverlay.module.scss";
import {
  LET_GO_FADE_MS,
  LET_GO_LINE,
  LET_GO_REST_MS,
} from "@src/shared/components/interaction/letGo/letGo.const";
import Stars from "@src/shared/components/interaction/backgroundTransition/Stars";
import { getSkyMomentNow } from "@src/shared/addWrapperClasses";
import { VoiceReveal } from "@src/shared/components/interaction/voiceReveal/VoiceReveal";

interface LetGoOverlayProps {
  /** Called once the moment has passed. */
  onClose: () => void;
  /** Move keyboard focus here when a keyboard gesture opened it. */
  focusOnMount?: boolean;
}

/**
 * The quiet moment after the dashboard sun is flung *away* (up). The down-drag
 * makes an offer (GroundingOverlay); this one asks nothing: a line, then it
 * leaves on its own. A touch lets it go sooner. It sits on the standard
 * (transparent) interaction background; the just-flung shell sun is hidden
 * (sunStore) while it stands and returns home on close. At night the sky has lost
 * its moon for that moment, and the fainter stars come out.
 */
export const LetGoOverlay: Component<LetGoOverlayProps> = (props) => {
  const [getIsClosing, setIsClosing] = createSignal(false);
  const { isNight, starDepth } = getSkyMomentNow();

  let closeTimeout: number | undefined;
  let focusFrame: number | undefined;
  let rootEl: HTMLDivElement | undefined;

  const close = () => {
    if (getIsClosing()) return;
    setIsClosing(true);
    window.clearTimeout(restTimeout);
    closeTimeout = window.setTimeout(() => props.onClose(), LET_GO_FADE_MS);
  };
  const restTimeout = window.setTimeout(close, LET_GO_REST_MS);

  onMount(() => {
    if (!props.focusOnMount) return;
    focusFrame = requestAnimationFrame(() => rootEl?.focus());
  });

  onCleanup(() => {
    window.clearTimeout(restTimeout);
    if (closeTimeout) window.clearTimeout(closeTimeout);
    if (focusFrame) cancelAnimationFrame(focusFrame);
  });

  return (
    <div
      ref={rootEl}
      class={styles.letGo}
      role="group"
      aria-label="Let go"
      tabIndex={-1}
      onPointerDown={close}
      classList={{
        [styles.isClosing]: getIsClosing(),
      }}
      style={{ "--let-go-fade-ms": `${LET_GO_FADE_MS}ms` }}
    >
      {isNight && (
        <div class={styles.stars}>
          <Stars intensity={starDepth} variant="night" />
        </div>
      )}
      <div class="txtBig interaction-static-text">
        <VoiceReveal text={LET_GO_LINE} />
      </div>
    </div>
  );
};

export default LetGoOverlay;
