import { createSignal, JSX, onCleanup, onMount } from "solid-js";
import { fadeOut } from "@src/util/animation";
import styles from "./InteractionOverlay.module.scss";
import InteractionCommon from "@src/shared/components/interaction/InteractionCommon";
import {
  setBreathStartedAt,
  setIsShellSunHidden,
  setSunRole,
} from "@src/shared/components/interaction/sun/sunStore";
import {
  ON_SHOW_INTERACTION_OVERLAY_EV,
  RE_GREET_DASHBOARD_HIDDEN_EV,
} from "@src/ev.const";

/** --dur-quick: how long the pause's words take to clear (.isGoingBack). */
const WORDS_OUT_MS = 180;

export const InteractionOverlay: (props: {
  onHideInteraction: () => void;
  /** Optional: the onboarding demo has no dashboard data to refresh. */
  onPossibleNewData?: () => void;
  /**
   * Open with no entrance fade. Used when launched from the home-screen sun
   * widget so we land straight in the interaction rather than fading the
   * dashboard out behind it.
   */
  instant?: boolean;
  /**
   * The exact line the widget was showing, when opened from the widget's prompt
   * card - so the interaction lands on that same NOTICE/ACTION_ADVICE line rather
   * than a random pick. Undefined for the plain sun tap and in-app companion tap.
   */
  widgetLine?: string;
  /**
   * Fired the instant the closing fade begins (before the 800ms fade lands and
   * onHideInteraction unmounts). The Android/iOS onboarding demo uses it to take
   * its one disc back the moment the sky starts fading, so the sun glides home to
   * the onboarding rest *during* the fade instead of detouring via the shell's
   * companion anchor first. The dashboard shell doesn't pass it - its disc's home
   * IS the companion anchor the role flip below sends it to.
   */
  onClosingStarted?: () => void;
}) => JSX.Element = (props) => {
  let wrapperEl: HTMLDivElement = undefined!;
  let hasStartedClosing = false;

  onMount(() => {
    window.dispatchEvent(new Event(ON_SHOW_INTERACTION_OVERLAY_EV));
    // Every invocation replaces or covers its trigger. Move focus into the
    // pause regardless of input modality so pointer and widget opens are
    // announced too; keyboard/AT opens may transfer to the sun after its glide.
    wrapperEl.focus({ preventScroll: true });
  });

  // Torn down without its closing fade (iOS swaps the whole shell out when the
  // app is backgrounded): the shell sun lives in a module-level store and would
  // otherwise wake still holding the pause's role - a disc stranded mid-screen
  // over the dashboard, its handlers gone. Hand it back home, as the close does.
  onCleanup(() => {
    if (hasStartedClosing) return;
    setBreathStartedAt(undefined);
    setIsShellSunHidden(false);
    setSunRole("companion");
  });

  const handleHideWithFade = (fadeDelay = 0) => {
    hasStartedClosing = true;
    // Let an embedding flow (the onboarding demo) reclaim its disc before the
    // role flip below would send it to the shell's companion anchor.
    props.onClosingStarted?.();
    // Send the shell sun (which lives above the overlay sky, z-30 over z-20)
    // gliding back to its companion rest *now*, so it travels home while the
    // sky fades out beneath it - instead of sitting still through the whole
    // fade and only starting to move once the overlay is gone.
    setSunRole("companion");
    // Re-roll the dashboard greeting now, while the sky still fully covers it, so
    // the fresh tile is already in place - gently easing in - by the time the sky
    // fades away. You never land on the old tile and watch it swap - there's only
    // ever the one fresh card. (Hidden = instant swap; see RE_GREET_DASHBOARD_HIDDEN_EV.)
    window.dispatchEvent(new Event(RE_GREET_DASHBOARD_HIDDEN_EV));
    const { promise } = fadeOut(wrapperEl, 800, fadeDelay);
    promise.then(() => {
      props.onPossibleNewData?.(); // Always refresh dashboard when closing
      props.onHideInteraction();
    });
  };

  // The arrow leaves mid-sentence, so the pause's words go first and the home
  // page's come in behind them; faded together, the two lay on top of each other.
  // (Every other ending has already cleared its words by the time it closes.)
  const [getIsGoingBack, setIsGoingBack] = createSignal(false);
  const goBack = () => {
    if (hasStartedClosing) return;
    setIsGoingBack(true);
    handleHideWithFade(WORDS_OUT_MS);
  };

  return (
    <div
      class={styles.interactionOverlay}
      classList={{
        [styles.instant]: props.instant,
        [styles.isGoingBack]: getIsGoingBack(),
      }}
      id="minded-6622-coloured-wrapper"
      role="dialog"
      aria-label="Mindful pause"
      tabIndex={-1}
      ref={wrapperEl}
    >
      <div class={styles.interactionWrapper}>
        <InteractionCommon
          questionForPrompt={undefined}
          widgetLine={props.widgetLine}
          isInitFadeout={false}
          wrapperEl={wrapperEl!}
          isFromDashboard={true}
          useShellSun={true}
          interactionPlatform="web"
          onInteractionSubmitted={() => {
            props.onPossibleNewData?.();
          }}
          // Grounding finish ("Not now" / a completed sit), let-go finish, and
          // dashboard success all land here. Fade the sky out (sun gliding home)
          // instead of cutting, so we return to the dashboard softly like every
          // overlay.
          onAfterInteractionFadeout={() => handleHideWithFade()}
          onSetAnswer={() => undefined}
          onUpdateQuestion={() => undefined}
          onModeSet={() => undefined}
          onSkip={goBack}
          onFlingAway={() => handleHideWithFade()}
          onDragComplete={() => handleHideWithFade()}
        />
      </div>
    </div>
  );
};

export default InteractionOverlay;
