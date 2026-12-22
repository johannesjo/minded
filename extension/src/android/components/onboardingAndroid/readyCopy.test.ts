import { getReadyCopy } from "./readyCopy";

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
