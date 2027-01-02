import { For, JSX } from "solid-js";

// @ts-ignore - side-effect-free css module import
import styles from "./styleguide.module.scss";
import {
  AMBIENT_SKY_KEYFRAMES,
  ambientSkyGradient,
} from "@src/shared/skyTimeline";
import { SUN_WIDGET_PREVIEWS } from "./generated/sunWidgetPreviews";

/**
 * The card face of the Android widget across the day - a still of
 * MyAppWidget.PromptCard: the time-of-day sky with a serif line resting above
 * the sun (at night the moon carries it alone, wordless). The disc gallery next
 * to this shows the sun/moon art; this shows the sky that steps behind it.
 *
 * The five day skies are the app's ambient keyframes (skyTimeline.ts) - the same
 * data gen_loading_sky.py bakes into the widget_sky_* PNGs, and the same
 * per-hour choice WidgetSky.forHour makes - so this preview can't silently drift
 * from what ships. Indicative of palette and layout, not a pixel-exact device
 * render (the device sky is a dithered PNG; this is a CSS gradient).
 */

// The widget steps the sky on whole hours (WidgetSky.forHour): these ranges
// mirror those boundaries. The colours come from the ambient keyframe of the
// same name, so only the ranges live here.
const WIDGET_SKY_HOURS: Record<string, string> = {
  dawn: "06–09",
  morning: "09–13",
  midday: "13–17",
  afternoon: "17–18",
  dusk: "18–19",
};

// The card's night sky, mirroring gen_loading_sky.py's DARK_STOPS (baked to
// widget_sky_dark). It has no JS twin, so this preview-only copy carries a sync
// note rather than a shared constant. Like the baked PNG it is the plain base
// gradient - the deep night, once the sunset's afterglow has drained.
const WIDGET_NIGHT_SKY =
  "linear-gradient(to bottom, #040917 0%, #081128 30%, #0f2145 64%, #18315a 84%, #2a4468 100%)";

// The night composite's daylight (_variables.scss) as gen_loading_sky.py bakes it
// into the two faces beside the day: the blue hour, and under the nightfall's
// warm layers, which are at its NIGHTFALL_AFTERGLOW_LEVEL, 0.65. The generator
// sizes the glow in the card's own vmin (its height); in this ~3:2 preview that
// is ~77% of the width.
const widgetBlueHourSky = (twilight: number): string =>
  `linear-gradient(to bottom, rgba(38, 66, 136, ${0.72 * twilight}) 0%, ` +
  `rgba(64, 98, 170, ${0.7 * twilight}) 45%, ` +
  `rgba(112, 134, 186, ${0.66 * twilight}) 78%, ` +
  `rgba(116, 116, 154, ${0.6 * twilight}) 100%), ` +
  WIDGET_NIGHT_SKY;
const WIDGET_NIGHTFALL_SKY =
  "radial-gradient(ellipse 77% 32% at 50% 112%, rgba(246, 156, 96, 0.156) 0%, rgba(232, 142, 104, 0.078) 46%, transparent 78%), " +
  "linear-gradient(to bottom, transparent 62%, rgba(236, 116, 62, 0.299) 100%), " +
  widgetBlueHourSky(0.65 ** 2);

// One real WAKING_PROMPTS line (WidgetPrompts), shown on every day card so the
// sky is the only thing that varies across them. Its last two words held by a
// no-break space, as the widget shows it (WidgetPrompts.withoutOrphan).
const SAMPLE_LINE = "Feel both feet on the\u00A0floor.";

const discSvg = (key: "day" | "night"): string =>
  SUN_WIDGET_PREVIEWS.find((p) => p.key === key)?.svg ?? "";

type SkyCard = {
  label: string;
  hours: string;
  gradient: string;
  isNight: boolean;
};

const SKY_CARDS: SkyCard[] = [
  ...AMBIENT_SKY_KEYFRAMES.map((kf) => ({
    label: kf.label,
    hours: WIDGET_SKY_HOURS[kf.label] ?? "",
    gradient: ambientSkyGradient(kf.colors),
    isNight: false,
  })),
  // On the fixed clock; with a place they ride the real sun (WidgetSky), and only
  // then is there a blue hour.
  {
    label: "nightfall",
    hours: "19–20:18",
    gradient: WIDGET_NIGHTFALL_SKY,
    isNight: true,
  },
  {
    label: "night",
    hours: "20:18–06",
    gradient: WIDGET_NIGHT_SKY,
    isNight: true,
  },
  {
    label: "blue hour",
    hours: "before dawn",
    gradient: widgetBlueHourSky(0.65),
    isNight: true,
  },
];

const SunWidgetSkyGallery = (): JSX.Element => (
  <div class={styles.widgetGrid}>
    <For each={SKY_CARDS}>
      {(sky) => (
        <figure class={styles.widgetSkyCard}>
          <div
            class={styles.widgetSkyFace}
            style={{ background: sky.gradient }}
          >
            {/* Day carries a serif line above the sun; night is the moon alone -
                a line at 2 a.m. reads as a nudge (WidgetPrompts). */}
            {!sky.isNight && <p class={styles.widgetSkyLine}>{SAMPLE_LINE}</p>}
            <img
              class={styles.widgetSkyDisc}
              src={`data:image/svg+xml,${encodeURIComponent(
                discSvg(sky.isNight ? "night" : "day"),
              )}`}
              alt=""
              width={40}
              height={40}
            />
          </div>
          <figcaption>
            {sky.label} <span class={styles.muted}>{sky.hours}</span>
          </figcaption>
        </figure>
      )}
    </For>
  </div>
);

export default SunWidgetSkyGallery;
