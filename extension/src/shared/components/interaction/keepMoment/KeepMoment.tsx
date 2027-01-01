import { createSignal, JSX, onCleanup, Show } from "solid-js";
import Btn from "@src/shared/components/ui/Btn";
import { InputWithSend } from "@src/shared/components/ui/InputWithSend";
import { saveAnswer } from "@src/dataInterface/commonSyncDataInterface";
import {
  getVoiceFollowDelayMs,
  splitVoiceWords,
} from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";
import {
  createKeptMoment,
  isKeepable,
  KEPT_MOMENT_MAX_LENGTH,
} from "@src/shared/data/keptMoments";

/**
 * The offer arrives only once there was time to notice something, so whoever
 * moves straight on never meets it.
 */
const OFFER_AFTER_MS = 4000;
/** Keep in sync with --dur-quick, the line's fade in KeepMoment.scss. */
const LINE_FADE_MS = 180;

/**
 * "keep this moment": whoever lingers over a cue that points at something out
 * there may keep it in one line (see keptMoments.ts). An offer, never a
 * question - nothing waits for it, and nothing is different for having passed
 * it by.
 *
 * Wraps the choices that already stand under the cue; the line to write takes
 * their place, and leaving it empty brings them back.
 */
export const KeepMoment = (props: {
  /** The cue the offer follows, which sets when it arrives. */
  cue: string;
  isOffered: boolean;
  onOpen?: () => void;
  /** Left without writing. */
  onClose?: () => void;
  /** Stored. */
  onKept: () => void;
  children: JSX.Element;
}): JSX.Element => {
  const [getIsWriting, setIsWriting] = createSignal(false);
  const [getHasLine, setHasLine] = createSignal(false);
  const [getIsKept, setIsKept] = createSignal(false);
  let lineFade: number | undefined;
  onCleanup(() => window.clearTimeout(lineFade));

  const offerDelayMs = () =>
    getVoiceFollowDelayMs(splitVoiceWords(props.cue).length) + OFFER_AFTER_MS;

  const open = () => {
    window.clearTimeout(lineFade);
    setHasLine(true);
    setIsWriting(true);
    props.onOpen?.();
  };

  const close = () => {
    setIsWriting(false);
    lineFade = window.setTimeout(() => setHasLine(false), LINE_FADE_MS);
  };

  const closeIfEmpty = (txt: string) => {
    if (!getIsWriting() || txt.trim()) return;
    close();
    props.onClose?.();
  };

  const keep = async (txt: string) => {
    if (!isKeepable(txt)) return;
    try {
      await saveAnswer(createKeptMoment(txt));
    } catch (e) {
      // The data layer already said it wasn't stored. Stay, with the line
      // intact - moving on would pretend it was kept.
      console.error("Keeping the moment failed - staying on the line", e);
      return;
    }
    setIsKept(true);
    close();
    props.onKept();
  };

  return (
    <div class="keep-moment" classList={{ "is-writing": getIsWriting() }}>
      <div class="keep-moment-choices">
        {props.children}
        <Show when={props.isOffered}>
          <Show
            when={!getIsKept()}
            fallback={
              <div class="keep-moment-kept" role="status">
                kept
              </div>
            }
          >
            <Btn
              plain
              voice
              class="voice-follow"
              style={{ "--voice-follow-delay": `${offerDelayMs()}ms` }}
              onClick={open}
            >
              keep this moment
            </Btn>
          </Show>
        </Show>
      </div>
      <Show when={getHasLine()}>
        <div class="keep-moment-line">
          <InputWithSend
            reflective
            autoGrow
            isAutoFocus
            rows={1}
            aria-label="A moment to keep"
            placeholder="what you noticed…"
            maxLength={KEPT_MOMENT_MAX_LENGTH}
            isSubmitReady={isKeepable}
            onBlur={closeIfEmpty}
            onSubmit={keep}
          />
        </div>
      </Show>
    </div>
  );
};
