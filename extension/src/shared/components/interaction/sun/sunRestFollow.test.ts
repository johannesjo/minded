import { createRestFollow, isSameRest } from "./sunRestFollow";
import {
  sunCompanionSettle,
  sunInteractiveSettle,
  sunRestingSettle,
} from "./sunSettle";

const FRAME_MS = 16;
const TALL = 800;
const LOW = 500;
/** The companion's rest: this far above the bottom edge. */
const REST_FROM_BOTTOM = 60;

const named = (tagName: string, type = "text") =>
  Object.assign(new EventTarget(), { tagName, type });

/**
 * A disc whose base is the middle of the viewport, as in the app shell, on a
 * clock and a viewport the test moves by hand.
 */
const setup = ({ isReducedMotion = false, isHeld = false } = {}) => {
  const win = Object.assign(new EventTarget(), {
    innerWidth: 400,
    innerHeight: TALL,
  });
  let now = 1000;
  let frames = new Map<number, (t: number) => void>();
  let frameId = 0;
  Object.assign(globalThis, {
    window: win,
    requestAnimationFrame: (cb: (t: number) => void) => {
      frames.set(++frameId, cb);
      return frameId;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  jest.spyOn(performance, "now").mockImplementation(() => now);

  const base = () => win.innerHeight / 2;
  const rest = () => ({ x: 0, y: base() - REST_FROM_BOTTOM });
  let offset = rest();
  const onRested = jest.fn();
  const follow = createRestFollow({
    isAtRest: () => !isHeld,
    isReducedMotion: () => isReducedMotion,
    getOffset: () => offset,
    getRestOffset: rest,
    centreAt: (o) => ({ x: o.x, y: base() + o.y }),
    place: (o) => (offset = o),
    onRested,
  });
  const root = new EventTarget();
  const stop = follow.listen(root);
  const fire = (type: string, target: EventTarget) => {
    const ev = new Event(type);
    Object.defineProperty(ev, "target", { value: target });
    root.dispatchEvent(ev);
  };
  const y = () => base() + offset.y;
  return {
    follow,
    stop,
    onRested,
    y,
    restY: () => win.innerHeight - REST_FROM_BOTTOM,
    focus: (target: EventTarget = named("TEXTAREA")) => fire("focusin", target),
    blur: () => fire("focusout", named("TEXTAREA")),
    wait: (ms: number) => (now += ms),
    resize: (height: number, width = win.innerWidth) => {
      win.innerHeight = height;
      win.innerWidth = width;
      win.dispatchEvent(new Event("resize"));
    },
    /** Measured by a host that heard of the resize first. */
    resizeUnheard: (height: number) => (win.innerHeight = height),
    frame: () => {
      now += FRAME_MS;
      const due = frames;
      frames = new Map();
      due.forEach((cb) => cb(now));
      return y();
    },
  };
};

type Stage = ReturnType<typeof setup>;
const play = (s: Stage, count: number) =>
  Array.from({ length: count }, () => s.frame());
const steps = (path: number[]) => path.slice(1).map((v, i) => v - path[i]);

afterEach(() => jest.restoreAllMocks());

describe("createRestFollow", () => {
  it("moves with the keyboard and is home soon after it", () => {
    const s = setup();
    s.focus();
    const path = [s.y()];
    const lag: number[] = [];
    // Android resizes the page on every frame of the keyboard's way.
    for (let i = 1; i <= 17; i++) {
      s.resize(TALL + ((LOW - TALL) * i) / 17);
      path.push(s.frame());
      lag.push(s.y() - s.restY());
    }
    // Under way while the keyboard is, not waiting for it to be done.
    expect(path[0] - path[path.length - 1]).toBeGreaterThan((TALL - LOW) / 2);
    expect(Math.max(...lag)).toBeLessThan(110);
    path.push(...play(s, 25));
    expect(s.y()).toBeCloseTo(s.restY(), 0);
    // One way only, and never a jolt.
    steps(path).forEach((d) => {
      expect(d).toBeLessThanOrEqual(0);
      expect(d).toBeGreaterThan(-25);
    });
  });

  it("eases a resize that comes in one jump, both ways", () => {
    const s = setup();
    s.focus();
    for (const height of [LOW, TALL]) {
      const from = s.y();
      s.resize(height);
      // Nothing has moved yet, though the layout it stood on has.
      expect(s.y()).toBeCloseTo(from);
      const path = [from, ...play(s, 40)];
      expect(Math.max(...steps(path).map(Math.abs))).toBeLessThan(45);
      expect(s.y()).toBe(s.restY());
      expect(s.onRested).toHaveBeenCalled();
    }
  });

  it("still follows a keyboard that leaves after its field lost focus", () => {
    const s = setup();
    s.focus();
    s.resize(LOW);
    play(s, 40);
    s.blur();
    s.wait(200);
    s.resize(TALL);
    expect(s.y()).toBeCloseTo(LOW - REST_FROM_BOTTOM);
  });

  it("goes with the layout when it is not a keyboard", () => {
    const s = setup();
    s.resize(LOW);
    expect(s.y()).toBe(s.restY());
    // A checkbox brings up no keyboard …
    s.focus(named("INPUT", "checkbox"));
    s.resize(TALL);
    expect(s.y()).toBe(s.restY());
    // … and a rotation is none, even with one up.
    s.focus();
    s.resize(LOW, 700);
    expect(s.y()).toBe(s.restY());
    // Long after the field was left it is just a resize again.
    s.blur();
    s.wait(5000);
    s.resize(TALL);
    expect(s.y()).toBe(s.restY());
  });

  it("does not animate under reduced motion", () => {
    const s = setup({ isReducedMotion: true });
    s.focus();
    s.resize(LOW);
    expect(s.y()).toBe(s.restY());
  });

  it("leaves a disc alone that is held or on its way", () => {
    const s = setup({ isHeld: true });
    s.focus();
    const from = s.y();
    s.resize(LOW);
    // Only its base has moved.
    expect(s.y()).toBe(from - (TALL - LOW) / 2);
    expect(s.onRested).not.toHaveBeenCalled();
  });

  it("follows even when a host measured its anchor before the resize was heard", () => {
    const s = setup();
    s.focus();
    const from = s.y();
    s.resizeUnheard(LOW);
    expect(s.follow.adopt(sunCompanionSettle(50), sunCompanionSettle(60))).toBe(
      true,
    );
    expect(s.y()).toBeCloseTo(from);
  });

  it("takes a moved anchor on without a glide, but only what the viewport moved", () => {
    const s = setup();
    const slot = (y: number) => sunInteractiveSettle({ x: 200, y });
    // The words moved by themselves: that is a way to go.
    expect(s.follow.adopt(slot(300), slot(340))).toBe(false);
    // The bar's icons never glide, so neither does the sun between them.
    expect(s.follow.adopt(sunCompanionSettle(50), sunCompanionSettle(60))).toBe(
      true,
    );
    s.resize(LOW);
    expect(s.follow.adopt(slot(300), slot(340))).toBe(true);
    // Another role is never just a moved anchor.
    expect(s.follow.adopt(slot(300), sunCompanionSettle(60))).toBe(false);
  });

  it("lets go of everything when it stops", () => {
    const s = setup();
    s.focus();
    s.resize(LOW);
    s.stop();
    const at = s.y();
    play(s, 5);
    s.resize(LOW);
    expect(s.y()).toBe(at);
  });
});

describe("isSameRest", () => {
  const at = { x: 200, y: 400 };
  it("knows one rest at two anchors", () => {
    expect(isSameRest(sunCompanionSettle(44), sunCompanionSettle(60))).toBe(
      true,
    );
    expect(
      isSameRest(
        sunInteractiveSettle(at),
        sunInteractiveSettle({ ...at, y: 1 }),
      ),
    ).toBe(true);
  });
  it("tells rests apart by role, size and what they hang on", () => {
    expect(isSameRest(sunInteractiveSettle(at), sunRestingSettle(at))).toBe(
      false,
    );
    expect(isSameRest(sunInteractiveSettle(at), sunCompanionSettle(44))).toBe(
      false,
    );
    // An onboarding hero of the companion's size is not the companion.
    const { isCompanion, ...hero } = sunCompanionSettle(44);
    expect(isCompanion).toBe(true);
    expect(isSameRest(hero, sunCompanionSettle(44))).toBe(false);
    expect(isSameRest(null, null)).toBe(false);
  });
});
