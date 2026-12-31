import { createRoot } from "solid-js";
import {
  createCompanionTouch,
  drawnBy,
  fingerFor,
  isTap,
  LIGHT_REACH,
  lightLean,
  TAP_MAX_MS,
  TAP_SLOP_PX,
  TETHER_PX,
} from "./companionTouch";
import { readTouchTranslate } from "./sunGeometry";

describe("touching the resting sun", () => {
  it("gives at once, then grows heavier, and never leaves its tether", () => {
    expect(drawnBy({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(drawnBy({ x: 0, y: -2 }).y).toBeCloseTo(-2, 0);
    let last = 0;
    let lastStep = Infinity;
    for (const d of [50, 100, 150, 200, 250]) {
      const drawn = -drawnBy({ x: 0, y: -d }).y;
      expect(drawn).toBeGreaterThan(last);
      expect(drawn - last).toBeLessThan(lastStep);
      lastStep = drawn - last;
      last = drawn;
    }
    expect(drawnBy({ x: 9000, y: 0 }).x).toBeLessThan(TETHER_PX);
  });

  it("is caught mid-flight without a jump", () => {
    const at = { x: 21, y: -34 };
    const back = drawnBy(fingerFor(at));
    expect(back.x).toBeCloseTo(at.x);
    expect(back.y).toBeCloseTo(at.y);
    // Carried past the tether by a toss: still a finite, sane grab.
    expect(fingerFor({ x: 0, y: -TETHER_PX * 1.4 }).y).toBeGreaterThan(-9000);
  });

  it("only ever opens the pause for a plain tap", () => {
    expect(isTap(0, 90)).toBe(true);
    expect(isTap(TAP_SLOP_PX, TAP_MAX_MS)).toBe(true);
    expect(isTap(TAP_SLOP_PX + 1, 90)).toBe(false);
    expect(isTap(0, TAP_MAX_MS + 1)).toBe(false);
  });

  it("leans the light toward the finger but keeps it with the sun", () => {
    expect(lightLean({ x: 0, y: 0 }, 40)).toEqual({ x: 0, y: 0 });
    expect(lightLean({ x: 0, y: -30 }, 40).y).toBeLessThan(0);
    expect(lightLean({ x: 4000, y: 0 }, 40).x).toBeLessThan(LIGHT_REACH);
    expect(lightLean({ x: 30, y: 0 }, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe("tap or play", () => {
  const HOME = { left: 175, top: 780, width: 40, height: 40 };
  let frames: ((now: number) => void)[] = [];
  let now = 0;
  const realRaf = global.requestAnimationFrame;
  const realCancel = global.cancelAnimationFrame;

  const runFrames = (count: number) => {
    for (let i = 0; i < count; i++) {
      now += 16;
      const due = frames;
      frames = [];
      due.forEach((frame) => frame(now));
    }
  };

  beforeEach(() => {
    now = 1000;
    frames = [];
    jest.spyOn(performance, "now").mockImplementation(() => now);
    global.requestAnimationFrame = (frame) => frames.push(frame);
    global.cancelAnimationFrame = () => {
      frames = [];
    };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    global.requestAnimationFrame = realRaf;
    global.cancelAnimationFrame = realCancel;
  });

  const setup = () => {
    const vars = new Map<string, string>();
    const slot = {
      style: {
        setProperty: (name: string, value: string) => vars.set(name, value),
        removeProperty: (name: string) => vars.delete(name),
        getPropertyValue: (name: string) => vars.get(name) ?? "",
      },
      firstElementChild: { getBoundingClientRect: () => HOME },
    } as unknown as HTMLElement;
    const target = { getBoundingClientRect: () => HOME };
    const isTouched = jest.fn();
    const touch = createRoot(() =>
      createCompanionTouch({
        getSlot: () => slot,
        onTouchedChange: isTouched,
        prefersReducedMotion: () => false,
      }),
    );
    const at = (x: number, y: number) =>
      ({
        pointerId: 1,
        button: 0,
        clientX: 195 + x,
        clientY: 800 + y,
        timeStamp: now,
        currentTarget: target,
      }) as unknown as PointerEvent;
    /** One press; returns whether its click may open the pause. */
    const press = (moves: [number, number][], heldFrames = 2) => {
      touch.handlers.onPointerDown(at(0, 0));
      for (const [x, y] of moves) {
        touch.handlers.onPointerMove(at(x, y));
        runFrames(1);
      }
      runFrames(heldFrames);
      const [x, y] = moves[moves.length - 1] ?? [0, 0];
      touch.handlers.onPointerUp(at(x, y));
      return !touch.isPlayClick({ detail: 1, timeStamp: now } as MouseEvent);
    };
    const offset = () => readTouchTranslate(slot);
    return { touch, press, at, offset, vars, isTouched };
  };

  it("opens for a tap", () => {
    const { press, vars, isTouched } = setup();
    expect(press([])).toBe(true);
    expect(isTouched.mock.calls).toEqual([[true], [false]]);
    expect(vars.get("--sun-touch")).toBe("0");
  });

  it("does not open for a drag, and eases exactly home", () => {
    const { press, offset, vars } = setup();
    expect(
      press([
        [10, -40],
        [20, -80],
      ]),
    ).toBe(false);
    expect(offset().y).toBeLessThan(-20);
    runFrames(120);
    expect(vars.has("translate")).toBe(false);
  });

  it("does not open for a finger that only rested", () => {
    expect(setup().press([], 45)).toBe(false);
  });

  it("does not open when a sun on its way home is caught, then does", () => {
    const { press } = setup();
    press([
      [0, -60],
      [0, -120],
    ]);
    runFrames(2);
    expect(press([])).toBe(false);
    runFrames(120);
    expect(press([])).toBe(true);
  });

  it("lets go when the sun is called away, and keyboards always open", () => {
    const { touch, at, offset } = setup();
    touch.handlers.onPointerDown(at(0, 0));
    touch.handlers.onPointerMove(at(0, -80));
    runFrames(2);
    touch.release();
    runFrames(120);
    expect(offset()).toEqual({ x: 0, y: 0 });
    expect(touch.isPlayClick({ detail: 0, timeStamp: now } as MouseEvent)).toBe(
      false,
    );
  });
});
