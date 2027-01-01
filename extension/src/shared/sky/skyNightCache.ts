import { IS_ANDROID } from "@src/dataInterface/commonSyncDataInterface";
import { androidInterface } from "@src/dataInterface/android/androidInterface";
import { nightWindowsFrom, SKY_HOURS_STEP_MS, skyHoursFrom } from "./solarSky";
import type { LatLon } from "./timeZoneLocation";

/**
 * The loading skies - public/loading-sky.js on every page of the app, and the
 * native one behind Android's WebViews (LoadingSky.kt) - stand on screen before
 * any bundle loads. They can't run the solar maths, so the live app leaves them
 * its answer for the next two days: the night windows, the day sky's hour on the
 * palette's clock, and how much of the blue hour is in the night's. The pages find it in localStorage under this key;
 * Android is handed a copy. Later than that they read it at the same time of
 * day, and with nothing to read they go by the fixed 19:00/06:00 clock - so the
 * loading sky and the app mounted over it agree, and the hand-off is not a pop
 * from blue to dawn, or from light to dark.
 *
 * skyNightCache.test.ts runs the real script against this shape (and pins the
 * styleguide's own small readers); LoadingSkyTest.kt covers the native one.
 */
export const SKY_NIGHT_CACHE_KEY = "minded-sky-night";

export type SkyNightCache = {
  /** The cache is valid from..to (epoch ms). */
  from: number;
  to: number;
  nights: Array<[number, number]>;
  /** The palette hour every `hoursStepMs` from `from` (only read by day). */
  hours: number[];
  /** What is left of the daylight at the same moments (only read by night). */
  twilights: number[];
  hoursStepMs: number;
};

/** Rewrite at most this often - the windows cover two days. */
const REFRESH_MS = 3 * 3_600_000;
let lastWriteMs = 0;

export const buildSkyNightCache = (
  now: Date,
  location: LatLon,
): SkyNightCache => {
  const hours = 48;
  return {
    from: now.getTime(),
    to: now.getTime() + hours * 3_600_000,
    nights: nightWindowsFrom(now, location, hours),
    ...skyHoursFrom(now, location, hours),
    hoursStepMs: SKY_HOURS_STEP_MS,
  };
};

export const writeSkyNightCache = (
  now: Date,
  location: LatLon | null,
): void => {
  if (now.getTime() - lastWriteMs < REFRESH_MS) return;
  lastWriteMs = now.getTime();
  const cache = location
    ? JSON.stringify(buildSkyNightCache(now, location))
    : null;
  if (IS_ANDROID) androidInterface.saveSkyCache?.(cache ?? "");
  try {
    if (cache) localStorage.setItem(SKY_NIGHT_CACHE_KEY, cache);
    else localStorage.removeItem(SKY_NIGHT_CACHE_KEY);
  } catch {
    // No storage (private mode, a sandboxed frame): the loading pages keep
    // the clock fallback.
  }
};

/** Test hook. */
export const resetSkyNightCacheThrottle = (): void => {
  lastWriteMs = 0;
};
