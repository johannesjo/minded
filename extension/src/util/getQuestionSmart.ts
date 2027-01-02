import { Answer, CustomQuestion, SyncData } from "@src/dataInterface/syncData";
import { customQuestionsToPrompts } from "@src/shared/data/customQuestions";
import {
  filterSpecialWidgets,
  isCategoryEnabled,
  isExcludedByLimitTo,
  QUESTION_CATEGORIES,
  QuestionCategory,
  QuestionCategoryId,
  QuestionForPrompt,
  QUESTIONS_FOR_DEVICE,
} from "@src/shared/data/questions";
import { getRndEntry } from "@src/util/getRndEntry";
import { isThisWeek, isToday } from "@src/util/isToday";
import { isWorkDay } from "@src/util/isWorkDay";
import { isXIn1 } from "@src/util/isXIn1";
import { isMain } from "@src/shared/isMain.const";

const THRESHOLD_MORNING_START = 4;
const THRESHOLD_MORNING_END = 14;
const THRESHOLD_EVENING_START = 15;
const THRESHOLD_LATE_NIGHT_START = 0;
const THRESHOLD_LATE_NIGHT_END = 4;

const BOOST_FACTOR = 1;

const FAKE_RULE_OUT_NR = 9999;

/**
 * Whether a category's questions are appropriate to surface *right now*, given
 * its time-of-day and work-day constraints (morning / evening / late-night /
 * work-day). This is the present-moment gate the question router uses so we
 * never ask, e.g. a "Finding Focus Today" question in the middle of the night.
 * Shared so other present-moment surfaces (like the dashboard greeting) honour
 * the exact same windows.
 */
export const isCategoryWithinTimeConstraints = (
  category: QuestionCategory | undefined,
  now = new Date(),
): boolean => {
  if (!category) {
    return true;
  }
  const nowHours = now.getHours();

  if (category.isMorningCategory) {
    if (
      nowHours < THRESHOLD_MORNING_START ||
      nowHours > THRESHOLD_MORNING_END
    ) {
      return false;
    }
  }
  if (category.isEveningCategory) {
    if (nowHours < THRESHOLD_EVENING_START) {
      return false;
    }
  }
  if (category.isLateNightCategory) {
    if (
      nowHours < THRESHOLD_LATE_NIGHT_START ||
      nowHours > THRESHOLD_LATE_NIGHT_END
    ) {
      return false;
    }
  }
  if (category.isWorkDayCategory && !isWorkDay(now)) {
    return false;
  }
  return true;
};

/*
What do I want to achieve?
* questions should be asked in a way that they are not too repetitive
* prioritized today question should have a much higher chance than others until they have at least X answers
* if they have X answers they should appear less
* categories with more questions should appear more often
 */

export const getQuestionSmart = (
  answers: Answer[],
  customQuestions?: CustomQuestion[],
  isOnlyOwnQuestions = false,
): QuestionForPrompt => {
  const now = new Date();
  const isWorkDayToday = isWorkDay(now);
  const nowHours = now.getHours();

  // The user's own questions join the pool as regular members of the
  // MyQuestions category; their count feeds the same scoring the static
  // categories get. With none written, the category simply never scores.
  const customPrompts = customQuestionsToPrompts(customQuestions);

  // The user chose to hear only their own questions. With none written there
  // is nothing to honour that with, so the built-in pool quietly stands in.
  if (isOnlyOwnQuestions && customPrompts.length) {
    return getQuestionAvoidingLastAnswered(customPrompts, answers);
  }

  // Nothing about falling asleep at noon, or about today's work in the evening.
  const questionPool = [...QUESTIONS_FOR_DEVICE, ...customPrompts].filter((q) =>
    isCategoryWithinTimeConstraints(QUESTION_CATEGORIES[q.categoryId], now),
  );
  const questionCountFor = (categoryId: QuestionCategoryId): number =>
    categoryId === QuestionCategoryId.MyQuestions
      ? customPrompts.length
      : (QUESTION_CATEGORIES[categoryId]?.questions?.length ?? 0);

  if (!answers.length) {
    return getRndQuestionConsideringMain(questionPool);
  }

  const nrOfAnswersMap: { [key in QuestionCategoryId]?: number } = {};
  answers.forEach((answer) => {
    const categoryForAnswer = QUESTION_CATEGORIES[answer.questionCategoryId];
    if (!categoryForAnswer || !questionCountFor(answer.questionCategoryId)) {
      return;
    }
    if (categoryForAnswer.isTodayOnlyCategory && !isToday(answer.ts)) {
      return;
    }
    if (categoryForAnswer.isThisWeekOnlyCategory && !isThisWeek(answer.ts)) {
      return;
    }
    const currentCount = nrOfAnswersMap[answer.questionCategoryId];
    nrOfAnswersMap[answer.questionCategoryId] = currentCount
      ? currentCount + 1
      : 1;
  });

  // NOTE: lower score is better
  const pointsMap: { [key in QuestionCategoryId]?: number } = {};
  Object.values(QuestionCategoryId)
    .filter(filterSpecialWidgets)
    .filter(isCategoryEnabled)
    .forEach((categoryId) => {
      const questionCategory = QUESTION_CATEGORIES[categoryId];
      const questionCount = questionCountFor(categoryId);

      // No questions to ask (static or user-written) - the category must not
      // score at all, or an empty category could win and force the random
      // fallback.
      if (questionCount === 0) {
        return;
      }

      pointsMap[categoryId] = 0;

      if (typeof questionCategory?.frequencyModifier === "number") {
        pointsMap[categoryId] = questionCategory.frequencyModifier * -1;
      }

      if (questionCategory?.isMorningCategory) {
        if (
          nowHours < THRESHOLD_MORNING_START ||
          nowHours > THRESHOLD_MORNING_END
        ) {
          pointsMap[categoryId] = FAKE_RULE_OUT_NR;
        } else {
          // boost when applicable
          pointsMap[categoryId] =
            (pointsMap[categoryId] || 0) + BOOST_FACTOR * -1;
        }
      }
      if (questionCategory?.isEveningCategory) {
        if (nowHours < THRESHOLD_EVENING_START) {
          pointsMap[categoryId] = FAKE_RULE_OUT_NR;
        } else {
          // boost when applicable
          pointsMap[categoryId] =
            (pointsMap[categoryId] || 0) + BOOST_FACTOR * -1;
        }
      }
      if (questionCategory?.isLateNightCategory) {
        if (
          nowHours < THRESHOLD_LATE_NIGHT_START ||
          nowHours > THRESHOLD_LATE_NIGHT_END
        ) {
          pointsMap[categoryId] = FAKE_RULE_OUT_NR;
        } else {
          // boost when applicable
          pointsMap[categoryId] =
            (pointsMap[categoryId] || 0) + BOOST_FACTOR * -1;
        }
      }
      if (questionCategory?.isWorkDayCategory && !isWorkDayToday) {
        pointsMap[categoryId] = FAKE_RULE_OUT_NR;
      }
      if (isExcludedByLimitTo(questionCategory)) {
        pointsMap[categoryId] = FAKE_RULE_OUT_NR;
      }

      const nrOfAnswersForCategory = nrOfAnswersMap[categoryId] || 0;
      if (nrOfAnswersForCategory >= 3) {
        const currentPoints = pointsMap[categoryId] || 0;
        pointsMap[categoryId] =
          currentPoints +
          1 +
          Math.round((nrOfAnswersForCategory / questionCount) * 10);
      } else if (nrOfAnswersForCategory >= 1) {
        const currentPoints = pointsMap[categoryId] || 0;
        pointsMap[categoryId] = currentPoints + nrOfAnswersForCategory;
      }
    });

  const sortedEntries = Object.entries(pointsMap)
    .map(([catId, val]) => ({ catId, val }))
    .sort((a, b) => a.val - b.val);

  const scoreThreshold = sortedEntries[0].val;
  let categoriesLowestScore = sortedEntries.filter(
    (se) => se.val <= scoreThreshold,
  );

  // if there is only one category with the lowest score, then add a 40% chance for another category to be chosen
  if (categoriesLowestScore.length === 1 && sortedEntries.length > 1) {
    if (isXIn1(0.4)) {
      const candidates = sortedEntries
        .slice(1, 4)
        .filter((e) => e && e.val < FAKE_RULE_OUT_NR);
      if (candidates.length > 0) {
        categoriesLowestScore = [
          candidates[0],
          candidates[0],
          ...candidates.slice(1),
        ];
      }
    }
  }
  const categoryToUse = getRndEntry(categoriesLowestScore).catId;
  const questionsForCategory = questionPool.filter(
    (q) => q.categoryId === categoryToUse,
  );

  // console.log("getQuestionSmart() pointsMap:", pointsMap);
  // console.log("getQuestionSmart():", {
  //   pointsMap,
  //   sortedEntries,
  //   scoreThreshold,
  //   categoriesLowestScore,
  //   categoryToUse,
  //   questionsForCategory,
  //   isWorkDayToday,
  // });

  if (questionsForCategory.length === 0) {
    return getRndQuestionConsideringMain(questionPool);
  }
  return getRndQuestionConsideringMain(questionsForCategory);
};

/** The pick for an intervention, read straight off stored data and settings. */
export const getQuestionForSyncData = (
  syncData: Pick<SyncData, "answers" | "customQuestions" | "cfg">,
): QuestionForPrompt =>
  getQuestionSmart(
    syncData.answers,
    syncData.customQuestions,
    syncData.cfg.isOnlyOwnQuestions,
  );

export const getQuestionSemiSmart = (now = new Date()): QuestionForPrompt => {
  const questionsToUse = QUESTIONS_FOR_DEVICE.filter((q) =>
    isCategoryWithinTimeConstraints(QUESTION_CATEGORIES[q.categoryId], now),
  );
  return getRndQuestionConsideringMain(questionsToUse);
};

/**
 * A random one of the user's questions, minus the one they answered last - so
 * a handful rotate without the same one coming straight back. Deliberately no
 * counting: an all-time tally would park the sun on a question the user keeps
 * skipping, or on one just written, for weeks.
 */
const getQuestionAvoidingLastAnswered = (
  questions: QuestionForPrompt[],
  answers: Answer[],
): QuestionForPrompt => {
  const ids = new Set(questions.map((question) => question.id));
  const lastAnswered = answers
    .filter((answer) => answer.qid !== null && ids.has(answer.qid))
    .reduce<
      Answer | undefined
    >((latest, answer) => (!latest || answer.ts > latest.ts ? answer : latest), undefined);
  const fresh = questions.filter(
    (question) => question.id !== lastAnswered?.qid,
  );
  return getRndQuestionConsideringMain(fresh.length ? fresh : questions);
};

const getRndQuestionConsideringMain = (
  questions: QuestionForPrompt[],
): QuestionForPrompt => {
  if (isMain()) {
    const filtered = questions.filter((q) => !q.isSkipOnDashboard);
    if (filtered.length > 0) {
      return getRndEntry(filtered);
    }
  }
  return getRndEntry(questions);
};
