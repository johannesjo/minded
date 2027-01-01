import { moonPhaseAt, type MoonPhase } from "./lunarPhase";
import { moonHaloLeanFor, moonShadowLayerFor } from "./moonShadow";

const phase = (cycle: number): MoonPhase => ({
  cycle,
  illumination: (1 - Math.cos(2 * Math.PI * cycle)) / 2,
  isWaxing: cycle < 0.5,
});
const isMirrored = (layer: string) => layer.includes("matrix(-1 0 0 1 100 0)");
const terminator = (layer: string) =>
  layer
    .match(/A([\d.]+),50 0 0 ([01]) 50,0/)!
    .slice(1)
    .map(Number);

describe("moonShadowLayerFor", () => {
  it("draws no shadow at full moon", () => {
    expect(moonShadowLayerFor(phase(0.5))).toBe("none");
    expect(
      moonShadowLayerFor(moonPhaseAt(new Date("2025-09-07T18:09:00Z"))),
    ).toBe("none");
  });

  it("keeps the new moon a visible, earthshine-lit disc - never a hole", () => {
    const layer = moonShadowLayerFor(phase(0));
    expect(layer).toContain("opacity='0.94'");
    // The terminator spans the whole disc: rx 50, bulging into the lit side.
    expect(terminator(layer)).toEqual([50, 0]);
  });

  it("closes the lit side's clear margin at new moon, so no step at the poles", () => {
    const limb = (layer: string) =>
      Number(layer.match(/A([\d.]+),50 0 0 1 50,100/)![1]);
    // The limb arc and the terminator coincide: nothing past the rim is clear.
    expect(limb(moonShadowLayerFor(phase(0)))).toBe(50);
    expect(limb(moonShadowLayerFor(phase(0.1)))).toBeGreaterThan(50);
    expect(limb(moonShadowLayerFor(phase(0.4)))).toBe(70);
  });

  it("bulges the terminator into the light for a crescent, away for a gibbous", () => {
    expect(terminator(moonShadowLayerFor(phase(0.1)))[1]).toBe(0);
    expect(terminator(moonShadowLayerFor(phase(0.4)))[1]).toBe(1);
  });

  it("has a straight terminator at the quarters", () => {
    expect(terminator(moonShadowLayerFor(phase(0.25)))[0]).toBe(0);
    expect(terminator(moonShadowLayerFor(phase(0.75)))[0]).toBe(0);
  });

  it("lights the right side waxing and the left side waning (north)", () => {
    expect(isMirrored(moonShadowLayerFor(phase(0.2)))).toBe(false);
    expect(isMirrored(moonShadowLayerFor(phase(0.8)))).toBe(true);
  });

  it("flips left-right in the southern hemisphere", () => {
    expect(isMirrored(moonShadowLayerFor(phase(0.2), true))).toBe(true);
    expect(isMirrored(moonShadowLayerFor(phase(0.8), true))).toBe(false);
  });

  it("leans the light down toward the sun, on either side", () => {
    // The lean is applied before the mirror, so it flips with it.
    expect(moonShadowLayerFor(phase(0.2))).toContain(
      "transform='rotate(22 50 50)'",
    );
    expect(moonShadowLayerFor(phase(0.8))).toContain(
      "transform='matrix(-1 0 0 1 100 0) rotate(22 50 50)'",
    );
  });

  it("has an edge, soft but there, and a wide falloff over the lit side", () => {
    const blurOf = (opacity: string) => {
      const layer = moonShadowLayerFor(phase(0.3));
      const id = layer.match(
        new RegExp(`opacity='${opacity}' filter='url\\(%23(\\w)\\)'`),
      )![1];
      return Number(
        layer.match(new RegExp(`id='${id}'.*?stdDeviation='([\\d.]+)'`))![1],
      );
    };
    expect(blurOf("0.94")).toBeGreaterThan(0.5);
    expect(blurOf("0.94")).toBeLessThan(2.5);
    expect(blurOf("0.55")).toBeGreaterThan(5);
  });

  it("is a well-formed CSS url() with every # escaped", () => {
    const layer = moonShadowLayerFor(phase(0.3));
    expect(layer.startsWith('url("data:image/svg+xml;utf8,<svg')).toBe(true);
    expect(layer.endsWith('</svg>")')).toBe(true);
    expect(layer).not.toContain("#");
  });
});

describe("the moon's night side", () => {
  const fill = (layer: string) =>
    layer
      .match(/fill='rgb\((\d+),(\d+),(\d+)\)'/)!
      .slice(1)
      .map(Number);

  it("is the night sky's blue, and lighter while the sky still is", () => {
    const night = fill(moonShadowLayerFor(phase(0.3)));
    const blueHour = fill(moonShadowLayerFor(phase(0.3), false, 1));
    expect(night).toEqual([0x14, 0x27, 0x4b]);
    blueHour.forEach((v, i) => expect(v).toBeGreaterThan(night[i]));
  });
});

describe("moonHaloLeanFor", () => {
  it("leans the glow to the lit side, and down toward the sun", () => {
    const waxing = moonHaloLeanFor(phase(0.25));
    const waning = moonHaloLeanFor(phase(0.75));
    expect(waxing.x).toBeGreaterThan(4);
    expect(waxing.y).toBeGreaterThan(0);
    expect(waning).toEqual({ ...waxing, x: -waxing.x });
    expect(moonHaloLeanFor(phase(0.25), true)).toEqual(waning);
  });

  it("keeps the dark limb of a crescent dark, and every lit one bright", () => {
    // Where the glow's own edge stands beyond the disc's, before its blur.
    const reach = (cycle: number, side: 1 | -1) => {
      const { x, y, tuck } = moonHaloLeanFor(phase(cycle));
      return side * Math.hypot(x, y) - tuck;
    };
    for (const cycle of [0.08, 0.12, 0.18]) {
      expect(reach(cycle, -1)).toBeLessThan(-18);
      expect(reach(cycle, 1)).toBeGreaterThan(0);
    }
    // All but the whole halo stands at new moon: there is nothing else to find.
    expect(reach(0, 1)).toBeGreaterThan(-3);
    expect(reach(0.5, 1)).toBeCloseTo(0);
  });

  it("rings the disc evenly when it is all lit, or not lit at all", () => {
    for (const cycle of [0, 0.5]) {
      const { x, y } = moonHaloLeanFor(phase(cycle));
      expect(Math.abs(x)).toBe(0);
      expect(Math.abs(y)).toBe(0);
    }
  });
});
