import { nanoid } from "nanoid";
import type { Answer } from "@src/dataInterface/syncData";
import { QuestionCategoryId } from "@src/shared/data/questions";
import { getIsoDate } from "@src/util/getIsoDate";

/**
 * A kept moment: one line about something small the user noticed (#297). It is
 * an ordinary answer without a question, so editing, deleting with undo and the
 * journal backup come for free.
 *
 * What is different is how it comes back: **one at a time, never as a
 * collection**. No count and no full list, anywhere - a visible size turns
 * savouring into collecting. And never on the widget: these are the user's own
 * words, and a home screen is half public.
 */

/** One line. Short also keeps it cheap in the extension's small sync quota. */
export const KEPT_MOMENT_MAX_LENGTH = 120;

const toOneLine = (txt: string): string => txt.replace(/\s+/g, " ").trim();

export const isKeepable = (txt: string): boolean => toOneLine(txt).length >= 2;

export const createKeptMoment = (txt: string, now = new Date()): Answer => ({
  id: nanoid(),
  qid: null,
  questionCategoryId: QuestionCategoryId.KeptMoments,
  val: toOneLine(txt),
  ts: now.getTime(),
});

const isSameDay = (ts: number, now: Date): boolean =>
  getIsoDate(new Date(ts)) === getIsoDate(now);

// FNV-1a with a final mix - just an even, repeatable shuffle.
const hash = (txt: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) {
    h = Math.imul(h ^ txt.charCodeAt(i), 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
};

/**
 * The one moment look-back shows today (an empty list if none was ever kept).
 *
 * A moment kept today stands there for the rest of the day, so a line can be
 * put right or taken back while it is fresh. After that the day picks: the same
 * one however often you look, another one tomorrow. Each moment draws its own
 * lot for the day, so adding or deleting others never changes today's.
 */
export const getMomentToShow = (
  answers: ReadonlyArray<Answer>,
  now = new Date(),
): Answer[] => {
  const kept = answers.filter(
    (a) => a.questionCategoryId === QuestionCategoryId.KeptMoments,
  );
  const fromToday = kept.filter((a) => isSameDay(a.ts, now));
  const lot = fromToday.length
    ? (a: Answer) => a.ts
    : (a: Answer) => hash(`${getIsoDate(now)} ${a.id}`);
  return (fromToday.length ? fromToday : kept)
    .sort((a, b) => lot(b) - lot(a))
    .slice(0, 1);
};

export const hasKeptMomentToday = (
  answers: ReadonlyArray<Answer>,
  now = new Date(),
): boolean => getMomentToShow(answers, now).some((a) => isSameDay(a.ts, now));

/**
 * Whether a moment may greet on the dashboard: it comes *back*, so not on the
 * day it was kept - a line echoed minutes after writing it is a receipt.
 */
export const canMomentGreet = (moment: Answer, now: Date): boolean =>
  !isSameDay(moment.ts, now);
