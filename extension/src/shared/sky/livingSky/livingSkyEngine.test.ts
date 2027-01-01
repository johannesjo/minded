import { ambientSkyColorsAt, daySkyAt } from "@src/shared/skyTimeline";
import {
  leanPalette,
  LIVING_SKY_CLASS,
  LIVING_SKY_LIT_CLASS,
  livingSkyPalette,
  livingSkySeed,
  setLivingSkyDay,
  setLivingSkyLean,
  showLivingSkyOn,
} from "./livingSkyEngine";
import { SKY_SAMPLES } from "./livingSkyShader";

const DAY = daySkyAt(13);

describe("livingSkyPalette", () => {
  const palette = livingSkyPalette(
    ambientSkyColorsAt(13),
    "#ffffff",
    "#000000",
  );

  it("samples the stylesheet's gradient from top to horizon, in linear light", () => {
    const linear = (v: number) => ((v / 255 + 0.055) / 1.055) ** 2.4;
    const [top, , , horizon] = ambientSkyColorsAt(13);
    expect(palette).toHaveLength(SKY_SAMPLES + 2);
    expect(palette[0][0]).toBeCloseTo(linear(parseInt(top.slice(1, 3), 16)));
    expect(palette[SKY_SAMPLES - 1][2]).toBeCloseTo(
      linear(parseInt(horizon.slice(5, 7), 16)),
    );
  });

  it("carries the clouds' light and shade last", () => {
    expect(palette[SKY_SAMPLES]).toEqual([1, 1, 1]);
    expect(palette[SKY_SAMPLES + 1]).toEqual([0, 0, 0]);
  });

  it("is itself until dragged, and leans all the way with a full drag", () => {
    expect(leanPalette(palette, 0, 0)).toBe(palette);
    const other = livingSkyPalette(ambientSkyColorsAt(6), "#ffffff", "#000000");
    for (const towards of [1, -1]) {
      // Fully leaned, nothing of the hour is left to tell two skies apart.
      const leaned = [palette, other].map((from) =>
        leanPalette(from, towards, 0)
          .flat()
          .map((v) => v.toFixed(6)),
      );
      expect(leaned[0]).toEqual(leaned[1]);
    }
  });
});

describe("livingSkySeed", () => {
  it("holds one sky all day and brings another the next", () => {
    const at = (day: number, hour: number) =>
      livingSkySeed(new Date(2026, 5, day, hour));
    expect(at(21, 0)).toBe(at(21, 23));
    expect(at(22, 0)).not.toBe(at(21, 23));
  });
});

// The suite runs without a DOM, so the few parts the engine touches are stood in
// for here: a root holding one sun, canvases, and the observer that wakes it.
const classList = () => {
  const names = new Set<string>();
  return {
    add: (...added: string[]) => added.forEach((name) => names.add(name)),
    remove: (name: string) => names.delete(name),
    toggle: (name: string, on: boolean) =>
      on ? names.add(name) : names.delete(name),
    contains: (name: string) => names.has(name),
  };
};

describe("the sky on a surface", () => {
  const sun = {
    x: 195,
    parentElement: null,
    contains: () => false,
    getBoundingClientRect: () => ({ x: sun.x, y: 780, width: 40, height: 40 }),
  };
  let draws: number;
  let powers: number[];
  let hasWebGl: boolean;
  let root: ReturnType<typeof makeRoot>;
  let stops: (() => void)[];
  let report: (mutations: { target: unknown }[]) => void;

  const makeRoot = () => ({
    classList: classList(),
    querySelectorAll: () => [sun],
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  const gl = new Proxy(
    {
      drawArrays: () => draws++,
      getExtension: () => null,
      getUniformLocation: (_program: unknown, name: string) => name,
      uniform1f: (name: string, value: number) => {
        if (name === "uPower") powers.push(value);
      },
    },
    {
      get: (target, name) =>
        Reflect.has(target, name) ? Reflect.get(target, name) : () => ({}),
    },
  );
  const makeCanvas = () => ({
    classList: classList(),
    offsetWidth: 390,
    offsetHeight: 844,
    closest: () => root,
    addEventListener: () => {},
    removeEventListener: () => {},
    getContext: (kind: string) =>
      kind === "2d" ? { drawImage: () => {} } : hasWebGl ? gl : null,
  });
  const show = () => {
    const canvas = makeCanvas();
    stops.push(showLivingSkyOn(canvas as unknown as HTMLCanvasElement));
    return canvas;
  };
  const settle = () => jest.advanceTimersByTime(3000);

  const STAND_INS = {
    WebGLRenderingContext: class {},
    window: {
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
      clearTimeout: (id?: NodeJS.Timeout) => clearTimeout(id),
    },
    document: {
      createElement: makeCanvas,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    getComputedStyle: () => ({ opacity: "1" }),
    // A frame is stamped with when it began, a little before its callbacks run.
    requestAnimationFrame: (run: (now: number) => void) =>
      setTimeout(() => run(performance.now() - 5), 16),
    cancelAnimationFrame: (id: NodeJS.Timeout) => clearTimeout(id),
    MutationObserver: class {
      constructor(callback: typeof report) {
        report = callback;
      }
      observe() {}
      disconnect() {}
    },
  };
  const replaced = Object.keys(STAND_INS).map(
    (name) =>
      [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );

  beforeEach(() => {
    jest.useFakeTimers();
    for (const [name, value] of Object.entries(STAND_INS)) {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    }
    draws = 0;
    powers = [];
    hasWebGl = true;
    stops = [];
    root = makeRoot();
    sun.x = 195;
    setLivingSkyDay(DAY, 0, new Date(2026, 5, 21));
  });

  afterEach(() => {
    setLivingSkyLean(0);
    stops.forEach((stop) => stop());
    settle();
    setLivingSkyDay(null);
    jest.useRealTimers();
    for (const [name, before] of replaced) {
      if (before) Object.defineProperty(globalThis, name, before);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  it("draws nothing more once the sun rests", () => {
    const canvas = show();
    settle();
    expect(draws).toBeGreaterThan(0);
    expect(canvas.classList.contains(LIVING_SKY_LIT_CLASS)).toBe(true);
    expect(root.classList.contains(LIVING_SKY_CLASS)).toBe(true);

    const atRest = draws;
    jest.advanceTimersByTime(60_000);
    expect(draws).toBe(atRest);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("follows the sun when it moves, then rests again", () => {
    show();
    settle();
    const atRest = draws;

    sun.x = 260;
    report([{ target: sun }]);
    settle();
    expect(draws).toBeGreaterThan(atRest);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("only ever lights up while the disc moves ahead of it in the same frame", () => {
    // Each move wakes the sky just before the frame that draws it; the clock
    // once ran backwards there, and the light eased down into deep blue.
    let moves = 60;
    const move = () => {
      sun.x += 1;
      report([{ target: sun }]);
      if (--moves > 0) requestAnimationFrame(move);
    };
    requestAnimationFrame(move);
    show();
    settle();
    expect(powers.length).toBeGreaterThan(30);
    expect(powers).toEqual([...powers].sort((a, b) => a - b));
    expect(powers[0]).toBeGreaterThanOrEqual(0);
    expect(powers[powers.length - 1]).toBe(1);
  });

  it("does not wake for anything but the sun", () => {
    show();
    settle();
    report([{ target: { contains: () => false } }]);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("eases a dropped drag home instead of snapping", () => {
    show();
    settle();
    setLivingSkyLean(1);
    settle();
    const leaned = draws;
    setLivingSkyLean(0);
    settle();
    expect(draws - leaned).toBeGreaterThan(5);
  });

  it("opens a second surface on the picture the first one shows", () => {
    show();
    settle();
    expect(show().classList.contains(LIVING_SKY_LIT_CLASS)).toBe(true);
  });

  it("leaves the night alone", () => {
    const canvas = show();
    settle();
    setLivingSkyDay(null);
    const byDay = draws;
    settle();
    expect(draws).toBe(byDay);
    expect(canvas.classList.contains(LIVING_SKY_LIT_CLASS)).toBe(false);
    expect(root.classList.contains(LIVING_SKY_CLASS)).toBe(false);
  });

  it("leaves the plain sky standing where WebGL is missing", () => {
    hasWebGl = false;
    const canvas = show();
    settle();
    expect(canvas.classList.contains(LIVING_SKY_LIT_CLASS)).toBe(false);
    expect(root.classList.contains(LIVING_SKY_CLASS)).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });
});
