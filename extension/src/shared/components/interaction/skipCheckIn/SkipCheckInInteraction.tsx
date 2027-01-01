import { createSignal, For, JSX, onCleanup } from "solid-js";
import { companionWord } from "@src/shared/addWrapperClasses";
import Btn from "@src/shared/components/ui/Btn";
import {
  SKIP_CHECK_IN_ARM_MS,
  getSkipCheckInChoices,
  skipCheckInObservation,
  skipCheckInQuestion,
  type SkipCheckInChoice,
} from "@src/shared/components/interaction/skipCheckIn/skipCheckIn";
import { VoiceReveal } from "@src/shared/components/interaction/voiceReveal/VoiceReveal";
import { voiceFollowStyle } from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";

/**
 * Shown in place of the usual prompt once the pause has been passed straight
 * by enough times in a row (see skipCheckIn.ts). The sun can't be tapped past
 * here - these choices are the way in - but it can still be flung away to
 * leave, so this is a fork, never a wall.
 */
export const SkipCheckIn: (props: {
  /** Offer the mindfulness bell (Android, not already on). */
  canOfferBell: boolean;
  /** Offer "Only after a while" (the grace doesn't already do that). */
  canOfferLater: boolean;
  onChoose: (choice: SkipCheckInChoice) => void;
  onCancelCountdown: () => void;
}) => JSX.Element = (props) => {
  const companion = companionWord();
  const question = skipCheckInQuestion(companion);
  const [getIsArmed, setIsArmed] = createSignal(false);
  const [getIsChosen, setIsChosen] = createSignal(false);

  const armTimeout = window.setTimeout(
    () => setIsArmed(true),
    SKIP_CHECK_IN_ARM_MS,
  );
  onCleanup(() => window.clearTimeout(armTimeout));

  const choose = (choice: SkipCheckInChoice) => {
    // Before arming a tap is most likely the tail of a reflexive triple-tap;
    // swallow it quietly rather than greying the choices out while they fade in.
    if (!getIsArmed() || getIsChosen()) return;
    setIsChosen(true);
    props.onCancelCountdown();
    props.onChoose(choice);
  };

  return (
    <div
      class="voice-follow-scope"
      style={voiceFollowStyle(question)}
      onMouseEnter={() => props.onCancelCountdown()}
    >
      <div class="txtBig interaction-heading">
        <div class="interaction-caption">
          {skipCheckInObservation(companion)}
        </div>
        <VoiceReveal text={question} />
      </div>

      <div class="interaction-choices voice-follow">
        <For
          each={getSkipCheckInChoices(props.canOfferBell, props.canOfferLater)}
        >
          {(option) => (
            <Btn
              plain
              disabled={getIsChosen()}
              onClick={() => choose(option.choice)}
            >
              {option.label}
            </Btn>
          )}
        </For>
      </div>
    </div>
  );
};
