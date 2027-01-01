import { NOTICE_CUES } from "@src/shared/components/interaction/notice/notice.const";
import type { SkyCue } from "@src/shared/sky/skyCues";
import { DailyQuestionsMode } from "@src/shared/components/dailyQuestions/getDailyQuestionsMode";

/**
 * One offer the daily-questions card can make: a printed present-moment
 * practice. The cue *is* the whole offer - reading the line and doing it
 * completes where you stand, with nothing to tap and nothing recorded (the
 * card once carried a confirming "done" button; it was cut, because with
 * nothing stored either way it only asked the user to report to the app).
 *
 * Every offer completes where you stand, by design. The pool briefly carried a
 * guided-breath entry whose button opened its own surface (`/quickBreath`);
 * it was the one door that navigated instead of finishing in place, so one
 * morning in thirteen the card's ten-second promise quietly became a page
 * change. Cut. The sun-led breath itself is untouched - it lives where the
 * sun already leads it, in the strong-friction intervention pause - it just
 * no longer stands in this doorway.
 */
export type QuickPause = {
  /** The line the card speaks, in the serif voice. */
  cue: string;
  /** It points at something out there, so there may be something to keep. */
  isOutward?: boolean;
};

/**
 * Interleave by zipping the two halves: first, middle, second, middle+1, …
 * This is a permutation for *any* length (unlike a step-by-k shuffle, which
 * silently drops and repeats entries whenever k shares a factor with the size),
 * so it can never cost the pool an entry as cues come and go.
 *
 * It exists because the offer advances one entry per day through this array, so
 * the array's order *is* the order mornings arrive in - and cues are authored in
 * thematic batches. Without this, the batch added together would surface on
 * consecutive mornings, which reads as the app having one idea that week.
 */
const interleaved = <T>(items: ReadonlyArray<T>): T[] => {
  const mid = Math.ceil(items.length / 2);
  const out: T[] = [];
  for (let i = 0; i < mid; i++) {
    out.push(items[i]);
    if (mid + i < items.length) out.push(items[mid + i]);
  }
  return out;
};

/**
 * Everything the card can offer: the NOTICE cues. (Their one-tap `done` labels
 * belong to the NOTICE intervention screen; the card takes only the lines.)
 */
export const QUICK_PAUSES: ReadonlyArray<QuickPause> = interleaved(
  NOTICE_CUES.map((c): QuickPause => ({ cue: c.cue, isOutward: c.isOutward })),
);

/**
 * The *quick pause*: the offer the daily-questions card leads with, beside the
 * questions themselves.
 *
 * Why it exists: the daily questions ask you to type, and a morning with no
 * spare minute simply skips them - so the card meant to open the day gently
 * becomes the card you dismiss. The quick pause gives that card a door you can
 * walk through in seconds. Nothing is stored and nothing is scored (there is
 * no "you did the quick one" anywhere) - the doing is the whole point.
 *
 * Not morning-only: the evening card gets one too, and never the same one as
 * that morning. Evening reflection is at least as easy to skip, and a short
 * practice suits winding down just as well.
 *
 * The pick is a pure function of the local day and the mode, never a fresh roll:
 * the dashboard re-runs `refresh()` on all sorts of events, and a line that
 * reshuffled under someone mid-read would turn a calm card into a slot machine.
 * Deterministic also means "come back in five minutes" shows the same
 * invitation, which is the honest behaviour - the card is not a feed.
 */

/**
 * A fixed slot (every morning, say) walks the pool one entry per day. Stride 1
 * is the only stride coprime with *every* pool size, so the "a morning glance
 * eventually sees all of it" property cannot be broken by adding or cutting a
 * cue - which a larger stride can, silently: at stride 7 a pool of 14 would
 * have shown seven of them and never the rest.
 */
const DAILY_STRIDE = 1;

/**
 * Which days may bring a line from the real sky instead (sky/skyCues.ts): in
 * every four days one morning and one evening, never both on one day and never
 * two in a row - the moon is full for several nights, and a surprise repeated
 * is a feature. Which of the four it is varies, so there is nothing to wait for.
 */
const SKY_CUE_EVERY_DAYS = 4;
const isSkyCueSlot = (dayIndex: number, mode: DailyQuestionsMode): boolean => {
  const round = Math.floor(dayIndex / SKY_CUE_EVERY_DAYS);
  const morning = (Math.imul(round, 0x9e3779b1) >>> 0) % 3;
  const day = dayIndex - round * SKY_CUE_EVERY_DAYS;
  return day === (mode === "Evening" ? (morning + 1) % 3 : morning);
};

/**
 * `getSkyCue` is only asked on those days. Its answer changes within the day,
 * so unlike the rest of this function it can give a different line later on:
 * whoever shows the line has to hold it still (see DashboardGroups).
 */
export const getQuickPause = (
  now: Date,
  mode: DailyQuestionsMode,
  getSkyCue: () => SkyCue | null = () => null,
): QuickPause => {
  // Count calendar days off the *local* date parts via Date.UTC, so the day the
  // card turns over is the user's day - not UTC's, which for most of the world
  // lands mid-afternoon or mid-sleep.
  //
  // Date.UTC and not a local-midnight timestamp: dividing local midnight by a
  // fixed 86,400,000 assumes every day is 24h, and twice a year it isn't. In
  // zones sitting near UTC (London, Lisbon) that division yields the *same*
  // index two days running after the spring change, and skips one after the
  // autumn change - a repeated morning and a lost cue, once a year each. Date
  // parts have no such gap: consecutive dates are always exactly one apart.
  const dayIndex =
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000;
  const skyCue = isSkyCueSlot(dayIndex, mode) ? getSkyCue() : null;
  if (skyCue) return { cue: skyCue.cue, isOutward: true };

  const size = QUICK_PAUSES.length;
  // Evening sits half a pool away from that morning, so the two ends of a day
  // are never the same practice (and, from four entries up, never neighbours).
  const index =
    dayIndex * DAILY_STRIDE + (mode === "Evening" ? Math.floor(size / 2) : 0);
  // `%` keeps the sign of the dividend in JS, and dayIndex is negative before
  // 1970 (reachable with a skewed device clock), so normalise into range.
  return QUICK_PAUSES[((index % size) + size) % size];
};
