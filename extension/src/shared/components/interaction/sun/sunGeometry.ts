import type { SunSettle } from "./Sun";

/**
 * Pure geometry behind the sun's settle: where a settle's anchor lands in the
 * viewport, how big the disc rests there, and reading the disc's rendered
 * translate back off its transform. Kept out of Sun.tsx so the maths is
 * testable without a DOM and the orchestrator only wires it up.
 */
export interface SunPoint {
  x: number;
  y: number;
}

export const DEFAULT_ANCHOR_Y_RATIO = 0.4;
export const DEFAULT_REST_SCALE = 0.82;

/** The `translate(x, y)` a previous frame wrote, or null if none is set. */
export const parseRenderedTranslate = (transform: string): SunPoint | null => {
  // Tiny offsets are written with an exponent: a sun flung straight up sits at
  // `translate(7.6e-06px, …)`.
  const match = /translate\(([-+\d.e]+)px,\s*([-+\d.e]+)px\)/.exec(transform);
  return match ? { x: parseFloat(match[1]), y: parseFloat(match[2]) } : null;
};

/**
 * The offset a finger holds the disc's slot at (companionTouch.ts), read back
 * from its inline `translate` - which an engine without that property leaves
 * empty, so this never reports a move that isn't on screen.
 */
export const readTouchTranslate = (
  el: HTMLElement | null | undefined,
): SunPoint => {
  const [x, y] = (el?.style.getPropertyValue("translate") ?? "")
    .split(" ")
    .map(parseFloat);
  return { x: x || 0, y: y || 0 };
};

/**
 * Where the disc's centre would be at `offset`: its rect, less the translate it
 * is ACTUALLY rendered with, plus the offset asked about. That translate is
 * read back from the inline style because the rect and the style attribute are
 * always mutually consistent DOM state, whereas Sun's dragOffset signal can
 * briefly run ahead of the DOM (a write in the same update cycle that hasn't
 * flushed to the style yet - observed between the mount snap and the next
 * frame). So this never mixes a fresh offset with a stale rect, which would
 * double-count the offset and place a settle target hundreds of px off.
 */
export const discCentreAt = (
  el: HTMLElement,
  offset: SunPoint,
  /** Used until the disc has rendered a translate of its own. */
  fallback: SunPoint,
): SunPoint => {
  const rect = el.getBoundingClientRect();
  const rendered = parseRenderedTranslate(el.style.transform) ?? fallback;
  const touch = readTouchTranslate(el.parentElement);
  return {
    x: rect.left + rect.width / 2 - rendered.x - touch.x + offset.x,
    y: rect.top + rect.height / 2 - rendered.y - touch.y + offset.y,
  };
};

/**
 * The viewport point a settle's anchor names. The anchor is a fraction of the
 * viewport (x defaults to centred), unless a fixed px anchor is given - px wins
 * so the sun can land exactly on a fixed-px element (the Little Sun corner)
 * without drifting on wide viewports.
 */
export const anchorPointForSettle = (
  settle: SunSettle,
  viewport: { width: number; height: number },
): SunPoint => ({
  x:
    settle.anchorXRatio != null
      ? viewport.width * settle.anchorXRatio
      : (settle.anchorXPx ?? viewport.width * 0.5),
  y:
    settle.anchorYPxFromBottom != null
      ? viewport.height - settle.anchorYPxFromBottom
      : settle.anchorYPxFromTop != null
        ? settle.anchorYPxFromTop
        : viewport.height * (settle.anchorYRatio ?? DEFAULT_ANCHOR_Y_RATIO),
});

/**
 * A settle may pin an exact disc diameter (discPx) instead of a scale - the
 * departing hand-off does, so the disc lands at the Little Sun's real px size
 * on any viewport. Convert that to a scale of the base disc; otherwise use the
 * settle's explicit scale (or the default).
 */
export const restScaleForSettle = (
  settle: SunSettle,
  baseDiscPx: number,
): number =>
  settle.discPx != null
    ? settle.discPx / baseDiscPx
    : (settle.scale ?? DEFAULT_REST_SCALE);
