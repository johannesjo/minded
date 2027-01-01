import { Component, For, Show } from "solid-js";
import { LEAVE_LABEL } from "@src/shared/components/interaction/redirect/postSunRedirect";
import { getTimeOptions } from "@src/shared/components/interaction/timeSelection/timeSelectionOptions";
import { BackArrow } from "@src/shared/components/interaction/BackArrow";
import Btn from "@src/shared/components/ui/Btn";
import { VoiceReveal } from "@src/shared/components/interaction/voiceReveal/VoiceReveal";
import {
  VOICE_REVEAL,
  voiceFollowStyle,
} from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";

interface TimeSelectionProps {
  onSelectTime: (seconds: number) => void;
  onCancel: () => void;
  isArmed: boolean;
  /**
   * Leaving as an equal choice beside staying (redirect/PostSunChoice), not
   * only the fling. Omitted where there is nothing to leave (onboarding) and
   * where leaving was just declined (reached through "Stay").
   */
  onLeave?: () => void;
}

const TIME_QUESTION = "How long do you want?";

export const TimeSelection: Component<TimeSelectionProps> = (props) => {
  // Read the hour when the choices mount (the moment the user reaches this
  // step): in the deep-night window "rest of day" is dropped, since granting
  // screen time until midnight contradicts letting the day go.
  const options = getTimeOptions(new Date().getHours());

  const handleSelect = (seconds: number) => {
    if (!props.isArmed) {
      return;
    }

    props.onSelectTime(seconds);
  };

  return (
    <div
      class="time-selection-wrapper voice-follow-scope"
      // The choices always mount as the sun glides down to rest beneath them,
      // so let it land before the question is spoken. The scope is the wrapper
      // so the way back follows the sentence too.
      style={voiceFollowStyle(TIME_QUESTION, VOICE_REVEAL.SUN_GLIDE_LEAD_MS)}
    >
      <div
        class="time-selection-container"
        classList={{ "is-arming": !props.isArmed }}
      >
        <div class="time-selection-words">
          <VoiceReveal
            class="txtBig interaction-heading"
            text={TIME_QUESTION}
            lead={VOICE_REVEAL.SUN_GLIDE_LEAD_MS}
          />

          <div class="time-options-grid voice-follow">
            <For each={options}>
              {(option) => (
                <Btn
                  plain
                  class="time-option"
                  disabled={!props.isArmed}
                  onClick={() => handleSelect(option.value)}
                >
                  {option.label}
                </Btn>
              )}
            </For>
          </div>

          <Show when={props.onLeave}>
            {(onLeave) => (
              <div class="time-selection-leave voice-follow">
                <Btn
                  plain
                  disabled={!props.isArmed}
                  onClick={() => props.isArmed && onLeave()()}
                >
                  {LEAVE_LABEL}
                </Btn>
              </div>
            )}
          </Show>
        </div>

        {/* The sun's own place on a pause, held free so it can stay there
            (see measureRestingSunAnchor). */}
        <div class="resting-sun-spacer" aria-hidden="true" />
      </div>

      <BackArrow class="voice-follow" onClick={props.onCancel} />
    </div>
  );
};
