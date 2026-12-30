import { getPauseTiming, getReadyCopy } from "./readyCopy";

describe("getReadyCopy", () => {
  it("announces the little sun first while there is a grace period", () => {
    const copy = getReadyCopy("sun", 10);
    expect(copy).toContain("a little sun keeps you company");
    expect(copy).toContain("After about 10 minutes");
  });

  it("promises the pause at opening only without a grace period", () => {
    const copy = getReadyCopy("moon", 0);
    expect(copy).toContain("the moon appears: a moment to pause");
    expect(copy).not.toContain("minute");
  });

  it("uses the singular for one minute", () => {
    expect(getReadyCopy("sun", 1)).toContain("After about 1 minute it");
  });
});

describe("getPauseTiming", () => {
  it("keeps the grace period the user has stored", () => {
    expect(getPauseTiming({ enabled: true, minutes: 5 })).toEqual({
      enabled: true,
      minutes: 5,
    });
  });

  it("remembers the length while the pause comes right away", () => {
    expect(getPauseTiming({ enabled: false, minutes: 15 })).toEqual({
      enabled: false,
      minutes: 15,
    });
  });

  it("reads a missing or empty grace period as right away, offering 10 minutes", () => {
    const rightAway = { enabled: false, minutes: 10 };
    expect(getPauseTiming(undefined)).toEqual(rightAway);
    expect(getPauseTiming({ enabled: true, minutes: 0 })).toEqual(rightAway);
  });
});
