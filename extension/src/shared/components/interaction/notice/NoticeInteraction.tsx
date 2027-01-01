import { createSignal, JSX } from "solid-js";
import {
  NOTICE_CUES,
  type NoticeCue,
} from "@src/shared/components/interaction/notice/notice.const";
import { KeepMoment } from "@src/shared/components/interaction/keepMoment/KeepMoment";
import { getSkyCueNow } from "@src/shared/addWrapperClasses";
import { getRndEntry } from "@src/util/getRndEntry";
import Btn from "@src/shared/components/ui/Btn";
import { VoiceReveal } from "@src/shared/components/interaction/voiceReveal/VoiceReveal";
import { voiceFollowStyle } from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";

interface NoticeProps {
  onSuccess: () => void;
  onSkip: () => void;
  onCancelCountdown: () => void;
  /**
   * Pin a specific cue instead of picking at random. Set when the interaction is
   * opened from the home-screen widget so we land on the exact line the widget
   * was showing (see RouteCmp's `widgetLine`).
   */
  cue?: NoticeCue;
}

/**
 * Now and then the cue comes from outside: something true of the real sky this
 * very minute. Only now and then, or every winter evening would bring the same.
 */
const SKY_CUE_PROBABILITY = 1 / 3;
const pickCue = (): NoticeCue =>
  (Math.random() < SKY_CUE_PROBABILITY && getSkyCueNow()) ||
  getRndEntry(NOTICE_CUES);

/**
 * A "notice → tap" micro-action: one embodied or sensory anchor in the present
 * moment ("Feel both feet on the floor"), confirmed with a single tap.
 *
 * Where ACTION_ADVICE is a passive "How about…" suggestion you read and leave,
 * this invites a small thing to *do* right now and waits for the doing - a
 * gentler, quicker alternative to typing a reflection. It asks nothing it can't
 * observe and offers nothing to score, so it stays inside minded's bar for what
 * we put in front of the user.
 */
export const NoticeInteraction = (props: NoticeProps): JSX.Element => {
  // One cue per mount: the widget's exact line when opened from it, otherwise
  // varied across interventions and stable within this one.
  const [cue] = createSignal(props.cue ?? pickCue());

  return (
    <div
      id="minded-6622-notice"
      class="notice-interaction voice-follow-scope"
      style={voiceFollowStyle(cue().cue)}
      onmousemove={props.onCancelCountdown}
    >
      <VoiceReveal class="txtBig interaction-heading" text={cue().cue} />
      <KeepMoment
        cue={cue().cue}
        isOffered={!!cue().isOutward}
        onOpen={props.onCancelCountdown}
        onKept={props.onSuccess}
      >
        <Btn voice class="voice-follow" onClick={props.onSuccess}>
          {cue().done}
        </Btn>
      </KeepMoment>
    </div>
  );
};

export default NoticeInteraction;
