import {
  LET_GO_LINE,
  LET_GO_REST_MS,
} from "@src/shared/components/interaction/letGo/letGo.const";
import {
  getVoiceWordDelayMs,
  splitVoiceWords,
  VOICE_REVEAL,
} from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";

describe("letting go", () => {
  it("lets the line stand a moment once it is spoken, then leaves by itself", () => {
    const count = splitVoiceWords(LET_GO_LINE).length;
    const spokenMs =
      getVoiceWordDelayMs(count - 1, count) + VOICE_REVEAL.WORD_MS;
    expect(LET_GO_REST_MS - spokenMs).toBeGreaterThanOrEqual(1000);
    expect(LET_GO_REST_MS).toBeLessThanOrEqual(4000);
  });

  it("asks nothing", () => {
    expect(LET_GO_LINE).not.toContain("?");
  });
});
