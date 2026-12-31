import { Component, createMemo, For, Show } from "solid-js";
import { starFieldFor } from "./starField";

interface StarsProps {
  // 0 = no field, 1 = full sky. Driven by the sun's drag progress so the field
  // comes out gradually as the sun is pulled down (and recedes as it is pulled
  // back up or springs home), rather than snapping on at completion.
  intensity: number;
  // The corner-to-corner shooting-star flourish (night only). On by default
  // (the dashboard's down-drag sky). Calm always-on surfaces - the grounding
  // sit - pass false: a streaking meteor reads as a jolt behind a settling
  // meditation.
  shootingStars?: boolean;
  // Hold the field to FIELD_MAX_OPACITY so it stays *behind* the translucent
  // cards and buttons of the dashboard/interaction background rather than
  // bleeding through them. The full-screen skies - the grounding stage, the
  // goodnight - leave it off; around their words the field is already quiet
  // (starField.ts).
  dimmed?: boolean;
  // "night" (default) is the twinkling star field. "day" is its daylight
  // counterpart over the revealed golden sky: fewer, larger, warm motes of
  // light adrift in the low sun - the dust-in-a-sunbeam image. They glint and
  // drift slowly instead of streaking (see the shooting-star note above: fast
  // motion reads as a jolt, so by day the slow drift *is* the magic). The
  // field regenerates if this flips (BackgroundTransition resolves dark mode a
  // beat after mount) - always while intensity is 0, so the swap never shows.
  variant?: "night" | "day";
}

// Cap for the *dimmed* field only (see the `dimmed` prop). The night-mode cards
// and buttons rest at a barely-there fill (`--btn-bg` 0.12, `--btn-bg-not-selected`
// 0.06 white), so a field of pure-white pinpoints twinkling up to full opacity
// behind them bled straight through and sat behind the text - the stars, buttons
// and cards all competed and none read cleanly. Where stars back that UI we hold
// the field to a fraction of the drag intensity so it stays behind the cards
// rather than through them.
const FIELD_MAX_OPACITY = 0.55;

const Stars: Component<StarsProps> = (props) => {
  const isDay = () => props.variant === "day";
  // Tracks props.variant, so the field follows the right sky once the caller's
  // dark-mode check lands.
  const getStars = createMemo(() =>
    starFieldFor(isDay() ? "day" : "night", {
      width: window.innerWidth,
      height: window.innerHeight,
    }),
  );

  return (
    <div
      class="stars-container"
      // Opacity tracks the drag directly so the reveal is gradual and reverses
      // with it. When `dimmed`, it is held to FIELD_MAX_OPACITY so the field
      // stays legibly behind the translucent night-mode cards/buttons.
      // `active` only switches on the shooting-star flourish once any star is
      // showing - it no longer controls the fade (that's the inline opacity now).
      classList={{
        active: props.intensity > 0,
      }}
      style={{
        opacity: props.intensity * (props.dimmed ? FIELD_MAX_OPACITY : 1),
      }}
    >
      <For each={getStars()}>
        {(star) => (
          <div
            classList={{ star: true, mote: isDay() }}
            style={{
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              "animation-delay": `${star.delay}s`,
              "animation-duration": `${star.duration}s`,
              // Per-star dim level for the twinkle (and the static brightness when
              // motion is reduced) - see `--twinkle-min` in Stars.scss.
              "--twinkle-min": `${star.minOpacity}`,
              "--twinkle-max": `${star.maxOpacity}`,
              // Day motes wander by this much per cycle (see `moteDrift`).
              ...(star.driftX !== undefined && {
                "--drift-x": `${star.driftX}px`,
                "--drift-y": `${star.driftY}px`,
              }),
            }}
          />
        )}
      </For>

      {/* Shooting stars for extra magic - night only: the day field's magic is
          the slow drift itself, and a fast streak would jolt the calm. */}
      <Show when={!isDay() && (props.shootingStars ?? true)}>
        <div class="shooting-star shooting-star-1" />
        <div class="shooting-star shooting-star-2" />
        <div class="shooting-star shooting-star-3" />
      </Show>
    </div>
  );
};

export default Stars;
