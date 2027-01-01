import { isTextEntry } from "@src/util/isTextEntry";
import type { SunSettle } from "./Sun";
import type { SunPoint } from "./sunGeometry";
import {
  isSpringAtRest,
  stepCriticalSpring,
  type SpringAxis,
} from "./sunSpring";

/**
 * Keeps a resting disc on its rest while the viewport changes under it.
 *
 * A moved anchor is not a change of role, so it never runs a choreographed
 * glide: a keyboard sliding in resizes the page on every frame of its way, and
 * a glide restarted that often stands still until the keyboard is done and only
 * then sets off.
 *
 * - A soft keyboard: the disc follows on a spring, which carries its speed from
 *   one resize to the next. So it leaves with the keyboard, arrives just after
 *   it, and evens out whatever comes in steps - a dropped frame, a WebView that
 *   resizes in one jump, a layout breakpoint on the way.
 * - Anything else (rotation, a window being resized): it moves in the same
 *   frame as the layout it rests on, as the icons beside the companion do.
 */

/**
 * Stiffer than the release spring (SUN_SPRING_OMEGA): the disc has to keep up
 * with something else's motion here. Even a single jump of the whole way is
 * eased over about a third of a second.
 */
export const REST_FOLLOW_OMEGA = 20;
/** A keyboard is still on its way out this long after its field lost focus. */
const KEYBOARD_LEAVE_MS = 1000;

/** Two settles that are one rest at two anchors, e.g. a slot measured anew. */
export const isSameRest = (
  a?: SunSettle | null,
  b?: SunSettle | null,
): boolean =>
  !!a &&
  !!b &&
  !!a.isCompanion === !!b.isCompanion &&
  a.scale === b.scale &&
  a.discPx === b.discPx &&
  !!a.breathe === !!b.breathe &&
  (a.anchorYPxFromTop == null) === (b.anchorYPxFromTop == null) &&
  (a.anchorYPxFromBottom == null) === (b.anchorYPxFromBottom == null);

export const createRestFollow = (disc: {
  /** Not held, not gliding somewhere, not on its way out. */
  isAtRest: () => boolean;
  isReducedMotion: () => boolean;
  getOffset: () => SunPoint;
  /** The offset that puts the disc on its rest in the layout as it is now. */
  getRestOffset: () => SunPoint;
  /** Where the disc's centre would be in the viewport at `offset`. */
  centreAt: (offset: SunPoint) => SunPoint | undefined;
  /** Write the offset as it is, with no CSS ease on top. */
  place: (offset: SunPoint, rest: SunPoint) => void;
  /** The disc is back on its rest. */
  onRested: () => void;
}) => {
  // Where the disc was last seen at rest. The layout has already moved by the
  // time a resize is heard of, so this has to be known beforehand.
  let seenAt: SunPoint | undefined;
  let hasFocusedField = false;
  let keyboardLeavesUntil = 0;
  let width = 0;
  let height = 0;
  let followFrame: number | undefined;
  let movingFrame: number | undefined;

  const isFollowing = () => followFrame !== undefined;
  const cancel = () => {
    if (followFrame !== undefined) cancelAnimationFrame(followFrame);
    followFrame = undefined;
  };

  const note = () => {
    if (isFollowing()) return;
    seenAt = disc.isAtRest() ? disc.centreAt(disc.getOffset()) : undefined;
  };

  const placeOnRest = () => {
    const rest = disc.getRestOffset();
    disc.place(rest, rest);
    disc.onRested();
    seenAt = disc.centreAt(rest);
  };

  const follow = (from: SunPoint) => {
    let at = from;
    let velocity: SunPoint = { x: 0, y: 0 };
    let lastTime = performance.now();
    const step = (now: number) => {
      followFrame = undefined;
      if (!disc.isAtRest()) return;
      const rest = disc.getRestOffset();
      const home = disc.centreAt(rest);
      if (!home) return;
      // A frame's time can predate the resize by a few ms; never step back.
      const dt = Math.max(0, now - lastTime) / 1000;
      lastTime = Math.max(lastTime, now);
      const ease = (axis: "x" | "y"): SpringAxis =>
        stepCriticalSpring(
          { x: at[axis] - home[axis], v: velocity[axis] },
          REST_FOLLOW_OMEGA,
          dt,
        );
      const x = ease("x");
      const y = ease("y");
      // Not while a resize is still sinking in: a rest measured by its host
      // may be the old one until then.
      const isSettled = movingFrame === undefined;
      if (isSettled && isSpringAtRest(x) && isSpringAtRest(y)) {
        placeOnRest();
        return;
      }
      at = { x: home.x + x.x, y: home.y + y.x };
      velocity = { x: x.v, y: y.v };
      disc.place({ x: rest.x + x.x, y: rest.y + y.x }, rest);
      followFrame = requestAnimationFrame(step);
    };
    // At once: the layout it stood on has already moved.
    step(lastTime);
  };

  /** True from a resize until what it set off in the layout has been heard. */
  const isViewportMoving = () => movingFrame !== undefined || isFollowing();

  const onResize = () => {
    if (movingFrame !== undefined) cancelAnimationFrame(movingFrame);
    movingFrame = requestAnimationFrame(() => {
      movingFrame = requestAnimationFrame(() => (movingFrame = undefined));
    });
    const isKeyboard =
      window.innerWidth === width &&
      (hasFocusedField || performance.now() < keyboardLeavesUntil);
    width = window.innerWidth;
    height = window.innerHeight;
    if (!disc.isAtRest()) return;
    if (isKeyboard && seenAt && !disc.isReducedMotion()) {
      if (!isFollowing()) follow(seenAt);
      return;
    }
    cancel();
    placeOnRest();
  };

  /**
   * Take on the new anchor of the rest the disc is already on. False when there
   * is a way to go after all: another rest, or words that moved by themselves.
   */
  const adopt = (settle: SunSettle, fromSettle?: SunSettle | null): boolean => {
    // A host may hear of the resize, and measure its anchor, before this does.
    if (window.innerWidth !== width || window.innerHeight !== height) {
      onResize();
    }
    if (!isSameRest(settle, fromSettle) || !disc.isAtRest()) return false;
    if (isFollowing()) return true;
    // The bar's icons move in plain CSS, so the companion always goes with them
    // (Android's nav-bar inset landing a beat after the first paint).
    if (!settle.isCompanion && !isViewportMoving()) return false;
    placeOnRest();
    return true;
  };

  /** Listen for the keyboard and the viewport. Returns the cleanup. */
  const listen = (root: EventTarget): (() => void) => {
    width = window.innerWidth;
    height = window.innerHeight;
    const onFocusIn = (ev: Event) => {
      hasFocusedField = isTextEntry(ev.target);
      if (hasFocusedField) note();
    };
    const onFocusOut = () => {
      if (!hasFocusedField) return;
      hasFocusedField = false;
      keyboardLeavesUntil = performance.now() + KEYBOARD_LEAVE_MS;
      note();
    };
    // Writing and scrolling move the words, and a disc in their flow with them.
    let noteFrame = 0;
    const onContentMoved = () => {
      if (!hasFocusedField) return;
      cancelAnimationFrame(noteFrame);
      noteFrame = requestAnimationFrame(note);
    };
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("focusout", onFocusOut);
    root.addEventListener("input", onContentMoved);
    root.addEventListener("scroll", onContentMoved, true);
    window.addEventListener("resize", onResize);
    return () => {
      cancel();
      cancelAnimationFrame(noteFrame);
      if (movingFrame !== undefined) cancelAnimationFrame(movingFrame);
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("focusout", onFocusOut);
      root.removeEventListener("input", onContentMoved);
      root.removeEventListener("scroll", onContentMoved, true);
      window.removeEventListener("resize", onResize);
    };
  };

  return { listen, note, adopt, cancel, isViewportMoving };
};
