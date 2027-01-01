import { SKY_CUES, isZoneTooWideForSkyCues, skyCueAt } from "./skyCues";

const BERLIN = { lat: 52.5, lon: 13.4 };
const SYDNEY = { lat: -33.9, lon: 151.2 };
const at = (iso: string, place = BERLIN) =>
  skyCueAt(new Date(iso), place)?.cue ?? null;

describe("skyCues", () => {
  it("follows a winter day in Berlin from first light to the stars", () => {
    expect(at("2027-01-05T04:00:00Z")).toBe(
      "See if you can find one real star.",
    );
    expect(at("2027-01-05T07:10:00Z")).toBe(
      "Notice the light coming into the sky.",
    );
    expect(at("2027-01-05T14:30:00Z")).toBe("Look at the light right now.");
    expect(at("2027-01-05T15:50:00Z")).toBe(
      "Notice the light leaving the sky.",
    );
    expect(at("2027-01-05T20:00:00Z")).toBe(
      "See if you can find one real star.",
    );
  });

  it("says nothing of an ordinary midday", () => {
    expect(at("2027-06-21T11:00:00Z")).toBeNull();
    expect(at("2027-06-21T02:00:00Z", SYDNEY)).toBeNull();
  });

  it("speaks of the moon only when it is bright and high", () => {
    const moon = "The real moon is up. See if you can find it.";
    // Full on 22 January 2027: high over Berlin late that evening, still low
    // in the east at dusk - and new two weeks earlier.
    expect(at("2027-01-22T22:00:00Z")).toBe(moon);
    expect(at("2027-01-22T16:20:00Z")).not.toBe(moon);
    expect(at("2027-01-07T22:00:00Z")).not.toBe(moon);
    // Full again on 18 July, when the moon keeps as low as the winter sun.
    expect(at("2027-07-18T22:30:00Z")).not.toBe(moon);
    // The same night it stands high in a southern winter.
    expect(at("2027-07-18T13:00:00Z", SYDNEY)).toBe(moon);
  });

  it("promises no stars in a summer night that never gets dark", () => {
    for (let minutes = 0; minutes < 24 * 60; minutes += 10) {
      const date = new Date(Date.UTC(2027, 5, 21, 0, minutes));
      expect(skyCueAt(date, BERLIN)?.cue ?? "").not.toMatch(/star/);
    }
  });

  it("keeps quiet where one clock spans hours of sunlight", () => {
    expect(isZoneTooWideForSkyCues("Asia/Shanghai")).toBe(true);
    expect(isZoneTooWideForSkyCues("Europe/Berlin")).toBe(false);
  });

  it("never claims what the weather or a ceiling could make untrue", () => {
    for (const { cue, done } of SKY_CUES) {
      expect(cue.length).toBeLessThanOrEqual(70);
      expect(`${cue} ${done}`).not.toMatch(
        /you (can )?see (it|the)|beautiful/i,
      );
    }
  });
});
