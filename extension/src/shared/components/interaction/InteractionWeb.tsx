/* @refresh reload */
import { createSignal, JSX, onCleanup, onMount, Switch, Match } from "solid-js";
import { fadeOut } from "@src/util/animation";
import { stopAllVideos } from "@src/util/stopAllVideos";
import { LittleSunComponent } from "@src/shared/components/interaction/LittleSun";
import InteractionCommon from "@src/shared/components/interaction/InteractionCommon";
import { closeTab } from "@src/dataInterface/extension/extensionApi";
import { QuestionForPrompt } from "@src/shared/data/questions";
import { isDarkModeNow } from "@src/shared/addWrapperClasses";
import { updateHostsEntry } from "@dataInterface/localDataInterface";
import {
  updateSyncData,
  countSunTap,
} from "@src/dataInterface/commonSyncDataInterface";
import { ActiveTimer } from "@src/dataInterface/syncData";
import type { SkipCheckInChoice } from "@src/shared/components/interaction/skipCheckIn/skipCheckIn";
import type { LittleSunSize } from "@src/shared/components/interaction/interactionCornerSettle";
import type { InteractionMode } from "@src/shared/components/interaction/getInteractionMode";
import { createActiveTimer } from "@src/shared/components/interaction/sessionLimit";
import { moveFocusWithin } from "@src/util/moveFocusWithin";
import { prefersReducedMotion } from "@src/util/prefersReducedMotion";
import { ANIMATION_TIMING } from "@src/shared/components/interaction/interactionAnimation.const";
import {
  announceInterventionPassed,
  onInterventionPassedInOtherTab,
} from "@src/shared/components/interaction/interventionPassSync";

// NOTE: val also needs to be set in css

export const InteractionWeb: (props: {
  host: string;
  onHideAll: () => void;
  shadowRoot?: ShadowRoot;
  /**
   * The page opened straight into a Little Sun and this intervention follows it,
   * so it arrives by morphing out of the Little Sun's corner rather than
   * appearing fresh. Re-shows that happen *within* this component (a session set
   * here, then its timer expiring) drive the same morph via the signal below.
   */
  morphInFromCorner?: LittleSunSize;
}) => JSX.Element = (props) => {
  const [getQuestion, setQuestion] = createSignal<QuestionForPrompt>();

  const [getIsShowLittleSun, setIsShowLittleSun] = createSignal(false);
  // Whether the Little Sun takes over from a sun that already glided into its
  // corner (a chosen session's departing hand-off). Then it must appear in place,
  // fully opaque - the .aniIn fade would blink the sun out and back in at the
  // very spot the glide just landed. Every other way in (skip, a finished
  // interaction fading out) still fades it in.
  const [getIsLittleSunInPlace, setIsLittleSunInPlace] = createSignal(false);
  // Whether the next full intervention should glide in from the Little Sun corner
  // (the reverse of the departing hand-off). Seeded from the prop for the very
  // first intervention; set whenever a Little Sun shown *here* hands back. Once
  // any Little Sun has appeared, every re-show is a morph-in - only a first
  // intervention with none before it simply appears.
  const [getMorphInFromCorner, setMorphInFromCorner] = createSignal(
    props.morphInFromCorner,
  );

  // Whether *this* showing should actually run the morph: only when the flag is
  // set and the glide can be seen and is wanted (kept in step with
  // InteractionCommon's own guard so the sky fade and the sun glide agree).
  const canMorphIn = () =>
    !!getMorphInFromCorner() &&
    !prefersReducedMotion() &&
    (typeof document === "undefined" || !document.hidden);

  // When morphing in, the sun must stay fully opaque (so it reads as the same disc
  // gliding out of the corner), so the surface is rendered WITHOUT the .aniIn fade
  // and instead the sky alone fades in via the wrapper's `is-arriving` class - the
  // mirror of the departing hand-off (is-departing fades only the sky out). This
  // signal carries that class for the ~1s the sky fade plays, then drops it.
  const SKY_ARRIVE_MS = 1050;
  // Seeded so the very first paint already carries the class (the first showing
  // can be a morph straight from an expired Little Sun); onMount arms the timeout.
  const [getIsSkyArriving, setIsSkyArriving] = createSignal(canMorphIn());
  let skyArriveTimeout: number | undefined;
  const beginSkyArriving = (on: boolean) => {
    window.clearTimeout(skyArriveTimeout);
    setIsSkyArriving(on);
    if (on) {
      skyArriveTimeout = window.setTimeout(
        () => setIsSkyArriving(false),
        SKY_ARRIVE_MS,
      );
    }
  };

  let wrapperEl: HTMLDivElement = undefined!;
  let isDismissing = false;
  // The skip check-in's choices are the way in, so Escape must not slip past
  // it (the same reason the sun's triple-tap is off there).
  let currentMode: InteractionMode | undefined;
  const stopVideoTimeouts: number[] = [];

  // Seed the sky fade for the very first showing (it came straight from a Little
  // Sun whose timer expired); later re-shows arm it from onShowFreshInteraction.
  onMount(() => {
    if (canMorphIn()) beginSkyArriving(true);
  });
  onCleanup(() => window.clearTimeout(skyArriveTimeout));

  onMount(() => {
    // Stop videos multiple times to catch delayed autoplay
    stopVideoTimeouts.push(
      window.setTimeout(() => stopAllVideos(), 1000),
      window.setTimeout(() => stopAllVideos(), 2000),
      window.setTimeout(() => stopAllVideos(), 5000),
    );

    // NOTE: Session checks (activeTimer, sessionEndTS) are intentionally NOT done here.
    // content-script.tsx and isShowFullMinder() already determine whether to show
    // InteractionWeb vs LittleSun before rendering. Re-checking here with async data
    // loads creates a race condition where the state can toggle and cause the
    // intervention to show twice.
  });

  const keyHandler: EventListener = (ev) => {
    const keyboardEvent = ev as KeyboardEvent;

    // The pause covers the page: Tab stays in it, off the links beneath.
    if (
      keyboardEvent.key === "Tab" &&
      props.shadowRoot &&
      !getIsShowLittleSun()
    ) {
      ev.stopPropagation();
      ev.preventDefault();
      moveFocusWithin(props.shadowRoot, keyboardEvent.shiftKey);
      return;
    }

    if (keyboardEvent.key === "Escape") {
      ev.stopPropagation();
      ev.preventDefault();
      if (
        isDismissing ||
        (currentMode === "SKIP_CHECK_IN" && !getIsShowLittleSun())
      ) {
        return;
      }

      isDismissing = true;
      if (!getIsShowLittleSun()) announceInterventionPassed(props.host);
      if (wrapperEl) {
        fadeOut(wrapperEl, 150).promise.then(() => teardown());
      } else {
        teardown();
      }
    }
  };

  const shadowKeyboardEventTarget = props.shadowRoot;

  // Got past the pause in another tab of this site: follow it to the Little
  // Sun here too, fading out rather than cutting.
  // When the pause now on screen appeared: only a pass after it counts.
  let shownSinceTS = Date.now();
  const followPassFromOtherTab = () => {
    if (getIsShowLittleSun() || isDismissing) return;
    const showLittleSun = () => {
      // Re-check: a choice or Escape here during the fade comes first.
      if (getIsShowLittleSun() || isDismissing) return;
      setQuestion(undefined);
      setIsShowLittleSun(true);
    };
    if (wrapperEl?.isConnected) {
      fadeOut(wrapperEl, ANIMATION_TIMING.fadeOut.standard).promise.then(
        showLittleSun,
      );
    } else {
      showLittleSun();
    }
  };
  onMount(() => {
    onCleanup(
      onInterventionPassedInOtherTab(
        props.host,
        () => shownSinceTS,
        followPassFromOtherTab,
      ),
    );
  });

  onMount(() => {
    // Capture on document so the keys also work while focus is still on the host page.
    document.addEventListener("keydown", keyHandler, true);
    shadowKeyboardEventTarget?.addEventListener("keydown", keyHandler);
  });

  onCleanup(() => {
    stopVideoTimeouts.forEach((timeoutId) => window.clearTimeout(timeoutId));
    document.removeEventListener("keydown", keyHandler, true);
    shadowKeyboardEventTarget?.removeEventListener("keydown", keyHandler);
  });

  const teardown = () => {
    document.removeEventListener("keydown", keyHandler, true);
    shadowKeyboardEventTarget?.removeEventListener("keydown", keyHandler);
    props.onHideAll();
  };

  const setSessionLimit = async (seconds: number) => {
    const now = Date.now();
    const isRestOfDay = seconds < 0;
    const activeTimer: ActiveTimer = createActiveTimer({
      seconds,
      now,
      target: { kind: "host", id: props.host },
      platform: "web",
    });

    await updateSyncData({ activeTimer });

    await updateHostsEntry(props.host, {
      lastUsedTS: now,
      sessionDurationInS: 0,
      pauseDueTS: 0,
    });

    // Ensure we tear down any stale question state
    setQuestion(undefined);
    stopAllVideos();

    if (isRestOfDay) {
      // Rest of day: hide everything completely
      teardown();
    } else {
      // Timed session: show little sun countdown, where the sun just landed
      setIsLittleSunInPlace(true);
      setIsShowLittleSun(true);
    }
  };

  // A choice on the skip check-in (already saved). "off" steps out of the way
  // entirely; otherwise continue with the Little Sun. A "later" week starts its
  // session clock over, the way a chosen session does, so the pause it holds
  // back arrives ten minutes from now - never straight away because the
  // session was already long.
  const handleSkipCheckInChoice = async (choice: SkipCheckInChoice) => {
    setQuestion(undefined);
    stopAllVideos();
    if (choice === "off" || choice === "bell") {
      announceInterventionPassed(props.host);
      teardown();
      return;
    }
    try {
      if (choice === "later") {
        await updateHostsEntry(props.host, {
          lastUsedTS: Date.now(),
          sessionDurationInS: 0,
        });
      }
    } catch (error) {
      // e.g. the extension was just updated: still continue, never strand
      // the user behind the faded check-in.
      console.error("Failed to start the session over", error);
    } finally {
      setIsShowLittleSun(true);
      // After the "later" reset lands, so a following tab reads the fresh
      // session, not the long one that would bring the pause straight back.
      announceInterventionPassed(props.host);
    }
  };

  return (
    <>
      {/* Use Switch/Match for exclusive conditional rendering to prevent
          component recreation when unrelated signals change */}
      <Switch>
        <Match when={getIsShowLittleSun()}>
          <div
            class={getIsLittleSunInPlace() ? "" : "aniIn"}
            style={{ opacity: "1" }}
          >
            <LittleSunComponent
              host={props.host}
              teardown={teardown}
              onShowFreshInteraction={(from) => {
                shownSinceTS = Date.now();
                setMorphInFromCorner(from);
                setIsLittleSunInPlace(false);
                // Arm the sky fade-in BEFORE the Switch flips, so the re-mounted
                // wrapper carries `is-arriving` from its first paint.
                beginSkyArriving(canMorphIn());
                setIsShowLittleSun(false);
                setQuestion(undefined);
                stopAllVideos();
              }}
              onTap={() => closeTab()}
            />
          </div>
        </Match>
        <Match when={true}>
          {/* Morphing in keeps the sun fully opaque, so it is rendered WITHOUT
              the .aniIn surface fade; the sky alone fades in via `is-arriving`
              below. Every other showing keeps the normal .aniIn fade. */}
          <div class={canMorphIn() ? "" : "aniIn"}>
            <div
              id="minded-6622-coloured-wrapper-dynamic"
              classList={{
                "minded-6622-dark": isDarkModeNow(),
                "is-arriving": getIsSkyArriving(),
              }}
              style={{ opacity: "1" }}
              onclick={(ev) => {
                // Background click disabled - only gesture controls
                ev.stopPropagation();
              }}
              ref={(el) => {
                wrapperEl = el;
                // Reset inline styles when element is (re)created to ensure visibility
                // This fixes the issue where previous opacity manipulation persists
                if (el) {
                  el.style.opacity = "1";
                  el.style.transition = "";
                }
              }}
            >
              {/* Tap-count parity with Android: only a completed interaction
                  (onInteractionSubmitted) counts a sun tap. Skips and leaves
                  (closeTab: fling, drag-down, Little-Sun tap) never do - taps
                  feed friction + the return-loop insight, and counting the
                  exits would punish exactly what the sun invites. */}
              <InteractionCommon
                questionForPrompt={getQuestion()}
                isInitFadeout={false}
                wrapperEl={wrapperEl}
                shadowRoot={props.shadowRoot}
                interactionTarget={{ kind: "host", id: props.host }}
                interactionPlatform="web"
                morphInFromCorner={getMorphInFromCorner()}
                onSetAnswer={() => {}}
                onModeSet={(mode) => {
                  currentMode = mode;
                }}
                onAfterInteractionFadeout={() => {
                  announceInterventionPassed(props.host);
                  setIsShowLittleSun(true);
                }}
                onSkip={() => {
                  announceInterventionPassed(props.host);
                  setIsShowLittleSun(true);
                }}
                onInteractionSubmitted={() => {
                  void countSunTap();
                }}
                onUpdateQuestion={(question) => {
                  setQuestion(question);
                }}
                onFlingAway={() => closeTab()}
                onDragComplete={() => closeTab()}
                onSetSessionLimit={setSessionLimit}
                onSkipCheckInChoice={(choice) =>
                  void handleSkipCheckInChoice(choice)
                }
              />
            </div>
          </div>
        </Match>
      </Switch>
    </>
  );
};
