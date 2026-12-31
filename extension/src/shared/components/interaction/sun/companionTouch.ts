import { onCleanup } from "solid-js";
import { createSnapBack } from "./sunRelease";
import { triggerSoftTick } from "./sunAnimationUtils";
import {
  estimateVelocity,
  pushMotionSample,
  type MotionSample,
} from "./sunVelocity";

/**
 * TOUCHING THE RESTING SUN (GitHub #296) - a small physical pleasure with
 * nothing to win. The companion gives under a finger, heavier the further it is
 * drawn, the sky brightens softly where the finger rests, and let go it eases
 * home. It leads nowhere on purpose: no threshold, no count, no state that
 * remembers it. It feels the same on day 1 and day 300.
 *
 * A tap still opens the pause. Everything else is play and never does: any
 * travel past TAP_SLOP_PX, catching the disc on its way home, or a finger that
 * simply rests for TAP_MAX_MS.
 *
 * It lives beside Sun.tsx, not in it. The tap target feeds it pointer events
 * and it moves the *slot* the disc sits in (the CSS `translate` property), so
 * it adds to whatever the disc's own transform is doing and can hand over to a
 * role glide at any moment. Sun.tsx only subtracts it when it measures where
 * its base is (discCentreAt in sunGeometry.ts). An engine without `translate` ignores the
 * declaration: the disc stays put and the tap works as before.
 *
 * The light is the sun's own pool leaning toward the finger (.sun-light::after
 * in Sun.scss), a child of the disc and white like all light it casts - never a
 * second glow (THE HALO RULE, sunSettle.ts).
 */

type Vec = { x: number; y: number };

/** The furthest the disc can ever be drawn, px. It nears this, never arrives. */
export const TETHER_PX = 96;
/** Finger travel that turns a tap into play. */
export const TAP_SLOP_PX = 10;
/** A finger resting longer than this was resting, not tapping. */
export const TAP_MAX_MS = 500;
/** How far the light may lean off the disc's centre, in disc diameters. */
export const LIGHT_REACH = 1.1;
/** A click this soon after a play is that play's own, not a new tap. */
const PLAY_CLICK_MS = 400;

const ZERO: Vec = { x: 0, y: 0 };

const scaleTo = (v: Vec, length: number): Vec => {
  const from = Math.hypot(v.x, v.y);
  return from === 0
    ? ZERO
    : { x: (v.x / from) * length, y: (v.y / from) * length };
};

/** Finger travel → disc travel: 1:1 at first, then heavier and heavier. */
export const drawnBy = (finger: Vec): Vec => {
  const d = Math.hypot(finger.x, finger.y);
  return scaleTo(finger, (TETHER_PX * d) / (TETHER_PX + d));
};

/** The finger travel that would have drawn the disc here (drawnBy inverted). */
export const fingerFor = (disc: Vec): Vec => {
  // A fast release can carry the disc a little past the tether for a moment.
  const d = Math.min(Math.hypot(disc.x, disc.y), TETHER_PX * 0.98);
  return scaleTo(disc, (TETHER_PX * d) / (TETHER_PX - d));
};

/** Where the light leans, in disc diameters, for a finger this far off it. */
export const lightLean = (gap: Vec, discPx: number): Vec => {
  if (discPx <= 0) return ZERO;
  const d = Math.hypot(gap.x, gap.y) / discPx;
  return scaleTo(gap, (LIGHT_REACH * d) / (LIGHT_REACH + d));
};

export const isTap = (travelPx: number, heldMs: number): boolean =>
  travelPx <= TAP_SLOP_PX && heldMs <= TAP_MAX_MS;

export const createCompanionTouch = (opts: {
  /** The slot the disc sits in. */
  getSlot: () => HTMLElement | undefined;
  onTouchedChange: (isTouched: boolean) => void;
  prefersReducedMotion: () => boolean;
}) => {
  let pointerId: number | undefined;
  let start = ZERO; // where the finger would have started from a sun at home
  let grabbedAt = ZERO;
  let grabbedMs = 0;
  let travel = 0;
  let offset = ZERO;
  let lean = ZERO;
  let discCentre = ZERO; // at home, in client px
  let discPx = 0;
  let samples: MotionSample[] = [];
  let homeFrame: number | undefined;
  let moveFrame: number | undefined;
  let finger = ZERO;
  let playEndedMs = -Infinity;

  const setLight = (isOn: boolean) =>
    opts.getSlot()?.style.setProperty("--sun-touch", isOn ? "1" : "0");

  const paint = () => {
    const style = opts.getSlot()?.style;
    if (!style) return;
    const isHome = offset.x === 0 && offset.y === 0;
    if (isHome) style.removeProperty("translate");
    else style.setProperty("translate", `${offset.x}px ${offset.y}px`);
    style.setProperty("--sun-touch-x", lean.x.toFixed(3));
    style.setProperty("--sun-touch-y", lean.y.toFixed(3));
  };

  const cancelFrames = () => {
    if (homeFrame) cancelAnimationFrame(homeFrame);
    if (moveFrame) cancelAnimationFrame(moveFrame);
    homeFrame = moveFrame = undefined;
  };

  const follow = () => {
    offset = drawnBy({ x: finger.x - start.x, y: finger.y - start.y });
    lean = lightLean(
      {
        x: finger.x - discCentre.x - offset.x,
        y: finger.y - discCentre.y - offset.y,
      },
      discPx,
    );
    samples = pushMotionSample(samples, { ...offset, t: performance.now() });
    paint();
  };

  const goHome = () => {
    const step = createSnapBack(
      offset,
      estimateVelocity(samples, performance.now()),
      opts.prefersReducedMotion(),
    );
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = Math.max(last, now);
      const next = step(dt);
      offset = next.done ? ZERO : next.offset;
      paint();
      homeFrame = next.done ? undefined : requestAnimationFrame(frame);
    };
    homeFrame = requestAnimationFrame(frame);
  };

  /** Let go, whatever ended it: a lifted finger, or the role moving on. */
  const release = () => {
    if (pointerId === undefined) return;
    pointerId = undefined;
    cancelFrames();
    setLight(false);
    opts.onTouchedChange(false);
    goHome();
  };

  onCleanup(cancelFrames);

  return {
    release,
    /**
     * Whether this click ends a play rather than a tap. A keyboard or
     * accessibility activation (detail 0) is always a real one.
     */
    isPlayClick: (event: MouseEvent) =>
      event.detail !== 0 && event.timeStamp - playEndedMs < PLAY_CLICK_MS,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (pointerId !== undefined || event.button !== 0) return;
        const target = event.currentTarget as HTMLElement;
        pointerId = event.pointerId;
        target.setPointerCapture?.(event.pointerId);
        cancelFrames();
        playEndedMs = -Infinity;
        // Caught on its way home: carry on from where it is, no jump.
        const drawn = fingerFor(offset);
        finger = grabbedAt = { x: event.clientX, y: event.clientY };
        start = { x: grabbedAt.x - drawn.x, y: grabbedAt.y - drawn.y };
        grabbedMs = event.timeStamp;
        // Catching a sun that is still out counts as play, not as a tap on it.
        travel = Math.hypot(offset.x, offset.y);
        samples = [];
        // The target sits exactly on the resting disc and never moves.
        const rect = target.getBoundingClientRect();
        discCentre = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
        discPx =
          opts.getSlot()?.firstElementChild?.getBoundingClientRect().width ?? 0;
        follow();
        setLight(true);
        opts.onTouchedChange(true);
        triggerSoftTick();
      },
      onPointerMove: (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        finger = { x: event.clientX, y: event.clientY };
        travel = Math.max(
          travel,
          Math.hypot(finger.x - grabbedAt.x, finger.y - grabbedAt.y),
        );
        moveFrame ??= requestAnimationFrame(() => {
          moveFrame = undefined;
          follow();
        });
      },
      onPointerUp: (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        if (!isTap(travel, event.timeStamp - grabbedMs))
          playEndedMs = event.timeStamp;
        release();
      },
      onPointerCancel: (event: PointerEvent) => {
        if (event.pointerId === pointerId) release();
      },
      // A long rest must not raise the browser's own menu over the sky.
      onContextMenu: (event: MouseEvent) => event.preventDefault(),
    },
  };
};
