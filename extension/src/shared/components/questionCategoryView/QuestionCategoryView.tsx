import { createSignal, JSX, onMount, Show } from "solid-js";
import {
  QUESTION_CATEGORIES,
  QuestionCategoryId,
} from "@src/shared/data/questions";
import styles from "@src/shared/components/questionCategoryView/QuestionCategoryView.module.scss";
import { AnswerListEditable } from "@src/shared/components/questionCategoryView/AnswerListEditable";
import {
  getSyncData,
  removeAnswer,
  saveAnswer,
  updateAnswer,
} from "@src/dataInterface/commonSyncDataInterface";
import {
  Answer,
  CustomQuestion,
  type SyncData,
} from "@src/dataInterface/syncData";
import Rating from "@src/shared/components/ui/Rating";
import { isToday } from "@src/util/isToday";
import { Navigate } from "@solidjs/router";
import { getMomentToShow } from "@src/shared/data/keptMoments";
import { Location, Params } from "@solidjs/router/dist/types";
import { QUESTION_CATEGORY_ADDITIONAL_INFO } from "@src/shared/data/questionCategoryAdditional.const";

export const QuestionCategoryView: (props: {
  params: Params;
  location: Location;
  children?: JSX.Element;
  // questionCategoryId: QuestionCategoryId;
  // onLeave: () => void;
}) => JSX.Element = (props) => {
  const [getAnswersForCategory, setAnswersForCategory] = createSignal<Answer[]>(
    [],
  );
  // The user's own questions, so an answer to one can show its question text
  // (they aren't in the static QUESTIONS pool the entries look in).
  const [getCustomQuestions, setCustomQuestions] = createSignal<
    CustomQuestion[]
  >([]);
  // Today's own reading, for the two cards that hold one instead of answers.
  const [getEnergy, setEnergy] = createSignal(0);
  const [getEmotions, setEmotions] = createSignal<string[]>([]);
  const readToday = ({
    energyLvlTS,
    energyLvlVal,
    emotionLabeling,
  }: SyncData) => {
    if (
      questionCategoryId === QuestionCategoryId.XEnergyLevelToday &&
      isToday(energyLvlTS)
    ) {
      setEnergy(energyLvlVal);
    } else if (
      questionCategoryId === QuestionCategoryId.XEmotionLabeling &&
      emotionLabeling &&
      isToday(emotionLabeling.ts)
    ) {
      setEmotions(emotionLabeling.emotions);
    }
  };
  // Taken out while the page is open. They keep their place in the list, so
  // nothing jumps and an accidental delete is undone where it happened.
  const [getRemovedIds, setRemovedIds] = createSignal<string[]>([]);
  // Whether the first read of the answers has come back. Until then the list
  // stays unmounted: rendered against the initial `[]`, it flashed "Your
  // reflections will gather here." to someone who had just tapped a card
  // full of them, then cut it for the real list.
  const [getIsLoaded, setIsLoaded] = createSignal(false);
  const questionCategoryId = props.params
    .questionCategoryId as QuestionCategoryId;

  if (!Object.values(QuestionCategoryId).includes(questionCategoryId)) {
    console.error("illegal route param");
    // A stale or mistyped hash shouldn't render into a broken category view -
    // land on the dashboard instead.
    return <Navigate href="/" />;
  }

  const QUESTION_CATEGORY = QUESTION_CATEGORIES[questionCategoryId];
  const isAnswerListCategory = () =>
    !!QUESTION_CATEGORY.questions?.length ||
    questionCategoryId === QuestionCategoryId.SleepWindDown ||
    questionCategoryId === QuestionCategoryId.MyQuestions ||
    questionCategoryId === QuestionCategoryId.KeptMoments;

  onMount(() => {
    getSyncData()
      .then((syncData) => {
        if (syncData.answers?.length) {
          setAnswersForCategory(
            // The one the card showed, never the whole collection. Deleting it
            // brings up no replacement here; another day picks another.
            questionCategoryId === QuestionCategoryId.KeptMoments
              ? getMomentToShow(syncData.answers)
              : syncData.answers
                  .filter(
                    (answer) =>
                      answer.questionCategoryId === questionCategoryId,
                  )
                  .sort((a, b) => b.ts - a.ts),
          );
        }
        setCustomQuestions(syncData.customQuestions ?? []);
        readToday(syncData);
      })
      .finally(() => setIsLoaded(true));
  });

  // Deleting and putting back are writes to the same place: each waits for the
  // one before it, or an interleaving could duplicate an answer or silently
  // drop the restore.
  let lastWrite: Promise<unknown> = Promise.resolve();
  const didRemove = new Map<string, boolean>();

  const removeAnswerI = (answerId: string) => {
    setRemovedIds([...getRemovedIds(), answerId]);
    lastWrite = lastWrite
      .then(() => removeAnswer(answerId))
      .then(
        () => didRemove.set(answerId, true),
        () => didRemove.set(answerId, false),
      );
  };

  const undoRemove = (answerId: string) => {
    setRemovedIds(getRemovedIds().filter((id) => id !== answerId));
    lastWrite = lastWrite
      .then(async () => {
        const removed = getAnswersForCategory().find((a) => a.id === answerId);
        // saveAnswer is a plain append: if the delete itself failed, the answer
        // never left storage and appending it again would duplicate it.
        if (removed && didRemove.get(answerId)) await saveAnswer(removed);
      })
      .catch((e: unknown) => {
        console.error("Putting a removed answer back failed", e);
        setRemovedIds([...getRemovedIds(), answerId]);
      });
  };

  const editAnswer = (answerToUpdate: Answer) => {
    setAnswersForCategory(
      getAnswersForCategory().map((aI: Answer) =>
        aI.id === answerToUpdate.id ? { ...aI, ...answerToUpdate } : aI,
      ),
    );
    updateAnswer(answerToUpdate);
  };

  const addAnswerI = (answerToAdd: Answer) => {
    const answerWithNewTs = {
      ...answerToAdd,
      ts: Date.now(),
      title: answerToAdd.val.toString().trim(),
    };
    setAnswersForCategory([...getAnswersForCategory(), answerToAdd]);
    saveAnswer(answerWithNewTs).catch((e: unknown) => {
      // Roll the optimistic add back so the list never shows an answer that
      // isn't actually stored (the data layer already alerted the user).
      console.error("Answer save failed - removing it from the list", e);
      setAnswersForCategory(
        getAnswersForCategory().filter((a: Answer) => a.id !== answerToAdd.id),
      );
    });
  };

  // TODO maybe remove click handler for title
  return (
    <div
      classList={{
        [styles.QuestionCategoryView]: true,
        ["pageWrapper"]: true,
        ["mw"]: true,
      }}
    >
      <div class={styles.categoryTitle}>
        <span data-carried={questionCategoryId}>
          {QUESTION_CATEGORY.dashboardTxt}
        </span>
      </div>

      {isAnswerListCategory() && (
        <div>
          <Show when={getIsLoaded()}>
            <AnswerListEditable
              // A moment is kept where it is noticed, never asked for here.
              isShowAdd={questionCategoryId !== QuestionCategoryId.KeptMoments}
              questionCategoryId={questionCategoryId}
              answers={getAnswersForCategory()}
              customQuestions={getCustomQuestions()}
              onEdit={editAnswer}
              onRemove={removeAnswerI}
              removedIds={getRemovedIds()}
              onUndoRemove={undoRemove}
              onAdd={addAnswerI}
            />
          </Show>
        </div>
      )}

      <Show when={getEnergy()}>
        <div class={styles.today}>
          <div data-carried={`${questionCategoryId}-read`}>
            <Rating isShowOnly value={getEnergy()} />
          </div>
        </div>
      </Show>
      <Show when={getEmotions().length}>
        <p class={styles.today}>
          <span data-carried={`${questionCategoryId}-read`}>
            {getEmotions().join(", ")}
          </span>
        </p>
      </Show>

      <p class={styles.infoTxt}>
        {QUESTION_CATEGORY_ADDITIONAL_INFO[questionCategoryId]}
      </p>
    </div>
  );
};
