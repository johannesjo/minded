import { createSignal, For, JSX, Match, Switch } from "solid-js";
import {
  PRIMARY_EMOTIONS,
  BODY_LOCATIONS,
  BodyLocation,
} from "./emotionLabeling.const";
import { saveEmotionLabeling } from "@src/dataInterface/commonSyncDataInterface";
import Btn from "@src/shared/components/ui/Btn";
import { prefersReducedMotion } from "@src/util/prefersReducedMotion";
import { createScreenFade } from "@src/util/screenFade";
import { VoiceReveal } from "@src/shared/components/interaction/voiceReveal/VoiceReveal";
import { voiceFollowStyle } from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";

interface EmotionLabelingProps {
  onSuccess: () => void;
  onSkip: () => void;
  onCancelCountdown: () => void;
}

const EMOTION_QUESTION = "What are you feeling?";
const BODY_LOCATION_QUESTION = "Where do you feel it?";

// The way onward eases in with the first selection (and out with the last), its
// room held throughout so nothing above it moves.
const nextStepStyle = (isShown: boolean): JSX.CSSProperties => ({
  "margin-top": "var(--space-lg)",
  opacity: isShown ? 1 : 0,
  visibility: isShown ? "visible" : "hidden",
  transition:
    "opacity var(--dur-soft) var(--ease-out), visibility var(--dur-soft)",
});

export const EmotionLabeling = (props: EmotionLabelingProps): JSX.Element => {
  const [getStep, setStep] = createSignal(0);
  const [getSelectedEmotions, setSelectedEmotions] = createSignal<Set<string>>(
    new Set(),
  );
  const [getBodyLocations, setBodyLocations] = createSignal<Set<BodyLocation>>(
    new Set(),
  );

  const FADE_MS = 480;
  // Cross-screen fade between the two steps (emotions → body location), via the
  // shared helper rather than hard-cutting the <Switch>: drop opacity to 0, swap
  // the step while hidden, then ease back in. Matches the FADE_MS transition on
  // the root element below.
  const screenFade = createScreenFade(FADE_MS);

  const toggleEmotion = (emotion: string) => {
    props.onCancelCountdown();
    const current = new Set(getSelectedEmotions());
    if (current.has(emotion)) {
      current.delete(emotion);
    } else {
      current.add(emotion);
    }
    setSelectedEmotions(current);
  };

  const toggleBodyLocation = (location: BodyLocation) => {
    props.onCancelCountdown();
    const current = new Set(getBodyLocations());
    if (current.has(location)) {
      current.delete(location);
    } else {
      current.add(location);
    }
    setBodyLocations(current);
  };

  const handleComplete = async () => {
    await saveEmotionLabeling(
      Array.from(getSelectedEmotions()),
      Array.from(getBodyLocations()),
    );
    props.onSuccess();
  };

  return (
    <div
      id="minded-6622-emotion-labeling"
      class="voice-follow-scope"
      style={{
        ...voiceFollowStyle(
          getStep() === 0 ? EMOTION_QUESTION : BODY_LOCATION_QUESTION,
        ),
        opacity: screenFade.opacity(),
        "pointer-events": screenFade.isFading() ? "none" : undefined,
        transition: prefersReducedMotion()
          ? "none"
          : `opacity ${FADE_MS}ms ease-in-out`,
      }}
      onmousemove={props.onCancelCountdown}
    >
      <Switch>
        {/* Step 0: Select Emotions */}
        <Match when={getStep() === 0}>
          <VoiceReveal class="txtBig" text={EMOTION_QUESTION} />
          <div
            class="txtSmaller voice-follow"
            style="margin-bottom: 16px; font-style: italic;"
          >
            Select all that apply
          </div>
          <div class="voice-follow">
            <For each={[...PRIMARY_EMOTIONS]}>
              {(emotion) => (
                <Btn
                  variant="toggle"
                  small
                  selected={getSelectedEmotions().has(emotion)}
                  onClick={() => toggleEmotion(emotion)}
                >
                  {emotion}
                </Btn>
              )}
            </For>
          </div>
          <div style={nextStepStyle(getSelectedEmotions().size > 0)}>
            <Btn
              variant="toggle"
              onClick={() => screenFade.toScreen(() => setStep(1))}
            >
              continue
            </Btn>
          </div>
        </Match>

        {/* Step 1: Body Location */}
        <Match when={getStep() === 1}>
          <VoiceReveal class="txtBig" text={BODY_LOCATION_QUESTION} />
          <div
            class="txtSmaller voice-follow"
            style="margin-bottom: 16px; font-style: italic;"
          >
            Select body areas
          </div>
          <div class="voice-follow">
            <For each={[...BODY_LOCATIONS]}>
              {(location) => (
                <Btn
                  variant="toggle"
                  small
                  selected={getBodyLocations().has(location)}
                  onClick={() => toggleBodyLocation(location)}
                >
                  {location}
                </Btn>
              )}
            </For>
          </div>
          <div style={nextStepStyle(getBodyLocations().size > 0)}>
            <Btn variant="toggle" onClick={handleComplete}>
              done
            </Btn>
          </div>
        </Match>
      </Switch>
    </div>
  );
};
