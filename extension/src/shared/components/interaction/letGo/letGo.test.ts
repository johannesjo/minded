import {
  LET_GO_LINE,
  LET_GO_REST_MS,
  LET_GO_REVEAL_MAX_MS,
} from "@src/shared/components/interaction/letGo/letGo.const";
import {
  getVoiceWordDelayMs,
  splitVoiceWords,
  VOICE_REVEAL,
} from "@src/shared/components/interaction/voiceReveal/voiceRevealTiming";

import {
  COMPLETION_ANIMATION_CONFIG,
  DRAG_THRESHOLD_PX,
  easeInOut,
} from "@src/shared/components/interaction/sun/sunAnimationUtils";
import { completionYAt } from "@src/shared/components/interaction/sun/sunRelease";

describe("letting go", () => {
  it("sees even the slowest release out of the sky before it speaks", () => {
    // Offsets from the middle of the screen; the sun rests a little below it.
    for (const height of [560, 844, 1080]) {
      const rest = height * 0.25;
      const { travelMs } = COMPLETION_ANIMATION_CONFIG.easing.upward;
      const y = completionYAt(
        LET_GO_REVEAL_MAX_MS / travelMs,
        rest - DRAG_THRESHOLD_PX,
        -height,
        0,
        travelMs,
        easeInOut,
      );
      expect(y).toBeLessThan(-height / 2 - 60);
    }
  });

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
