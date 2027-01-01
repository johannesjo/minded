import {
  anchorPointForSettle,
  DEFAULT_ANCHOR_Y_RATIO,
  DEFAULT_REST_SCALE,
  discCentreAt,
  parseRenderedTranslate,
  readTouchTranslate,
  restScaleForSettle,
} from "./sunGeometry";

const viewport = { width: 400, height: 800 };

describe("sunGeometry", () => {
  describe("parseRenderedTranslate", () => {
    it("reads the translate a previous frame wrote", () => {
      expect(
        parseRenderedTranslate("translate(12.5px, -3px) scale(0.8)"),
      ).toEqual({ x: 12.5, y: -3 });
    });
    it("reads the exponent a browser writes for a tiny offset", () => {
      const { x, y } = parseRenderedTranslate(
        "translate(7.62939e-06px, -771.139px) scale(0.44)",
      )!;
      expect(x).toBeCloseTo(0);
      expect(y).toBe(-771.139);
    });
    it("is null when no translate is set", () => {
      expect(parseRenderedTranslate("")).toBeNull();
      expect(parseRenderedTranslate("scale(1)")).toBeNull();
    });
  });

  describe("anchorPointForSettle", () => {
    it("defaults to centred x and the default y ratio", () => {
      expect(anchorPointForSettle({}, viewport)).toEqual({
        x: 200,
        y: 800 * DEFAULT_ANCHOR_Y_RATIO,
      });
    });
    it("lets a fixed px x win over centring, and a ratio x win over px", () => {
      expect(anchorPointForSettle({ anchorXPx: 40 }, viewport).x).toBe(40);
      expect(
        anchorPointForSettle({ anchorXPx: 40, anchorXRatio: 0.25 }, viewport).x,
      ).toBe(100);
    });
    it("resolves y from the bottom, then the top, then the ratio", () => {
      expect(
        anchorPointForSettle({ anchorYPxFromBottom: 44 }, viewport).y,
      ).toBe(756);
      expect(anchorPointForSettle({ anchorYPxFromTop: 30 }, viewport).y).toBe(
        30,
      );
      expect(
        anchorPointForSettle(
          { anchorYPxFromBottom: 44, anchorYPxFromTop: 30 },
          viewport,
        ).y,
      ).toBe(756);
      expect(anchorPointForSettle({ anchorYRatio: 0.5 }, viewport).y).toBe(400);
    });
  });

  describe("restScaleForSettle", () => {
    it("pins a disc diameter to a scale of the base disc", () => {
      expect(restScaleForSettle({ discPx: 30, scale: 0.5 }, 120)).toBe(0.25);
    });
    it("falls back to the settle's scale, then the default", () => {
      expect(restScaleForSettle({ scale: 0.5 }, 120)).toBe(0.5);
      expect(restScaleForSettle({}, 120)).toBe(DEFAULT_REST_SCALE);
    });
  });

  describe("a finger holding the slot", () => {
    it("reads back only a move that is really on screen", () => {
      const el = (translate: string) =>
        ({
          style: { getPropertyValue: () => translate },
        }) as unknown as HTMLElement;
      expect(readTouchTranslate(el("12.5px -30px"))).toEqual({
        x: 12.5,
        y: -30,
      });
      // The browser drops a zero y when it serialises.
      expect(readTouchTranslate(el("12px"))).toEqual({ x: 12, y: 0 });
      expect(readTouchTranslate(el(""))).toEqual({ x: 0, y: 0 });
      expect(readTouchTranslate(null)).toEqual({ x: 0, y: 0 });
    });

    it("never moves where the disc thinks its base is", () => {
      const disc = (touch: string, x: number, y: number) =>
        ({
          style: { transform: "translate(10px, 300px) scale(0.5)" },
          parentElement: { style: { getPropertyValue: () => touch } },
          getBoundingClientRect: () => ({
            left: x - 20,
            top: y - 20,
            width: 40,
            height: 40,
          }),
        }) as unknown as HTMLElement;
      const zero = { x: 0, y: 0 };
      const base = discCentreAt(disc("", 205, 722), zero, zero);
      expect(base).toEqual({ x: 195, y: 422 });
      expect(discCentreAt(disc("8px -30px", 213, 692), zero, zero)).toEqual(
        base,
      );
    });
  });
});
