import {
  isIdleHintEligible,
  shouldShowSunInstructionsOverlay,
} from "./sunInstructionsVisibility";

const base = {
  showSunInstructions: true,
  isCompletionStarted: false,
  showPostSunOverlay: false,
};

describe("shouldShowSunInstructionsOverlay", () => {
  it("shows the instructions on the tap-the-sun step", () => {
    expect(shouldShowSunInstructionsOverlay(base)).toBe(true);
  });

  it("hides them before the step is reached", () => {
    expect(
      shouldShowSunInstructionsOverlay({ ...base, showSunInstructions: false }),
    ).toBe(false);
  });

  // Regression: the instructions overlay used to stay mounted through the
  // time choices, stacked above them, flickering over / stealing taps from
  // the "How long do you want?" options (see predicate docs). It must unmount the
  // moment the post-sun choices/breath overlay is up.
  it("hides them once the post-sun overlay (choices/breath) is showing", () => {
    expect(
      shouldShowSunInstructionsOverlay({ ...base, showPostSunOverlay: true }),
    ).toBe(false);
  });

  it("hides them while the sun's terminal animation runs", () => {
    expect(
      shouldShowSunInstructionsOverlay({ ...base, isCompletionStarted: true }),
    ).toBe(false);
  });
});

describe("isIdleHintEligible", () => {
  const newUser = {
    sunTaps: {},
    mode: "QUESTION" as const,
    isFromDashboard: false,
  };

  it("teaches the gestures to a new user", () => {
    expect(isIdleHintEligible(newUser)).toBe(true);
  });

  it("goes quiet after three completed pauses, counted across days", () => {
    const sunTaps = { "2026-12-20": 1, "2026-12-21": 1 };
    expect(isIdleHintEligible({ ...newUser, sunTaps })).toBe(true);
    expect(
      isIdleHintEligible({
        ...newUser,
        sunTaps: { ...sunTaps, "2026-12-22": 1 },
      }),
    ).toBe(false);
  });

  it("stays away where the gestures mean something else", () => {
    expect(isIdleHintEligible({ ...newUser, isFromDashboard: true })).toBe(
      false,
    );
    expect(isIdleHintEligible({ ...newUser, mode: "SKIP_CHECK_IN" })).toBe(
      false,
    );
    expect(isIdleHintEligible({ ...newUser, mode: "WIND_DOWN_SETTLE" })).toBe(
      false,
    );
  });

  it("waits until the stored data and the mode are known", () => {
    expect(isIdleHintEligible({ ...newUser, sunTaps: undefined })).toBe(false);
    expect(isIdleHintEligible({ ...newUser, mode: undefined })).toBe(false);
  });
});
