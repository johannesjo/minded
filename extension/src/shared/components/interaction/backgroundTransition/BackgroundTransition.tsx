import {
  Component,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { LivingSky } from "@src/shared/sky/livingSky/LivingSky";
import { setLivingSkyLean } from "@src/shared/sky/livingSky/livingSkyEngine";
import { SKY_SETTLE_MS } from "@src/shared/components/interaction/grounding/grounding.const";
import Stars from "./Stars";

type DragProgressEventDetail = {
  direction: "up" | "down" | "none";
  intensity: number;
  isDragging: boolean;
  resetToInitial?: boolean;
};

// How far an upward drag clears the sky. Only a hint: a flick is over in a blink,
// so at full strength a pink morning flashed blue and back behind it.
const UP_SHARE = 0.3;

interface BackgroundTransitionProps {
  dragThreshold?: number; // Percentage (0-1) of drag needed to trigger completion
  shadowRoot?: ShadowRoot;
  isSunGradientAttached?: boolean;
  // Dim the star field so it stays behind the dashboard/interaction UI (cards +
  // buttons) rather than bleeding through their translucent night-mode fills.
  // The success night sky (e.g. the sleep goodnight) leaves this off so the
  // stars stay at full brightness - nothing sits over them there. See Stars.
  dimStars?: boolean;
  // Pin the field's variant instead of deriving it from the theme. The sleep
  // wind-down's goodnight gesture passes "night": its sky is always the deep
  // night wash (route-local var overrides), even when the app is still in the
  // light theme (wind-down can start before the sky turns to night) - golden
  // day motes over that sky would be the wrong field on a night surface.
  starsVariant?: "night" | "day";
}

export const BackgroundTransition: Component<BackgroundTransitionProps> = (
  props,
) => {
  const [getProgress, setProgress] = createSignal(0); // -1 to 1, where 0 is default
  const [getIsAnimating, setIsAnimating] = createSignal(false);
  const [getIsDarkMode, setIsDarkMode] = createSignal(false);

  // The field comes out as the revealed sky deepens - twinkling stars after
  // dark, drifting golden motes by day (see Stars' `variant`), so the down-drag
  // sky is never "not much going on" at either time. Tied to the downward drag
  // (positive progress), squared so it emerges a beat behind the rising sky and
  // recedes the same way as the sun is pulled back up or springs home - the
  // same gradual reveal the Android little-sun uses, rather than the old
  // snap-on at completion.
  const getStarsIntensity = () => {
    const downward = Math.max(0, getProgress());
    return downward * downward;
  };

  // By day the lit sky leans toward the drag itself (livingSkyEngine.ts), and the flat
  // washes below only stand in where it can't be drawn. A pinned night sky has
  // no day to light.
  const getUpward = () => Math.max(0, -getProgress()) * UP_SHARE;
  const hasLivingSky = () => props.starsVariant !== "night";
  createEffect(() => {
    if (hasLivingSky())
      setLivingSkyLean(getProgress() > 0 ? getProgress() : -getUpward());
  });
  onCleanup(() => setLivingSkyLean(0));

  // const dragThreshold = props.dragThreshold || 0.3; // Default 30% threshold

  let animationFrame: number | undefined;

  const checkDarkMode = () => {
    const mindedWrapper =
      props.shadowRoot?.getElementById("minded-6622") ??
      document.getElementById("minded-6622");
    const isDark =
      mindedWrapper?.classList.contains("minded-6622-dark") || false;
    setIsDarkMode(isDark);
  };

  // The glow now rides the sun disc's own box-shadow (Sun.scss `.minded-sun`),
  // so in light mode this layer just shows the plain gradient (no vignette, no
  // sun position to track). The class still drives the dark-mode gradient/sunset
  // overrides in BackgroundTransition.scss, so it stays attached by default.
  const getIsSunGradientAttached = () => props.isSunGradientAttached ?? true;

  onMount(() => {
    // Check dark mode after a delay
    setTimeout(checkDarkMode, 100);

    // Listen for drag progress events from Sun component
    const handleDragProgress = (event: CustomEvent) => {
      const { direction, intensity, isDragging, resetToInitial } =
        event.detail as DragProgressEventDetail;

      if (resetToInitial) {
        animateToDefault();
        return;
      }

      if (isDragging) {
        // The finger owns the sky again: stop a snap-back still easing home,
        // or its frames and the drag's would fight and the sky would flicker.
        stopAnimation();
        // Map intensity (0-1) to progress (-1 to 1)
        const progress = direction === "up" ? -intensity : intensity;
        setProgress(progress);
      }
    };

    const handleStartAnimation = (event: CustomEvent) => {
      const { direction } = event.detail;
      animateToCompletion(direction);
    };

    // A dashboard offer (grounding / let-go) takes over with its own full-screen
    // app-sky layer, so the transition background eases back to its default sky
    // rather than warming to night - otherwise that warmed sky (stars and all)
    // flashes when the offer fades out on close. Background-only: unlike the
    // dragProgress reset, it must not touch the interaction content's opacity.
    // Whatever the drag did to it leaves unhurried, on the stay screen's beat.
    const handleResetBackground = () => animateToDefault(SKY_SETTLE_MS);

    const eventTarget = props.shadowRoot ?? window;

    eventTarget.addEventListener(
      "dragProgress",
      handleDragProgress as EventListener,
    );
    eventTarget.addEventListener(
      "startBackgroundAnimation",
      handleStartAnimation as EventListener,
    );
    eventTarget.addEventListener(
      "resetBackgroundTransition",
      handleResetBackground as EventListener,
    );

    onCleanup(() => {
      eventTarget.removeEventListener(
        "dragProgress",
        handleDragProgress as EventListener,
      );
      eventTarget.removeEventListener(
        "startBackgroundAnimation",
        handleStartAnimation as EventListener,
      );
      eventTarget.removeEventListener(
        "resetBackgroundTransition",
        handleResetBackground as EventListener,
      );
    });
  });

  onCleanup(() => {
    if (animationFrame) {
      cancelAnimationFrame(animationFrame);
    }
  });

  const stopAnimation = () => {
    if (animationFrame === undefined) return;
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    setIsAnimating(false);
  };

  // 600ms matches the sun's own snap-back.
  const animateToDefault = (duration = 600) => {
    // Take over any in-flight animation (e.g. a completion still easing toward
    // night) so the two rAF loops don't fight over progress.
    if (animationFrame) cancelAnimationFrame(animationFrame);
    setIsAnimating(true);
    // Stars fade out on their own as progress eases back to 0 (getStarsIntensity).
    const startProgress = getProgress();
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const animProgress = Math.min(elapsed / duration, 1);

      // Ease out cubic
      const easeOut = 1 - Math.pow(1 - animProgress, 3);

      const currentProgress = startProgress * (1 - easeOut);
      setProgress(currentProgress);

      if (animProgress < 1) {
        animationFrame = requestAnimationFrame(animate);
      } else {
        setIsAnimating(false);
      }
    };

    animate();
  };

  const animateToCompletion = (direction: "up" | "down") => {
    // Take over a snap-back still in flight, as animateToDefault does.
    if (animationFrame) cancelAnimationFrame(animationFrame);
    setIsAnimating(true);
    const startProgress = getProgress();
    const targetProgress = direction === "up" ? -1 : 1;
    const duration = 3000; // Match sun completion duration
    const startTime = Date.now();

    // Stars need no explicit trigger here: a downward completion eases progress
    // toward 1, so getStarsIntensity() fades them in (an upward one keeps them at
    // 0). The gradual reveal already began during the drag itself.

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const animProgress = Math.min(elapsed / duration, 1);

      // Ease in-out
      const easeInOut =
        animProgress < 0.5
          ? 2 * animProgress * animProgress
          : 1 - Math.pow(-2 * animProgress + 2, 2) / 2;

      const currentProgress =
        startProgress + (targetProgress - startProgress) * easeInOut;
      setProgress(currentProgress);

      if (animProgress < 1) {
        animationFrame = requestAnimationFrame(animate);
      } else {
        setIsAnimating(false);
      }
    };

    animate();
  };

  return [
    <>
      <div
        class="background-transition background-default"
        classList={{
          animating: getIsAnimating(),
          "sun-gradient-attached": getIsSunGradientAttached(),
        }}
      >
        <Show when={hasLivingSky()}>
          <LivingSky />
        </Show>
      </div>
      <div
        class="background-transition background-overlay background-blue"
        classList={{ "has-living-sky": hasLivingSky() }}
        style={{
          opacity: getUpward(),
        }}
      />
      <div
        class="background-transition background-overlay background-sunset"
        classList={{
          "sun-gradient-attached": getIsSunGradientAttached(),
          "has-living-sky": hasLivingSky(),
        }}
        style={{
          opacity: Math.max(0, getProgress() * 0.8),
        }}
      />
      <div class="background-transition-grain" aria-hidden="true" />
    </>,
    <Stars
      intensity={getStarsIntensity()}
      dimmed={props.dimStars}
      variant={props.starsVariant ?? (getIsDarkMode() ? "night" : "day")}
    />,
  ];
};

export default BackgroundTransition;
