import { SessionGraceCfg } from "@src/dataInterface/syncData";
import { DEFAULT_GRACE_MINUTES } from "@src/util/sessionGrace";

/**
 * The stored grace period as the two choices setup offers. The length survives
 * "right away", so choosing the wait again brings back the user's own minutes.
 */
export const getPauseTiming = (cfg?: SessionGraceCfg): SessionGraceCfg =>
  cfg && cfg.minutes > 0
    ? { enabled: cfg.enabled, minutes: cfg.minutes }
    : { enabled: false, minutes: DEFAULT_GRACE_MINUTES };

/**
 * What setup promises for the chosen apps. A new install starts with a grace
 * period, so the first thing to appear there is the little sun, not the pause.
 * Read from the user's own setting: setup can be finished later, too.
 */
export const getReadyCopy = (
  objectName: string,
  graceMinutes: number,
): string => {
  if (graceMinutes <= 0) {
    return `When you open one of those apps, the ${objectName} appears: a moment to pause. You can always fling it away.`;
  }
  const time = `${graceMinutes} ${graceMinutes === 1 ? "minute" : "minutes"}`;
  return `When you open one of those apps, a little ${objectName} keeps you company. After about ${time} it offers a moment to pause. You can always fling it away.`;
};
