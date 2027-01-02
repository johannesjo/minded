const TAB_STOPS = "a[href], button, input, textarea, select, [tabindex]";

const isTabStop = (el: HTMLElement): boolean =>
  el.tabIndex >= 0 &&
  !el.matches(":disabled, [inert], [inert] *") &&
  el.getClientRects().length > 0 &&
  getComputedStyle(el).visibility === "visible";

/**
 * What the Tab key does in a surface that covers the page: on to the next thing
 * in it, and from the last one around to the first - never to what lies beneath.
 */
export const moveFocusWithin = (
  root: ShadowRoot | Document,
  isBackward: boolean,
): void => {
  const stops = Array.from(
    root.querySelectorAll<HTMLElement>(TAB_STOPS),
  ).filter(isTabStop);
  const current = stops.indexOf(root.activeElement as HTMLElement);
  const next = isBackward
    ? (current > 0 ? current : stops.length) - 1
    : (current + 1) % stops.length;
  stops[next]?.focus();
};
