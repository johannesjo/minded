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
