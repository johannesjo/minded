import { moonPhaseAt } from "./lunarPhase";
import { solarPositionAt } from "./solarPosition";
import type { LatLon } from "./timeZoneLocation";

/**
 * Noticing cues the real sky answers: eligible only while they are true
 * outside, computed from the date and the time zone's approximate place.
 *
 * All we know of the place is the zone's principal city, and the user may live
 * an hour of sunlight west of it (Dallas, in Chicago's zone). So every window
 * is set where the line stays true from about 13° west to 8° east of the city -
 * checked against a full ephemeris over a year of skies. The weather and the
 * ceiling are unknown, which is why nothing here claims the user can see it.
 */
export type SkyCue = {
  /** The line spoken, same shape and bar as NOTICE_CUES. */
  cue: string;
  /** The confirming tap's label in the NOTICE interaction. */
  done: string;
  /** There is something out there to keep (see NoticeCue). */
  isOutward: true;
};

// "Real", because a drawn moon and drawn stars stand right there on the screen.
const MOON: SkyCue = {
  cue: "The real moon is up. See if you can find it.",
  done: "I looked",
  isOutward: true,
};
const STAR: SkyCue = {
  cue: "See if you can find one real star.",
  done: "I looked",
  isOutward: true,
};
const LOW_LIGHT: SkyCue = {
  cue: "Look at the light right now.",
  done: "I see it",
  isOutward: true,
};
const LIGHT_COMING: SkyCue = {
  cue: "Notice the light coming into the sky.",
  done: "Noticed",
  isOutward: true,
};
const LIGHT_LEAVING: SkyCue = {
  cue: "Notice the light leaving the sky.",
  done: "Noticed",
  isOutward: true,
};
export const SKY_CUES: ReadonlyArray<SkyCue> = [
  MOON,
  STAR,
  LOW_LIGHT,
  LIGHT_COMING,
  LIGHT_LEAVING,
];

/** One clock for a country two or more sun-hours wide: no margin covers that. */
const TOO_WIDE_ZONES = new Set([
  "Asia/Shanghai",
  "Asia/Kolkata",
  "Asia/Calcutta",
]);
export const isZoneTooWideForSkyCues = (zone: string): boolean =>
  TOO_WIDE_ZONES.has(zone);

const RAD = Math.PI / 180;
/** The tilt of the ecliptic, near enough for decades either way. */
const OBLIQUITY = 23.44 * RAD;
const J2000_MS = Date.UTC(2000, 0, 1, 12);

/** From here on the moon is a round, bright thing that is easy to find. */
const BRIGHT_MOON = 0.9;
/**
 * How high our moon must stand before we say it is up. It is placed on the
 * ecliptic by its mean phase, up to ~12° off; the rest covers the user's place.
 */
const MOON_MIN_ELEVATION = 30;
const STAR_MAX_SUN = -20;
const LEAVING_SUN: [number, number] = [-8, -4];
const COMING_SUN: [number, number] = [-3, 1];
const LOW_LIGHT_SUN: [number, number] = [1, 6];

const isWithin = (value: number, [from, to]: [number, number]): boolean =>
  value >= from && value < to;

/** Roughly how high the moon stands: as far along the ecliptic from the sun as its phase says. */
const moonElevationAt = (
  date: Date,
  { lat }: LatLon,
  sun: { hourAngle: number },
): number => {
  const days = (date.getTime() - J2000_MS) / 86_400_000;
  const anomaly = (357.528 + 0.9856003 * days) * RAD;
  const sunLongitude =
    (280.46 +
      0.9856474 * days +
      1.915 * Math.sin(anomaly) +
      0.02 * Math.sin(2 * anomaly)) *
    RAD;
  const moonLongitude = sunLongitude + 2 * Math.PI * moonPhaseAt(date).cycle;
  const rightAscension = (longitude: number) =>
    Math.atan2(Math.cos(OBLIQUITY) * Math.sin(longitude), Math.cos(longitude));
  const declination = Math.asin(Math.sin(OBLIQUITY) * Math.sin(moonLongitude));
  const hourAngle =
    sun.hourAngle * RAD +
    rightAscension(sunLongitude) -
    rightAscension(moonLongitude);
  return (
    Math.asin(
      Math.sin(lat * RAD) * Math.sin(declination) +
        Math.cos(lat * RAD) * Math.cos(declination) * Math.cos(hourAngle),
    ) / RAD
  );
};

/** What the sky has to offer right now, if anything. */
export const skyCueAt = (date: Date, location: LatLon): SkyCue | null => {
  const sun = solarPositionAt(date, location.lat, location.lon);
  const isEvening = sun.hourAngle > 0;
  if (isWithin(sun.elevation, LOW_LIGHT_SUN)) return LOW_LIGHT;
  if (isEvening && isWithin(sun.elevation, LEAVING_SUN)) return LIGHT_LEAVING;
  if (!isEvening && isWithin(sun.elevation, COMING_SUN)) return LIGHT_COMING;
  if (
    sun.elevation < LEAVING_SUN[0] &&
    moonPhaseAt(date).illumination >= BRIGHT_MOON &&
    moonElevationAt(date, location, sun) >= MOON_MIN_ELEVATION
  ) {
    return MOON;
  }
  return sun.elevation < STAR_MAX_SUN ? STAR : null;
};
