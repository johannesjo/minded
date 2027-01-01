import { render } from "solid-js/web";
import type { JSX } from "solid-js";

/**
 * Mounts a root component into the shared #minded-6622 app container.
 *
 * @param component - Component thunk to render.
 * @param beforeRender - Optional hook run against the container before render
 *   (e.g. Android inset setup, which must apply before the first paint).
 */
export const mountApp = (
  component: () => JSX.Element,
  beforeRender?: (container: HTMLElement) => void,
): void => {
  const appContainer = document.querySelector<HTMLElement>("#minded-6622");
  if (!appContainer) {
    throw new Error("Can not find AppContainer");
  }
  beforeRender?.(appContainer);
  render(component, appContainer);
};

const EASE_IN_MS = 400;

/**
 * mountApp for the pages that open on a loading sky (public/loading-sky.js):
 * the app eases in over it - its sun, its clouds or stars, and on a very first
 * launch, where the loading sky only had the clock to go by, the hour itself.
 * The overlays keep to mountApp: theirs may open on a sun already in flight.
 */
export const mountAppOverLoadingSky: typeof mountApp = (...args) => {
  mountApp(...args);
  document
    .querySelector("#minded-6622")
    ?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: EASE_IN_MS,
      easing: "ease-out",
    });
};
