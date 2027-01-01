import {
  AMBIENT_SKY_KEYFRAMES,
  ambientSkyAccentsAt,
  ambientSkyColorsAt,
  ambientSkyGradient,
  ambientSkyLayeredBackground,
  ambientSkyStops,
  duskTargetColorsAt,
  duskTargetGradientAt,
  hexToRgbChannels,
  NIGHT_AFTERGLOW_END_HOUR,
  nightAfterglowAt,
  NIGHT_START_HOUR,
  parseSkyHourParam,
  type SkyColors,
  zenithTargetColorsAt,
} from "./skyTimeline";

describe("skyTimeline", () => {
  describe("ambientSkyColorsAt", () => {
    it("pins the 9:00 morning keyframe to the classic static sky (brand anchor)", () => {
      // These are the --day-sky-base anchors in _variables.scss. If this
      // fails, either the tokens or the keyframe changed without the other.
      expect(ambientSkyColorsAt(9)).toEqual([
        "#82b5ec",
        "#aed0f4",
        "#dbe2f0",
        "#fbdccb",
      ]);
    });

    it("returns exact keyframe colors at every keyframe hour", () => {
      for (const kf of AMBIENT_SKY_KEYFRAMES) {
        expect(ambientSkyColorsAt(kf.hour)).toEqual(kf.colors);
      }
    });

    it("interpolates halfway between adjacent keyframes", () => {
      // dawn c1 #8d9fd4 → morning c1 #82b5ec, midpoint at 7:30
      expect(ambientSkyColorsAt(7.5)[0]).toBe("#88aae0");
    });

    it("never greys on its way between warm and blue", () => {
      for (let hour = 6; hour <= 19; hour += 0.1) {
        const horizon = ambientSkyColorsAt(hour)[3];
        const rgb = [1, 3, 5].map((i) => parseInt(horizon.slice(i, i + 2), 16));
        expect([hour, Math.max(...rgb) - Math.min(...rgb) >= 13]).toEqual([
          hour,
          true,
        ]);
      }
    });

    it("clamps hours outside the light window to its edges", () => {
      const dawn = AMBIENT_SKY_KEYFRAMES[0];
      const dusk = AMBIENT_SKY_KEYFRAMES[AMBIENT_SKY_KEYFRAMES.length - 1];
      expect(ambientSkyColorsAt(3)).toEqual(dawn.colors);
      expect(ambientSkyColorsAt(23)).toEqual(dusk.colors);
    });
  });

  describe("ambientSkyAccentsAt", () => {
    it("pins the 9:00 morning accents to the _variables.scss defaults", () => {
      // These are the --day-zenith-rgb / --day-horizon-glow-rgb defaults in
      // _variables.scss. If this fails, either the tokens or the keyframe
      // changed without the other.
      const morning = ambientSkyAccentsAt(9);
      expect(hexToRgbChannels(morning.zenith)).toBe("130, 181, 236");
      expect(hexToRgbChannels(morning.horizonGlow)).toBe("255, 250, 242");
    });

    it("returns exact accents at every keyframe hour and clamps outside", () => {
      for (const kf of AMBIENT_SKY_KEYFRAMES) {
        expect(ambientSkyAccentsAt(kf.hour)).toEqual(kf.accents);
      }
      expect(ambientSkyAccentsAt(3)).toEqual(AMBIENT_SKY_KEYFRAMES[0].accents);
      expect(ambientSkyAccentsAt(23)).toEqual(
        AMBIENT_SKY_KEYFRAMES[AMBIENT_SKY_KEYFRAMES.length - 1].accents,
      );
    });

    it("interpolates between keyframes like the base colors do", () => {
      // dawn zenith #8d9fd4 → morning zenith #82b5ec, midpoint at 7:30
      expect(ambientSkyAccentsAt(7.5).zenith).toBe("#88aae0");
    });
  });

  describe("drag targets", () => {
    it("keeps the classic sunset all day until the dusk blend starts", () => {
      const classic = ["#4f78bb", "#f49f73", "#ffd36a", "#ef6f63"];
      expect(duskTargetColorsAt(9)).toEqual(classic);
      expect(duskTargetColorsAt(17)).toEqual(classic);
    });

    it("reaches the deep dusk target at the night boundary", () => {
      expect(duskTargetColorsAt(19)).toEqual([
        "#2b3f70",
        "#b0687a",
        "#e69a55",
        "#a94f57",
      ]);
      // and holds it past the boundary (stale light-mode tab)
      expect(duskTargetColorsAt(22)).toEqual(duskTargetColorsAt(19));
    });

    it("blends monotonically toward night between 17:00 and 19:00", () => {
      // top stop darkens: classic #4f78bb → deep dusk #2b3f70
      const red = (c: string) => parseInt(c.slice(1, 3), 16);
      const at17 = red(duskTargetColorsAt(17)[0]);
      const at18 = red(duskTargetColorsAt(18)[0]);
      const at19 = red(duskTargetColorsAt(19)[0]);
      expect(at18).toBeLessThan(at17);
      expect(at19).toBeLessThan(at18);
    });

    it("dims the zenith blue toward evening in the same window", () => {
      expect(zenithTargetColorsAt(12)).toEqual(["#0058c1", "#0a75bc"]);
      expect(zenithTargetColorsAt(19)).toEqual(["#16305f", "#2a4f7d"]);
    });
  });

  describe("gradient builders", () => {
    const RAMP: SkyColors = ["#111111", "#222222", "#333333", "#444444"];

    it("holds both ends of the ambient sky on their anchor colors", () => {
      const stops = ambientSkyStops([
        "#82b5ec",
        "#aed0f4",
        "#dbe2f0",
        "#fbdccb",
      ]);
      expect(stops[0]).toEqual(["#82b5ec", 0]);
      expect(stops[stops.length - 1]).toEqual(["#fbdccb", 100]);
    });

    it("turns the ambient sky gently - no stop reads as a line", () => {
      // How sharply the color turns at each stop: the change of slope, per
      // channel, in code values per 1% of the height. Straight ramps between
      // the anchors turn by up to 1.4 at one stop, which shows as a ridge.
      const rgb = (hex: string) =>
        [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      for (const { colors } of AMBIENT_SKY_KEYFRAMES) {
        const stops = ambientSkyStops(colors);
        for (let i = 1; i < stops.length - 1; i++) {
          const [a, b, c] = [stops[i - 1], stops[i], stops[i + 1]];
          for (const ch of [0, 1, 2]) {
            const before = (rgb(b[0])[ch] - rgb(a[0])[ch]) / (b[1] - a[1]);
            const after = (rgb(c[0])[ch] - rgb(b[0])[ch]) / (c[1] - b[1]);
            expect(Math.abs(after - before)).toBeLessThan(0.7);
          }
        }
      }
    });

    it("builds the ambient gradient from the eased stops", () => {
      expect(ambientSkyGradient(RAMP)).toBe(
        `linear-gradient(to bottom var(--sky-interpolation,), ${ambientSkyStops(
          RAMP,
        )
          .map(([color, at]) => `${color} ${at}%`)
          .join(", ")})`,
      );
    });

    it("builds the dusk gradient with the sunset stop positions", () => {
      expect(duskTargetGradientAt(12)).toBe(
        "linear-gradient(to bottom var(--sky-interpolation,), #4f78bb 0%, #4f78bb 14%, #f49f73 54%, #ffd36a 78%, #ef6f63 100%)",
      );
    });

    it("layers the day sky as bloom, veil, dome, base (mirrors _variables.scss)", () => {
      const bg = ambientSkyLayeredBackground(RAMP, {
        zenith: "#b0d0ec",
        horizonGlow: "#fff0cd",
        cloudShade: "#a3bfe0",
      });
      expect(bg).toBe(
        [
          "radial-gradient(ellipse 90% 32% at 50% 108% var(--sky-interpolation,), rgba(255, 240, 205, 0.65) 0%, rgba(255, 240, 205, 0.3) 48%, transparent 78%)",
          "var(--day-veil)",
          "radial-gradient(ellipse 130% 52% at 50% -14% var(--sky-interpolation,), rgba(176, 208, 236, 0.55) 0%, rgba(176, 208, 236, 0.38) 30%, rgba(176, 208, 236, 0.17) 58%, rgba(176, 208, 236, 0.05) 78%, transparent 96%)",
          ambientSkyGradient(RAMP),
        ].join(", "),
      );
    });
  });

  describe("nightAfterglowAt", () => {
    it("holds the full sunset warmth at the day/night boundary", () => {
      expect(nightAfterglowAt(NIGHT_START_HOUR)).toBe(1);
    });

    it("fades out linearly across the early-night window", () => {
      expect(nightAfterglowAt(19.5)).toBeCloseTo(0.75);
      expect(nightAfterglowAt(20)).toBeCloseTo(0.5);
      expect(nightAfterglowAt(20.5)).toBeCloseTo(0.25);
    });

    it("leaves the deep night, and the small hours, cool", () => {
      expect(nightAfterglowAt(NIGHT_AFTERGLOW_END_HOUR)).toBe(0);
      expect(nightAfterglowAt(23)).toBe(0);
      expect(nightAfterglowAt(0)).toBe(0);
      expect(nightAfterglowAt(3)).toBe(0);
      expect(nightAfterglowAt(5.99)).toBe(0);
    });

    it("is zero by day, so a forced dark theme never opens on a sunset", () => {
      expect(nightAfterglowAt(9)).toBe(0);
      expect(nightAfterglowAt(18.99)).toBe(0);
    });
  });

  describe("hexToRgbChannels", () => {
    it("converts #rrggbb to bare rgb components", () => {
      expect(hexToRgbChannels("#000000")).toBe("0, 0, 0");
      expect(hexToRgbChannels("#ffffff")).toBe("255, 255, 255");
      expect(hexToRgbChannels("#f6dcd2")).toBe("246, 220, 210");
    });
  });

  describe("parseSkyHourParam", () => {
    it("parses fractional hours and HH:MM", () => {
      expect(parseSkyHourParam("?skyHour=17.5")).toBe(17.5);
      expect(parseSkyHourParam("?skyHour=17:30")).toBe(17.5);
      expect(parseSkyHourParam("?skyHour=0")).toBe(0);
    });

    it("returns null when absent or invalid", () => {
      expect(parseSkyHourParam("")).toBeNull();
      expect(parseSkyHourParam("?theme=dark")).toBeNull();
      expect(parseSkyHourParam("?skyHour=abc")).toBeNull();
      expect(parseSkyHourParam("?skyHour=24")).toBeNull();
      expect(parseSkyHourParam("?skyHour=-1")).toBeNull();
    });

    it("rejects malformed HH:MM values", () => {
      expect(parseSkyHourParam("?skyHour=18:")).toBeNull();
      expect(parseSkyHourParam("?skyHour=:30")).toBeNull();
      expect(parseSkyHourParam("?skyHour=12:90")).toBeNull();
      expect(parseSkyHourParam("?skyHour=12:-30")).toBeNull();
      expect(parseSkyHourParam("?skyHour=12:xx")).toBeNull();
    });
  });
});
