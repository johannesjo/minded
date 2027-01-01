/* @refresh reload */
import {
  Component,
  createSignal,
  Match,
  onCleanup,
  Switch,
  untrack,
} from "solid-js";
import {
  markAlternativeOpened,
  markAlternativeShown,
} from "@src/dataInterface/commonSyncDataInterface";
import type { SyncData } from "@src/dataInterface/syncData";
import type { InteractionMode } from "@src/shared/components/interaction/getInteractionMode";
import {
  ALTERNATIVE_ACCEPT_BEAT,
  ALTERNATIVE_ACCEPT_BEAT_MS,
  ALTERNATIVE_SCREEN_FADE_MS,
  getAlternativeAcceptLabel,
  getAlternativeQuestion,
} from "@src/shared/components/interaction/alternatives/alternativeRedirect";
import { getAlternativeCandidate } from "@src/shared/components/interaction/alternatives/getAlternativeCandidate";
import { getAlternativesForTarget } from "@src/shared/components/interaction/alternatives/getAlternatives";
import {
  getAlternativeOpenCapabilities,
  getAlternativePlatform,
  openAlternativeTarget,
} from "@src/shared/components/interaction/alternatives/openAlternative";
import {
  getPostSunRedirect,
  LEAVE_BEAT,
  LEAVE_LABEL,
  LEAVE_QUESTION,
  type PostSunRedirect,
  STAY_LABEL,
} from "@src/shared/components/interaction/redirect/postSunRedirect";
import { TimeSelection } from "@src/shared/components/interaction/timeSelection/TimeSelection";
import { VoiceReveal } from "@src/shared/components/interaction/voiceReveal/VoiceReveal";
import {
  VOICE_REVEAL,
  voiceFollowStyle,
} from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";
import { BackArrow } from "@src/shared/components/interaction/BackArrow";
import Btn from "@src/shared/components/ui/Btn";
import { prefersReducedMotion } from "@src/util/prefersReducedMotion";
import { createScreenFade } from "@src/util/screenFade";

type Screen = "lead" | "time" | "beat";

const pickRedirect = (
  mode: InteractionMode | undefined,
  hasCompleted: boolean,
  syncData: SyncData | undefined,
): PostSunRedirect =>
  getPostSunRedirect({
    mode,
    hasCompleted,
    alternative: syncData
      ? getAlternativeCandidate(
          getAlternativesForTarget(
            syncData,
            undefined,
            getAlternativePlatform(),
          ),
        )
      : undefined,
    capabilities: getAlternativeOpenCapabilities(),
  });

/**
 * The post-sun choice (#163): the redirect leg after the reflection. Staying
 * (the unchanged time choice) and leaving are both always here; what the user
 * just reflected on only picks which one leads (postSunRedirect.ts).
 *
 * - Stay leads: the time choice shows straight away, with "Let go" beneath it.
 * - Leave / an alternative leads: that one choice, with a quiet "Stay" that
 *   crossfades to the time choice. "Stay" has just answered the question, so
 *   the time choice it reaches does not ask about leaving again - the sun
 *   fling stays the way out there, as everywhere.
 *
 * Leaving ends on a short serif beat, then the platform's plain leave (the
 * fling's own path) - or, for an alternative, opens it like ShowAlternative.
 * Every screen keeps the resting sun's spacer, so the one sun stays beneath
 * the words and only glides when the layout moves.
 */
export const PostSunChoice: Component<{
  mode: InteractionMode | undefined;
  hasCompleted: boolean;
  syncData: SyncData | undefined;
  isArmed: boolean;
  onSelectTime: (seconds: number) => void;
  onCancel: () => void;
  /** Leave; `open` tries an alternative first and falls back when it can't. */
  onLeave: (open?: () => boolean) => void;
  /** The layout under the resting sun moved: re-measure its slot. */
  onReflow: () => void;
}> = (props) => {
  const redirect = untrack(() =>
    pickRedirect(props.mode, props.hasCompleted, props.syncData),
  );
  const [getScreen, setScreen] = createSignal<Screen>(
    redirect.lead === "stay" ? "time" : "lead",
  );
  const [getBeat, setBeat] = createSignal("");
  const screenFade = createScreenFade(ALTERNATIVE_SCREEN_FADE_MS);
  let rootEl: HTMLDivElement | undefined;
  let beatTimeout: number | undefined;
  let isLeaving = false;
  let isDisposed = false;
  onCleanup(() => {
    isDisposed = true;
    window.clearTimeout(beatTimeout);
  });

  const shownPromise =
    redirect.lead === "alternative"
      ? markAlternativeShown(redirect.alternative).catch((error) =>
          console.error("Failed to mark alternative shown", error),
        )
      : undefined;

  const toScreen = (screen: Screen, onShown?: () => void) =>
    screenFade.toScreen(() => {
      // The swap unmounts the button that was just pressed. Hand keyboard
      // focus to the overlay (the focus target the sun's own keyboard path
      // uses) rather than letting it fall out of the pause to the page.
      const root = rootEl?.getRootNode() as Document | ShadowRoot | undefined;
      const hadFocus = !!rootEl?.contains(root?.activeElement ?? null);
      setScreen(screen);
      if (hadFocus) {
        rootEl
          ?.closest<HTMLElement>(".time-selection-overlay")
          ?.focus({ preventScroll: true });
      }
      requestAnimationFrame(() => !isDisposed && props.onReflow());
      onShown?.();
    });

  // Fade to the calm beat, rest on it, then go. `ready` is awaited so a stat
  // write never races the tab or app being closed under it.
  // `prepare` runs only once the leave is committed, so a tap that is ignored
  // (not armed yet, already leaving) never writes a stat.
  const leaveWithBeat = (
    beat: string,
    prepare: () => Promise<unknown>,
    open?: () => boolean,
  ) => {
    if (isLeaving || !props.isArmed) return;
    isLeaving = true;
    const onLeave = props.onLeave;
    const ready = prepare();
    setBeat(beat);
    toScreen("beat", () => {
      beatTimeout = window.setTimeout(() => {
        beatTimeout = undefined;
        void ready.then(() => !isDisposed && onLeave(open));
      }, ALTERNATIVE_ACCEPT_BEAT_MS);
    });
  };

  const leave = () => leaveWithBeat(LEAVE_BEAT, () => Promise.resolve());

  const acceptAlternative = () => {
    if (redirect.lead !== "alternative") return;
    const { alternative, target } = redirect;
    // Counted as an opened alternative only - no sun tap: like every leave,
    // stepping out to the better thing must not raise the next friction.
    const marked = async () => {
      await shownPromise;
      await markAlternativeOpened(alternative).catch((error) =>
        console.error("Failed to mark alternative opened", error),
      );
    };
    leaveWithBeat(
      ALTERNATIVE_ACCEPT_BEAT,
      marked,
      target ? () => openAlternativeTarget(target) : undefined,
    );
  };

  const stay = () => {
    if (!props.isArmed || screenFade.isFading()) return;
    toScreen("time");
  };

  const leadQuestion =
    redirect.lead === "alternative"
      ? getAlternativeQuestion(redirect.alternative)
      : LEAVE_QUESTION;

  return (
    <div
      ref={rootEl}
      class="post-sun-choice"
      style={{
        opacity: screenFade.opacity(),
        "pointer-events": screenFade.isFading() ? "none" : undefined,
        transition: prefersReducedMotion()
          ? "none"
          : `opacity ${ALTERNATIVE_SCREEN_FADE_MS}ms ease-in-out`,
      }}
    >
      <Switch>
        <Match when={getScreen() === "time"}>
          <TimeSelection
            isArmed={props.isArmed}
            onSelectTime={props.onSelectTime}
            onCancel={props.onCancel}
            // Only where the time choice is the first thing shown: reached
            // through "Stay", leaving was just declined.
            onLeave={redirect.lead === "stay" ? leave : undefined}
          />
        </Match>
        <Match when={getScreen() === "lead"}>
          <div
            class="time-selection-wrapper voice-follow-scope"
            style={voiceFollowStyle(
              leadQuestion,
              VOICE_REVEAL.SUN_GLIDE_LEAD_MS,
            )}
          >
            <div
              class="time-selection-container"
              classList={{ "is-arming": !props.isArmed }}
            >
              <div class="time-selection-words">
                <VoiceReveal
                  class="txtBig interaction-heading"
                  text={leadQuestion}
                  lead={VOICE_REVEAL.SUN_GLIDE_LEAD_MS}
                />
                <div class="interaction-choices voice-follow">
                  <Btn
                    plain
                    disabled={!props.isArmed}
                    onClick={
                      redirect.lead === "alternative"
                        ? acceptAlternative
                        : leave
                    }
                  >
                    {redirect.lead === "alternative"
                      ? getAlternativeAcceptLabel(
                          redirect.alternative,
                          redirect.target,
                        )
                      : LEAVE_LABEL}
                  </Btn>
                  <Btn plain disabled={!props.isArmed} onClick={stay}>
                    {STAY_LABEL}
                  </Btn>
                </div>
              </div>
              <div class="resting-sun-spacer" aria-hidden="true" />
            </div>
            <BackArrow class="voice-follow" onClick={props.onCancel} />
          </div>
        </Match>
        <Match when={getScreen() === "beat"}>
          <div class="time-selection-wrapper">
            <div class="time-selection-container">
              <div class="time-selection-words">
                <VoiceReveal
                  class="txtBig interaction-heading"
                  text={getBeat()}
                />
              </div>
              <div class="resting-sun-spacer" aria-hidden="true" />
            </div>
          </div>
        </Match>
      </Switch>
    </div>
  );
};
