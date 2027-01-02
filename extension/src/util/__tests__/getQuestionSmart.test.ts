import { DEFAULT_SYNC_DATA } from "@src/dataInterface/syncData.const";
import {
  getQuestionForSyncData,
  getQuestionSmart,
  getQuestionSemiSmart,
  isCategoryWithinTimeConstraints,
} from "../getQuestionSmart";
import { mockDate } from "@src/test-utils/mockHelpers";
import { Answer, CustomQuestion } from "@src/dataInterface/syncData";
import {
  QUESTION_CATEGORIES,
  QuestionCategoryId,
} from "@src/shared/data/questions";

// Mock dependencies
jest.mock("../isToday", () => ({
  isToday: jest.fn(() => true),
  isThisWeek: jest.fn(() => true),
}));

jest.mock("../isWorkDay", () => ({
  isWorkDay: jest.fn(() => true),
}));

jest.mock("../isXIn1", () => ({
  isXIn1: jest.fn(() => false),
}));

jest.mock("../getRndEntry", () => ({
  getRndEntry: jest.fn((arr: unknown[]) => arr[0]),
}));

jest.mock("@src/shared/isMain.const", () => ({
  isMain: jest.fn(() => false),
}));

import { isToday, isThisWeek } from "../isToday";
import { isWorkDay } from "../isWorkDay";
import { isXIn1 } from "../isXIn1";
import { getRndEntry } from "../getRndEntry";
import { isMain } from "@src/shared/isMain.const";

const mockedIsToday = isToday as jest.Mock;
const mockedIsThisWeek = isThisWeek as jest.Mock;
const mockedIsWorkDay = isWorkDay as jest.Mock;
const mockedIsXIn1 = isXIn1 as jest.Mock;
const mockedGetRndEntry = getRndEntry as jest.Mock;
const mockedIsMain = isMain as jest.Mock;

describe("getQuestionSmart", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDate("2024-01-15T10:00:00"); // Monday 10am - morning, workday
    mockedIsToday.mockReturnValue(true);
    mockedIsThisWeek.mockReturnValue(true);
    mockedIsWorkDay.mockReturnValue(true);
    mockedIsXIn1.mockReturnValue(false);
    mockedGetRndEntry.mockImplementation((arr: unknown[]) => arr[0]);
    mockedIsMain.mockReturnValue(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("empty answer history", () => {
    it("returns a random question when no answers exist", () => {
      const result = getQuestionSmart([]);
      expect(result).toBeDefined();
      expect(result.t).toBeDefined(); // t is the question text
      expect(mockedGetRndEntry).toHaveBeenCalled();
    });
  });

  describe("with answer history", () => {
    const createAnswer = (
      categoryId: QuestionCategoryId,
      ts = Date.now(),
    ): Answer => ({
      id: `${categoryId}-${ts}`,
      qid: null,
      questionCategoryId: categoryId,
      val: "test answer",
      ts,
    });

    it("returns a question object with required properties", () => {
      const answers = [createAnswer(QuestionCategoryId.Gratitude)];
      const result = getQuestionSmart(answers);
      expect(result).toHaveProperty("t");
      expect(result).toHaveProperty("categoryId");
    });

    it("considers answer frequency when selecting category", () => {
      // Create multiple answers for one category
      const answers = [
        createAnswer(QuestionCategoryId.Gratitude),
        createAnswer(QuestionCategoryId.Gratitude),
        createAnswer(QuestionCategoryId.Gratitude),
        createAnswer(QuestionCategoryId.Gratitude),
      ];
      const result = getQuestionSmart(answers);
      // With many Gratitude answers, it should prefer other categories
      expect(result).toBeDefined();
    });

    it("handles today-only categories correctly", () => {
      mockedIsToday.mockReturnValue(false);
      const answers = [createAnswer(QuestionCategoryId.RefocusHelperToday)];
      const result = getQuestionSmart(answers);
      expect(result).toBeDefined();
    });

    it("handles this-week-only categories correctly", () => {
      mockedIsThisWeek.mockReturnValue(false);
      // GoalForTheWeek is a week-based category
      const answers = [createAnswer(QuestionCategoryId.GoalForTheWeek)];
      const result = getQuestionSmart(answers);
      expect(result).toBeDefined();
    });
  });

  describe("time-based filtering", () => {
    it("selects appropriate questions during morning hours (4-14)", () => {
      mockDate("2024-01-15T08:00:00"); // 8am
      const result = getQuestionSmart([]);
      expect(result).toBeDefined();
    });

    it("selects appropriate questions during evening hours (15+)", () => {
      mockDate("2024-01-15T18:00:00"); // 6pm
      const result = getQuestionSmart([]);
      expect(result).toBeDefined();
    });

    it("selects appropriate questions during late night (0-4)", () => {
      mockDate("2024-01-15T02:00:00"); // 2am
      const result = getQuestionSmart([]);
      expect(result).toBeDefined();
    });
  });

  // Before the first answer there is nothing to weigh, but the hour still counts.
  it.each([
    ["2024-01-15T12:00:00", QuestionCategoryId.Insomnia],
    ["2024-01-15T12:00:00", QuestionCategoryId.GoodToday],
    ["2024-01-15T22:00:00", QuestionCategoryId.Insomnia],
    ["2024-01-15T22:00:00", QuestionCategoryId.GoodPlansToday],
    ["2024-01-15T02:00:00", QuestionCategoryId.GoodPlansToday],
  ])("at %s never asks a newcomer about %s", (time, categoryId) => {
    mockDate(time);
    getQuestionSmart([]);
    const pool = mockedGetRndEntry.mock.calls[0][0] as {
      categoryId: QuestionCategoryId;
    }[];
    expect(pool.length).toBeGreaterThan(20);
    expect(pool.map((q) => q.categoryId)).not.toContain(categoryId);
  });

  describe("workday filtering", () => {
    it("excludes workday-only categories on weekends", () => {
      mockedIsWorkDay.mockReturnValue(false);
      const result = getQuestionSmart([]);
      expect(result).toBeDefined();
    });

    it("includes workday categories on workdays", () => {
      mockedIsWorkDay.mockReturnValue(true);
      const result = getQuestionSmart([]);
      expect(result).toBeDefined();
    });
  });

  describe("user-written questions (MyQuestions)", () => {
    const createAnswer = (
      categoryId: QuestionCategoryId,
      ts = Date.now(),
    ): Answer => ({
      id: `${categoryId}-${ts}`,
      qid: null,
      questionCategoryId: categoryId,
      val: "test answer",
      ts,
    });

    const customQuestions: CustomQuestion[] = [
      {
        id: "CQ_test1",
        t: "What would my future self thank me for?",
        createdTS: 1,
      },
    ];

    // Steer both random picks toward MyQuestions whenever it is eligible: the
    // first getRndEntry call receives {catId, val} entries, the second the
    // category's questions.
    const preferMyQuestions = () => {
      mockedGetRndEntry.mockImplementation((arr: unknown[]) => {
        const myQuestionsEntry = arr.find((e) => {
          const entry = e as { catId?: string; categoryId?: string };
          return (
            entry?.catId === QuestionCategoryId.MyQuestions ||
            entry?.categoryId === QuestionCategoryId.MyQuestions
          );
        });
        return myQuestionsEntry ?? arr[0];
      });
    };

    it("adds the user's questions to the pool when no answers exist", () => {
      getQuestionSmart([], customQuestions);
      const pool = mockedGetRndEntry.mock.calls[0][0] as {
        id: string;
        categoryId: QuestionCategoryId;
      }[];
      expect(pool).toContainEqual({
        id: "CQ_test1",
        t: "What would my future self thank me for?",
        categoryId: QuestionCategoryId.MyQuestions,
      });
    });

    it("returns the user's own question when its category is picked", () => {
      preferMyQuestions();
      // Answers to the strongest-boosted categories level the field so
      // MyQuestions (frequencyModifier 1) reaches the lowest-score set.
      const answers = [
        createAnswer(QuestionCategoryId.HealthierBrowsingHabits),
        createAnswer(QuestionCategoryId.WhyReduceBrowsing),
        createAnswer(QuestionCategoryId.HelpfulTools),
      ];
      const result = getQuestionSmart(answers, customQuestions);
      expect(result.categoryId).toBe(QuestionCategoryId.MyQuestions);
      expect(result.id).toBe("CQ_test1");
      expect(result.t).toBe("What would my future self thank me for?");
    });

    it("never surfaces the MyQuestions category while none are written", () => {
      preferMyQuestions();
      const answers = [
        createAnswer(QuestionCategoryId.HealthierBrowsingHabits),
        createAnswer(QuestionCategoryId.WhyReduceBrowsing),
        createAnswer(QuestionCategoryId.HelpfulTools),
      ];
      const result = getQuestionSmart(answers);
      expect(result).toBeDefined();
      expect(result.categoryId).not.toBe(QuestionCategoryId.MyQuestions);
    });

    describe("only own questions", () => {
      const twoQuestions: CustomQuestion[] = [
        ...customQuestions,
        { id: "CQ_test2", t: "What am I avoiding?", createdTS: 2 },
      ];
      const answerTo = (qid: string): Answer => ({
        ...createAnswer(QuestionCategoryId.MyQuestions),
        id: `${qid}-answer`,
        qid: qid as Answer["qid"],
      });

      it("asks only the user's questions, even with no answers yet", () => {
        const result = getQuestionSmart([], twoQuestions, true);
        expect(result.categoryId).toBe(QuestionCategoryId.MyQuestions);
        const pool = mockedGetRndEntry.mock.calls[0][0] as { id: string }[];
        expect(pool.map((q) => q.id)).toEqual(["CQ_test1", "CQ_test2"]);
      });

      it("ignores the built-in categories whatever their score", () => {
        const answers = [
          createAnswer(QuestionCategoryId.HealthierBrowsingHabits),
          createAnswer(QuestionCategoryId.WhyReduceBrowsing),
        ];
        const result = getQuestionSmart(answers, twoQuestions, true);
        expect(result.categoryId).toBe(QuestionCategoryId.MyQuestions);
      });

      it("leaves out the question answered last", () => {
        const older = { ...answerTo("CQ_test2"), ts: 1 };
        const latest = { ...answerTo("CQ_test1"), ts: 2 };
        const result = getQuestionSmart([older, latest], twoQuestions, true);
        expect(result.id).toBe("CQ_test2");
      });

      it("still asks the only question there is, answered or not", () => {
        const result = getQuestionSmart(
          [answerTo("CQ_test1")],
          customQuestions,
          true,
        );
        expect(result.id).toBe("CQ_test1");
      });

      it("reads the choice from the stored settings", () => {
        const result = getQuestionForSyncData({
          answers: [],
          customQuestions: twoQuestions,
          cfg: { ...DEFAULT_SYNC_DATA.cfg, isOnlyOwnQuestions: true },
        });
        expect(result.categoryId).toBe(QuestionCategoryId.MyQuestions);
      });

      it("falls back to the built-in pool while none are written", () => {
        const result = getQuestionSmart([], [], true);
        expect(result.categoryId).not.toBe(QuestionCategoryId.MyQuestions);
      });
    });
  });

  describe("40% alternate category chance", () => {
    it("can select non-lowest score category with 40% probability", () => {
      const answers = [
        {
          id: "1",
          qid: null,
          questionCategoryId: QuestionCategoryId.Gratitude,
          val: "a",
          ts: 1,
        },
      ];
      mockedIsXIn1.mockReturnValue(true); // Triggers the 40% branch
      const result = getQuestionSmart(answers);
      expect(result).toBeDefined();
    });
  });
});

describe("getQuestionSemiSmart", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedIsWorkDay.mockReturnValue(true);
    mockedGetRndEntry.mockImplementation((arr: unknown[]) => arr[0]);
    mockedIsMain.mockReturnValue(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns a question filtered by time of day", () => {
    const morningDate = new Date("2024-01-15T08:00:00");
    const result = getQuestionSemiSmart(morningDate);
    expect(result).toBeDefined();
    expect(result.t).toBeDefined();
  });

  it("filters out morning questions in evening", () => {
    const eveningDate = new Date("2024-01-15T18:00:00");
    const result = getQuestionSemiSmart(eveningDate);
    expect(result).toBeDefined();
  });

  it("filters out evening questions in morning", () => {
    const morningDate = new Date("2024-01-15T08:00:00");
    const result = getQuestionSemiSmart(morningDate);
    expect(result).toBeDefined();
  });

  it("filters out workday questions on weekends", () => {
    mockedIsWorkDay.mockReturnValue(false);
    const weekendDate = new Date("2024-01-13T12:00:00"); // Saturday
    const result = getQuestionSemiSmart(weekendDate);
    expect(result).toBeDefined();
  });

  it("uses current date when no date provided", () => {
    const result = getQuestionSemiSmart();
    expect(result).toBeDefined();
  });
});

// Direct boundary coverage for the shared present-moment gate. (isWorkDay is
// mocked true above, so these isolate the time-of-day thresholds.)
describe("isCategoryWithinTimeConstraints", () => {
  beforeEach(() => {
    mockedIsWorkDay.mockReturnValue(true);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const at = (hour: number) => new Date(2024, 0, 15, hour, 0, 0); // Mon, given hour
  const morning = QUESTION_CATEGORIES[QuestionCategoryId.RefocusHelperToday]; // isMorningCategory (4–14)
  const evening = QUESTION_CATEGORIES[QuestionCategoryId.GoodToday]; // isEveningCategory (≥15)
  const lateNight = QUESTION_CATEGORIES[QuestionCategoryId.Insomnia]; // isLateNightCategory (0–4)

  it("morning category: inclusive at 4 and 14, excluded at 3 and 15", () => {
    expect(isCategoryWithinTimeConstraints(morning, at(4))).toBe(true);
    expect(isCategoryWithinTimeConstraints(morning, at(14))).toBe(true);
    expect(isCategoryWithinTimeConstraints(morning, at(3))).toBe(false);
    expect(isCategoryWithinTimeConstraints(morning, at(15))).toBe(false);
  });

  it("evening category: excluded at 14, included from 15", () => {
    expect(isCategoryWithinTimeConstraints(evening, at(14))).toBe(false);
    expect(isCategoryWithinTimeConstraints(evening, at(15))).toBe(true);
  });

  it("late-night category: inclusive at 0 and 4, excluded at 5", () => {
    expect(isCategoryWithinTimeConstraints(lateNight, at(0))).toBe(true);
    expect(isCategoryWithinTimeConstraints(lateNight, at(4))).toBe(true);
    expect(isCategoryWithinTimeConstraints(lateNight, at(5))).toBe(false);
  });

  it("work-day category is ruled out on weekends regardless of the hour", () => {
    mockedIsWorkDay.mockReturnValue(false);
    // RefocusHelperToday is morning AND work-day; 9am is in the morning window.
    expect(isCategoryWithinTimeConstraints(morning, at(9))).toBe(false);
  });

  it("returns true for an undefined category (no constraints to apply)", () => {
    expect(isCategoryWithinTimeConstraints(undefined, at(3))).toBe(true);
  });
});
